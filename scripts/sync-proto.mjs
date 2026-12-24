// Explicitly copy the reviewed local protocol snapshot; never invoke Git or networking.
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { buildDescriptors, buildStaticDescriptors, snapshotChecksums, snapshotPaths } from '../src/content/schema/generate.mjs';

function plainFile(root, path) {
  let current = root;
  for (const part of path.split('/')) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error('Symbolic link is not permitted: ' + path);
  }
  if (!lstatSync(current).isFile() || realpathSync(current) !== current) {
    throw new Error('Expected a regular file within the selected tree: ' + path);
  }
  return current;
}

export function syncProto(input, revision, output) {
  if (!/^[a-f0-9]{40}$/i.test(revision)) throw new Error('Supply the verified 40-character source commit.');
  const source = realpathSync(input);
  const target = realpathSync(output);
  if (source === target) throw new Error('The source must be a separate local Proto checkout.');
  // Read and validate every input and generated descriptor before touching any output.
  const snapshots = new Map(Object.keys(snapshotPaths).map(name => [name, readFileSync(plainFile(source, name))]));
  const descriptors = buildDescriptors(snapshots);
  const writes = [
    ...Object.entries(snapshotPaths).map(([name, path]) => [path, snapshots.get(name)]),
    ['src/content/schema/sources.sha256', snapshotChecksums(snapshots)],
    ['src/content/schema/source-revision.txt', revision.toLowerCase() + '\n'],
    ...Object.entries(descriptors),
    ...Object.entries(buildStaticDescriptors(descriptors)),
  ].map(([path, bytes]) => {
    const destination = plainFile(target, path);
    return {destination, bytes: Buffer.from(bytes), previous: readFileSync(destination)};
  });
  for (const {destination, bytes, previous} of writes) {
    if (!bytes.equals(previous)) writeFileSync(destination, bytes);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4) throw new Error('Usage: node scripts/sync-proto.mjs <local Proto checkout> <verified commit>');
  syncProto(process.argv[2], process.argv[3], fileURLToPath(new URL('../', import.meta.url)));
  console.log('Protocol snapshot checked. Review source/licensing and all changes locally before publication.');
}
