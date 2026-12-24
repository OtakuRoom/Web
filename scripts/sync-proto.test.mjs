import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snapshotPaths } from '../src/content/schema/generate.mjs';
import { syncProto } from './sync-proto.mjs';

const web = fileURLToPath(new URL('../', import.meta.url));
const revision = readFileSync(join(web,'src/content/schema/source-revision.txt'),'utf8').trim();
const outputPaths = [...Object.values(snapshotPaths),
  'src/content/schema/source-revision.txt', 'src/content/schema/sources.sha256',
  'src/content/schema/publication.json','native-scene-codec/scene-access-schema.json',
  'src/content/schema/publication.static.js','src/content/schema/publication.static.d.ts',
  'src/content/schema/scene-access.static.js','src/content/schema/scene-access.static.d.ts'];
function fixture(t) {
  const tmp = mkdtempSync(join(tmpdir(),'web-proto-sync-'));
  t.after(() => rmSync(tmp,{force:true,recursive:true}));
  const source = join(tmp,'source'), dest = join(tmp,'dest');
  function copy(path, base, output) {
    mkdirSync(dirname(output),{recursive:true});
    cpSync(join(base,path),output);
  }
  for (const [name,path] of Object.entries(snapshotPaths)) copy(path,web,join(source,name));
  for (const path of outputPaths) copy(path,web,join(dest,path));
  const state = () => outputPaths.map(path=>readFileSync(join(dest,path)));
  return {source,dest,state,tmp};
}

test('copies exact canonical contents and second run is unchanged', t => {
  const {source,dest,state} = fixture(t);
  const before = state();
  syncProto(source,revision,dest);
  assert.deepEqual(state(),before);
  const name='common/base.proto';
  const changed=Buffer.concat([readFileSync(join(source,name)),Buffer.from('\n// test-only sync comment\n')]);
  writeFileSync(join(source,name),changed);
  syncProto(source,revision,dest);
  assert.deepEqual(readFileSync(join(dest,snapshotPaths[name])),changed);
  const after=state();
  assert.notDeepEqual(after,before);
  syncProto(source,revision,dest);
  assert.deepEqual(state(),after);
});

test('missing, invalid and escaping input leave destination unchanged',t=>{
  const {source,dest,state,tmp}=fixture(t);
  const before=state(), name='p2p/operation.proto', path=join(source,name);
  const original=readFileSync(path);
  rmSync(path);
  assert.throws(()=>syncProto(source,revision,dest));
  assert.deepEqual(state(),before);
  const outside=join(tmp,'outside.proto');
  writeFileSync(outside,original);
  symlinkSync(outside,path);
  assert.throws(()=>syncProto(source,revision,dest),/Symbolic link/);
  assert.deepEqual(state(),before);
  rmSync(path);
  writeFileSync(path,'this is not protobuf syntax');
  assert.throws(()=>syncProto(source,revision,dest));
  assert.deepEqual(state(),before);
  writeFileSync(path,original);
  assert.throws(()=>syncProto(source,'not-a-commit',dest));
  assert.deepEqual(state(),before);
});

test('a symlink destination is never written and earlier files remain unchanged',t=>{
  const {source,dest,tmp}=fixture(t);
  const original=readFileSync(join(dest,outputPaths[0]));
  const last=join(dest,outputPaths.at(-1));
  const outside=join(tmp,'outside.json');
  const previous=readFileSync(last);
  writeFileSync(outside,previous);
  rmSync(last);
  symlinkSync(outside,last);
  writeFileSync(join(source,'common/base.proto'),Buffer.concat([original,Buffer.from('\n// test change\n')]));
  assert.throws(()=>syncProto(source,revision,dest),/Symbolic link/);
  assert.deepEqual(readFileSync(join(dest,outputPaths[0])),original);
  assert.deepEqual(readFileSync(outside),previous);
});
