// Derive the browser wire types from the pinned canonical protocol snapshots.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { Root, parse } from 'protobufjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const snapshotPaths = Object.freeze({
  'common/base.proto': 'src/content/schema/common/base.proto',
  'album/filter.proto': 'src/content/schema/album/filter.proto',
  'album/album.proto': 'src/content/schema/album/album.proto',
  'p2p/common.proto': 'src/content/schema/p2p/common.proto',
  'p2p/source.proto': 'src/content/schema/p2p/source.proto',
  'album/file_tree.proto': 'src/content/schema/album/file_tree.proto',
  'common/enums.proto': 'tests/media/fixtures/operation-enums.proto',
  'p2p/operation.proto': 'tests/media/fixtures/operation.proto',
});
const productionSources = Object.keys(snapshotPaths).slice(0, 6);
const names = Object.keys(snapshotPaths);
export function snapshotChecksums(snapshots) {
  return names.map(name => createHash('sha256').update(snapshots.get(name)).digest('hex') + '  ' + name).join('\n') + '\n';
}

// Keep exactly the fields consumed by the public reader. Wire numbers and types
// are never specified here; the protocol schema remains their only owner.
const projection = {
  'p2p.Source': ['name', 'description', 'publisherName', 'manifests', 'iconBytes', 'tagIds', 'tags', 'filters', 'giftAdvertisement', 'publishedTimestamp'],
  'p2p.SourceAdvertisementConfig': ['enabled', 'advertisements'],
  'p2p.Advertisement': ['url', 'weight', 'r18'],
  'p2p.Tag': ['l10nName'],
  'album.Filter': ['name', 'identity', 'code'],
  // Keep source summaries small on phones. Decoding all rating entries before checking their count
  // would also increase memory use when loading only a source icon.
  'album.Manifest': ['sourceAddress', 'metaIpfsHash', 'extendIpfsHash', 'albumNum', 'sceneNum', 'size'],
  'album.AlbumMetaList': ['albums'],
  'album.AlbumMeta': ['publicKey', 'identity', 'signature', 'ipfsHash', 'ipfsHashSignature', 'version', 'name', 'sceneNum', 'systemTagIds', 'customTagKeys', 'size', 'baseRating', 'firstPublishedTimestamp', 'publishedTimestamp'],
  'album.AlbumExtendList': ['albums'],
  'album.AlbumExtend': ['identity', 'weight', 'rating', 'ratingNum', 'totalRating', 'sceneRatingNumSum', 'sceneTotalRatingSum'],
  'album.SceneMetaList': ['scenes'],
  'album.SceneMeta': ['identity', 'ipfsHash', 'version', 'type', 'bookmark', 'actionNum', 'materialNum', 'size', 'thumbnailSize', 'attachmentSize'],
  'album.SceneType': [],
  'common.Size': ['width', 'height'],

};
function project(root, fieldsByMessage) {
const nested = {};
for (const [name, fieldNames] of Object.entries(fieldsByMessage)) {
  const [namespace, message] = name.split('.');
  const type = root.lookupType(name);
  const descriptor = type.toJSON();
  const fields = Object.fromEntries(fieldNames.map(field => {
    if (!(field in descriptor.fields)) throw new Error(`Missing canonical field: ${name}.${field}`);
    return [field, descriptor.fields[field]];
  }));
  nested[namespace] ??= { nested: {} };
  nested[namespace].nested[message] = {
    fields,
    ...(descriptor.nested ? { nested: descriptor.nested } : {}),
  };
}
return { nested };
}
export function buildDescriptors(snapshots) {
  const root = new Root();
  for (const file of productionSources) parse(snapshots.get(file).toString('utf8'), root);
  root.resolveAll();
  const publicProjection = project(root, projection);
  const testProjection = project(root, {
    'album.SceneMetaList': ['scenes'],
    'album.SceneMeta': ['identity', 'encryptionDataBytes'],
    'album.FileTree': ['root'],
    'album.FileTreeNode': ['children', 'type', 'name', 'size'],
  });
  // The other two snapshots are for fixture metadata, not browser production types.
  for (const file of names.slice(productionSources.length)) parse(snapshots.get(file).toString('utf8'), root);
  root.resolveAll();
  return Object.fromEntries([
    ['src/content/schema/publication.json', publicProjection],
    ['native-scene-codec/scene-access-schema.json', testProjection],
  ].map(([path, projected]) => {
    Root.fromJSON(projected).resolveAll();
    return [path, JSON.stringify(projected, null, 2) + '\n'];
  }));
}

// The browser uses static codecs: protobufjs reflection compiles JavaScript at
// runtime and is incompatible with a script-src policy without unsafe-eval.
const staticSources = {
  'src/content/schema/publication.json': ['publication', 'otakuroomPublication'],
  'native-scene-codec/scene-access-schema.json': ['scene-access', 'otakuroomSceneAccess'],
  'src/content/schema/user-protocol.json': ['user', 'otakuroomUser'],
};
export function buildStaticDescriptors(descriptors) {
  const pbjs = createRequire(import.meta.url).resolve('protobufjs-cli/bin/pbjs');
  const dir = mkdtempSync(resolve(tmpdir(), 'otakuroom-proto-'));
  try {
    const outputs = {};
    for (const [path, descriptor] of Object.entries(descriptors)) {
      if (!Object.hasOwn(staticSources, path)) throw new Error('Unexpected static schema input: ' + path);
      const [name, root] = staticSources[path];
      const input = resolve(dir, name + '.json');
      const output = resolve(dir, name + '.static.js');
      writeFileSync(input, descriptor);
      execFileSync(process.execPath, [pbjs, '-t', 'static-module', '-w', 'esm', '-r', root, '--dts', '-o', output, input]);
      for (const extension of ['js', 'd.ts']) {
        const basename = name + '.static.' + extension;
        outputs['src/content/schema/' + basename] = readFileSync(resolve(dir, basename), 'utf8');
      }
    }
    return outputs;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const web = fileURLToPath(new URL('../../../', import.meta.url));
  const snapshots = new Map(names.map(name => [name, readFileSync(resolve(web, snapshotPaths[name]))]));
  if (readFileSync(resolve(web, 'src/content/schema/sources.sha256'), 'utf8') !== snapshotChecksums(snapshots)) {
    throw new Error('Canonical schema snapshot mismatch.');
  }
  const descriptors = buildDescriptors(snapshots);
  const userPath = 'src/content/schema/user-protocol.json';
  const staticOutputs = buildStaticDescriptors({...descriptors, [userPath]: readFileSync(resolve(web, userPath), 'utf8')});
  for (const [path, output] of Object.entries({...descriptors, ...staticOutputs})) {
    const file = resolve(web, path);
    if (process.argv.includes('--check')) {
      if (readFileSync(file, 'utf8') !== output) throw new Error('Protocol descriptor is stale.');
    } else {
      writeFileSync(file, output);
    }
  }
}
