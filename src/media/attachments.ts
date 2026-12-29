import { CID } from 'multiformats/cid'
import { maxAttachmentBytes } from '../catalog/publications'
import { album } from '../content/schema/scene-access.static.js'
import { CorruptMediaError, UnavailableAttachmentError } from './native-assets'
import { videoType, type VideoType } from './video-range'

export interface Attachment {
  path: string[]
  size: number
  format: VideoType | 'image' | 'text/plain' | 'text/markdown' | 'text/html' | 'unsupported'
}

/** Ordered directory hints only. File contents and codecs still need a grant. */
export type AttachmentCheck = readonly {
  readonly format: Attachment['format']
  readonly status: 'candidate' | 'unavailable' | 'unknown'
}[]

export function videoFormat(type: Attachment['format']): type is VideoType {
  return type.startsWith('video/')
}

function format(name: string, size: number): Attachment['format'] {
  const video = videoType(name, size)
  if (video) return video
  // Require space for standalone image data, not just the dimensions read by
  // imageBlob. A one-component DCT JPEG still needs a quantization table.
  if (size >= 96 && /\.(?:jpe?g|jfif)$/i.test(name) ||
      size >= 67 && /\.png$/i.test(name) ||
      size >= 28 && /\.(?:gif|webp)$/i.test(name)) return 'image'
  // The reader renders a whole document at once. Flag oversized text before the group purchase.
  if (size > 0 && size <= 2 * 1024 ** 2) {
    if (/\.txt$/i.test(name)) return 'text/plain'
    if (/\.(?:md|markdown)$/i.test(name)) return 'text/markdown'
    if (/\.html?$/i.test(name)) return 'text/html'
  }
  return 'unsupported'
}

function validName(name: string) {
  return name.length <= 255 && name !== '.' && name !== '..' && !/[\\/\u0000-\u001f\u007f]/.test(name)
}

/** Validate the complete scene-supplied directory before requesting a separate grant. */
export function attachmentDirectory(encoded: string | undefined, streaming: boolean) {
  let root: album.FileTreeNode.$Properties | null | undefined
  try {
    if (!encoded || encoded.length > 1_400_000) throw new RangeError()
    const data = atob(encoded)
    if (data.length > 1024 ** 2) throw new RangeError()
    root = album.FileTree.decode(Uint8Array.from(data, c => c.charCodeAt(0))).root
  } catch {
    // A malformed or oversized wire descriptor cannot identify a safe purchase.
    throw new UnavailableAttachmentError('Invalid attachment directory.')
  }
  const kind = album.FileTreeNode.Type
  if (!root || root.type !== kind.DIRECTORY || !validName(root.name ?? '')) {
    throw new UnavailableAttachmentError('Invalid attachment directory root.')
  }
  const rootName = root.name
  const files: Attachment[] = []
  let nodes = 0
  let total = 0
  function visit(node: album.FileTreeNode.$Properties, path: string[]) {
    if (++nodes > 512 || path.length > 32) throw new UnavailableAttachmentError('Attachment directory exceeds limit.')
    const children = node.children ?? []
    if (node.type === kind.DIRECTORY) {
      const names = new Set<string>()
      for (const child of children) {
        const name = child.name
        if (!name || !validName(name) || names.has(name)) throw new UnavailableAttachmentError('Invalid attachment path.')
        names.add(name)
        visit(child, [...path, name])
      }
      return
    }
    if (children.length) throw new UnavailableAttachmentError('Invalid attachment file.')
    if (node.type === kind.LINK) return
    if (node.type !== kind.FILE) throw new UnavailableAttachmentError('Invalid attachment directory.')
    const size = Number(node.size?.toString())
    total += size
    // Bound both the file list and the memory used by a whole gallery. Video scenes read ranges on demand.
    if (!Number.isSafeInteger(total) || size < 0 || files.length >= 128 ||
        (!streaming && total > maxAttachmentBytes)) throw new UnavailableAttachmentError('Attachment files exceed limit.')
    files.push({ path, size, format: format(path.at(-1)!, size) })
  }
  visit(root, [])
  if (!files.length) throw new UnavailableAttachmentError('Native attachment directory is empty.')

  function video(path: string) {
    // Both published forms exist. Reject collisions between rooted and relative paths.
    const matches = files.filter(file => {
      const relative = file.path.join('/')
      return relative === path || (rootName && rootName + '/' + relative === path)
    })
    if (matches.length !== 1) {
      throw new UnavailableAttachmentError('Native video is not uniquely present in its attachment directory.')
    }
    if (!videoFormat(matches[0].format)) throw new UnavailableAttachmentError('Native video format is unsupported.')
    return matches[0]
  }
  return { files, video }
}

/** The attachment key is required to resolve a directory, never a gateway URL or a subpath. */
export function attachmentRoot(resolve: () => string): string {
  try {
    const value = resolve().replace(/^\/ipfs\//, '')
    if (!value || value.includes('/')) throw new Error()
    const cid = CID.parse(value)
    if (cid.code !== 0x70 || cid.multihash.code !== 0x12 || cid.multihash.digest.length !== 32) throw new Error()
    return '/ipfs/' + cid.toV1().toString() + '/'
  } catch {
    // Neither decryption diagnostics nor an untrusted path may reach the caller.
    throw new CorruptMediaError('Native attachment root is invalid.')
  }
}
