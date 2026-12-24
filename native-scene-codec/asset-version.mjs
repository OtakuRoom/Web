import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// The relative file names and bytes identify the whole version, not only LibAV.
// Use normalized paths so identical assets get the same identity across hosts.
export function assetVersion(directory) {
  function files(root, prefix='') {
    return readdirSync(root,{withFileTypes:true}).flatMap(entry=>{
      const path=prefix+entry.name
      if (entry.isDirectory()) return files(join(root,entry.name),path+'/')
      if (!entry.isFile()) throw new Error('Invalid native codec asset: '+path)
      if (/[\r\n]/.test(path)) throw new Error('Invalid native codec asset name.')
      return [path]
    })
  }
  const manifest=files(directory).sort().map(path=>{
    const digest=createHash('sha256').update(readFileSync(join(directory,...path.split('/')))).digest('hex')
    return `${digest}  ${path}\n`
  }).join('')
  if (!manifest) throw new Error('Empty native codec assets.')
  return createHash('sha256').update(manifest).digest('hex')
}
