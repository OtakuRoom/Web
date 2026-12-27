import { sourceHintOf } from '../app/links'
import { previewSourceNames } from '../app/runtime'
import { savedPreview } from '../catalog/snapshots'

// A saved link never starts a directory lookup or confers access to a cover.
export function recordPreview(path: string) {
  const name = sourceHintOf(path)
  if (name && previewSourceNames().includes(name)) return savedPreview(name, path)
}
