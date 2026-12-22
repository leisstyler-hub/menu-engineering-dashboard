import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {preparePrivatePrebuilt} from '../scripts/prepare-private-prebuilt.mjs';
const packageAt=(fn,version,name,source,metadata=true)=>{
 const path=join(fn,'node_modules','.pnpm',name.replace('/','+')+'@'+version,'node_modules',...name.split('/'));mkdirSync(path,{recursive:true});
 if(metadata)writeFileSync(join(path,'package.json'),JSON.stringify({name,version,type:'module',exports:'./index.mjs'}));
 writeFileSync(join(path,'index.mjs'),source);return path;
};
test('physical package aliases resolve inside an isolated function, preserve scopes and prepare twice safely',()=>{
 const output=mkdtempSync(join(tmpdir(),'culinary-prebuilt-test-'));try{
  const fn=join(output,'functions','api','fixture.func');
  packageAt(fn,'1','outer',"import {value} from '@fixture/inner';export default value+1;");packageAt(fn,'1','@fixture/inner','export const value=6;');
  writeFileSync(join(fn,'.vc-config.json'),JSON.stringify({runtime:'nodejs24.x',filePathMap:{'node_modules/outer':'node_modules/outer','other':'unchanged'}}));
  assert.equal(preparePrivatePrebuilt(output).length,2);assert.equal(preparePrivatePrebuilt(output).length,0);
  assert.deepEqual(JSON.parse(readFileSync(join(fn,'.vc-config.json'))).filePathMap,{other:'unchanged'});
  writeFileSync(join(fn,'test.mjs'),"import value from 'outer';if(value!==7)throw Error('Incorrect dependency');console.log(value);");
  const result=spawnSync(process.execPath,[join(fn,'test.mjs')],{cwd:fn,encoding:'utf8',env:{...process.env,NODE_PATH:''}});assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'7');
 }finally{rmSync(output,{recursive:true,force:true});}
});
test('conflicting versions stop complete-output preparation before any alias is copied',()=>{
 const output=mkdtempSync(join(tmpdir(),'culinary-prebuilt-test-'));try{
  const a=join(output,'functions','a.func'),b=join(output,'functions','b.func');packageAt(a,'1','safe','export default 1;');packageAt(b,'1','conflict','export default 1;');packageAt(b,'2','conflict','export default 2;');
  assert.throws(()=>preparePrivatePrebuilt(output),/Conflicting/);assert.equal(existsSync(join(a,'node_modules','safe')),false);
 }finally{rmSync(output,{recursive:true,force:true});}
});
test('sparse explicit ESM traces need no invented package metadata and existing aliases cannot be overwritten',()=>{
 const output=mkdtempSync(join(tmpdir(),'culinary-prebuilt-test-'));try{
  const fn=join(output,'functions','a.func');packageAt(fn,'1','sparse','export default 1;',false);preparePrivatePrebuilt(output);
  assert.equal(existsSync(join(fn,'node_modules','sparse','package.json')),false);writeFileSync(join(fn,'node_modules','sparse','index.mjs'),'changed');
  assert.throws(()=>preparePrivatePrebuilt(output),/Existing package alias differs/);assert.equal(readFileSync(join(fn,'node_modules','sparse','index.mjs'),'utf8'),'changed');
 }finally{rmSync(output,{recursive:true,force:true});}
});
