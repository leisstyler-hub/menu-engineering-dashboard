import test from 'node:test';
import assert from 'node:assert/strict';
import {diffWorkspace,mergeWorkspaceChanges,validateCommandGuards,requiresGuardUpgrade} from '../../src/features/ssmt/ssmtQuietMerge.js';
import {validateExperienceChange} from '../../src/features/ssmt/ssmtAudit.js';
const fixture=()=>({menus:[{id:'m',name:'Menu',items:[{id:'i',label:'Dish',mrn:'0001.00',description:'Original',lockedForCentric:false}]}],priceBook:[],modifierGroups:[]});
const item=w=>w.menus[0].items[0];
test('locking versus item edits conflicts in either save order without losing either input',()=>{
 for(const [field,value] of [['mrn','0002.00'],['price',3],['label','New'],['description','Edited'],['photoLink','https://example.test/photo']]){
  const base=fixture(),locked=structuredClone(base),edited=structuredClone(base);item(locked).lockedForCentric=true;item(edited)[field]=value;
  for(const [local,remote] of [[locked,edited],[edited,locked]]){const changes=diffWorkspace(base,local);validateCommandGuards(changes);assert.ok(mergeWorkspaceChanges(remote,changes).conflicts.length,field);}
  assert.equal(item(edited)[field],value);assert.equal(item(base).lockedForCentric,false);
 }
});
test('observed locked rows allow permitted Experience text edits and explicit unlock with edits',()=>{
 const base=fixture();item(base).lockedForCentric=true;
 const edited=structuredClone(base);item(edited).description='Experience wording';
 assert.equal(validateExperienceChange(base,edited),'');assert.deepEqual(mergeWorkspaceChanges(base,diffWorkspace(base,edited)).conflicts,[]);
 item(edited).lockedForCentric=false;item(edited).mrn='0002.00';const changes=diffWorkspace(base,edited);validateCommandGuards(changes);assert.deepEqual(mergeWorkspaceChanges(base,changes).workspace,edited);
 const remote=structuredClone(base);item(remote).description='Concurrent review';assert.ok(mergeWorkspaceChanges(remote,changes).conflicts.length);
});
test('whole item deletion and replacement retain complete before-state lock protection',()=>{
 const base=fixture(),remote=structuredClone(base);item(remote).lockedForCentric=true;
 const deleted=structuredClone(base);deleted.menus[0].items=[];assert.ok(mergeWorkspaceChanges(remote,diffWorkspace(base,deleted)).conflicts.length);
 const path=['menus',{id:'m'},'items',{id:'i'}],replacement={...item(base),mrn:'0002.00'};
 assert.ok(mergeWorkspaceChanges(remote,[{path,before:{exists:true,value:item(base)},after:{exists:true,value:replacement},guards:[]}]).conflicts.length);
});
test('required lock guards cannot be forged with a version flag; legacy missing guards require upgrade',()=>{
 const base=fixture(),edited=structuredClone(base);item(edited).mrn='0002.00';
 const changes=diffWorkspace(base,edited);assert.equal(requiresGuardUpgrade(changes),false);
 changes[0].guards=changes[0].guards.filter(g=>g.path.at(-1)!=='lockedForCentric');assert.throws(()=>validateCommandGuards(changes),/dependencies/);
 delete changes[0].guardVersion;validateCommandGuards(changes);assert.equal(requiresGuardUpgrade(changes),true);
});
