import test from 'node:test';
import assert from 'node:assert/strict';
import {QuietSaveSession} from '../../src/features/ssmt/ssmtQuietSession.js';
import {mergeWorkspaceChanges,expandChanges} from '../../src/features/ssmt/ssmtQuietMerge.js';
const identity={id:'chef',role:'Chef',isAdmin:false};
const fixture=()=>({menus:[{id:'m',name:'Original',items:[{id:'i',mrn:'000123',description:'old'}]}],priceBook:[],modifierGroups:[]});
function journal(recovered=[]){return {recovered,rows:[],async put(row){this.rows.push(structuredClone(row));},async removeRecovered(){this.recovered=[];},async close(){}};}
function receipt(pending,workspace){return {commandId:pending.commandId,workspace,revision:'confirmed',committedAt:'2026-12-01T22:00:00Z'};}
test('lost response retries identical durable command; edits during save remain pending',async()=>{
 const j=journal(),base=fixture();let release,first=true,committed,calls=[];
 const session=new QuietSaveSession({identity,journal:j,newId:()=> 'unique',request:async p=>{assert.ok(j.rows.at(-1).pending);calls.push(structuredClone(p));if(first){first=false;committed=mergeWorkspaceChanges(base,expandChanges(p.workspace)).workspace;throw Error('lost response');}await new Promise(r=>release=r);return receipt(p,committed);}});
 await session.initialize(base,'base');const draft=fixture();draft.menus[0].name='Leo';await session.edit(draft);await assert.rejects(session.save(),/lost response/);
 const saving=session.save();await new Promise(r=>setTimeout(r,0));draft.menus[0].items[0].description='Newer';await session.edit(draft);release();const result=await saving;
 assert.deepEqual(calls[0],calls[1]);assert.equal(result.clean,false);assert.equal(result.workspace.menus[0].items[0].description,'Newer');assert.equal(result.workspace.menus[0].items[0].mrn,'000123');assert.equal(session.pending,null);
});
test('failed device storage prevents sending a command',async()=>{
 const j=journal(),s=new QuietSaveSession({identity,journal:j,request:()=>{throw Error('must not send');}});await s.initialize(fixture(),'base');s.draft.menus[0].name='pending';j.put=async()=>{throw Error('Quota exceeded');};await assert.rejects(s.save(),/Quota/);assert.equal(s.draft.menus[0].name,'pending');
});
test('restart restores unsent edits without replacing newer shared values',async()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].items[0].description='Recovered';shared.menus[0].name='Other user';
 const j=journal([{base,draft}]),s=new QuietSaveSession({identity,journal:j,request:()=>{throw Error('not needed');}});const restored=await s.initialize(shared,'latest');assert.equal(restored.menus[0].name,'Other user');assert.equal(restored.menus[0].items[0].description,'Recovered');assert.ok(s.dirty);assert.equal(j.recovered.length,0);
});
test('restart confirms ambiguous command and retains later draft plus newer server changes',async()=>{
 const base=fixture(),submitted=fixture(),draft=fixture(),shared=fixture();submitted.menus[0].name='Submitted';draft.menus[0].name='Submitted';draft.menus[0].items[0].description='Later';shared.menus[0].name='Submitted';shared.extension='preserve';
 const pending={commandId:'original',expectedIdentity:identity,workspace:{changes:[]},submitted};
 const j=journal([{base,draft,pending}]),s=new QuietSaveSession({identity,journal:j,request:async p=>receipt(p,submitted)});const restored=await s.initialize(shared,'latest');assert.equal(restored.menus[0].items[0].description,'Later');assert.equal(restored.extension,'preserve');assert.equal(s.base.extension,'preserve');
});
test('incomplete confirmation keeps the immutable pending command and protected draft',async()=>{
 const s=new QuietSaveSession({identity,journal:journal(),request:async()=>({revision:'maybe'})});await s.initialize(fixture(),'base');s.draft.menus[0].name='pending';await assert.rejects(s.save(),/incomplete/);assert.ok(s.pending);assert.equal(s.draft.menus[0].name,'pending');
});
test('recovered competing drafts expose choices and keep rejected versions in recovery history',async()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].name='Mine';shared.menus[0].name='Theirs';
 const s=new QuietSaveSession({identity,journal:journal([{base,draft}]),request:async()=>{throw Error('not needed');}});await s.initialize(shared,'latest');assert.equal(s.conflict.conflicts[0].proposed.value,'Mine');
 const path=JSON.stringify(s.conflict.conflicts[0].path);await s.resolve({[path]:'mine'});assert.equal(s.draft.menus[0].name,'Mine');assert.equal(s.base.menus[0].name,'Theirs');assert.ok(s.resolvedDrafts.length);assert.ok(s.dirty);
});
test('linked recovered conflict can retain shared version without leaving a permanently dirty draft',async()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].name='Mine';shared.modifierGroups=[{id:'changed',choices:[]}];
 const s=new QuietSaveSession({identity,journal:journal([{base,draft}]),request:async()=>{throw Error('not needed');}});await s.initialize(shared,'latest');const choices=Object.fromEntries(s.conflict.conflicts.map(c=>[JSON.stringify(c.path),'shared']));await s.resolve(choices);assert.equal(s.draft.menus[0].name,'Original');assert.equal(s.dirty,false);assert.equal(s.resolvedDrafts[0].draft.menus[0].name,'Mine');
});
test('offline restart exposes the protected draft and keeps its previous command identity',async()=>{
 const base=fixture(),draft=fixture();draft.menus[0].name='Offline work';const pending={commandId:'same-save',submitted:draft,workspace:{changes:[]},expectedIdentity:identity};
 const s=new QuietSaveSession({identity,journal:journal([{base,draft,pending,revision:'old'}]),request:async()=>{throw Error('offline');}});await s.initializeOffline();assert.equal(s.draft.menus[0].name,'Offline work');assert.equal(s.pending.commandId,'same-save');assert.equal(s.revision,'old');
});
test('reopening a known conflict preserves every older retained recovery draft',async()=>{
 const base=fixture(),draft=fixture(),older=fixture();draft.menus[0].name='Current';older.menus[0].name='Older protected';const pending={commandId:'original',submitted:draft,workspace:{changes:[]}};
 const s=new QuietSaveSession({identity,journal:journal([{base,draft,pending,recoveryConflicts:[{base,draft:older,conflicts:[]}]}]),request:async()=>{throw Object.assign(Error('conflict'),{status:409,details:{workspace:fixture(),revision:'latest',conflicts:[{path:['menus',{id:'m'},'name'],current:{exists:true,value:'Shared'},proposed:{exists:true,value:'Current'}}]}});}});
 await s.initialize(fixture(),'latest');assert.equal(s.recoveryConflicts[0].draft.menus[0].name,'Older protected');
});
test('typing while acknowledgment is being protected cannot delete a concurrently added menu',async()=>{
 const j=journal(),base=fixture(),local=fixture();local.menus[0].name='Saved local';let release,protecting;
 const entered=new Promise(r=>protecting=r),originalPut=j.put.bind(j);
 j.put=async record=>{const snapshot=structuredClone(record);if(record.base?.menus.length===2&&!record.pending&&!release){await new Promise(r=>{release=r;protecting();});}await originalPut(snapshot);};
 const s=new QuietSaveSession({identity,journal:j,request:async p=>receipt(p,{...structuredClone(local),menus:[...local.menus,{id:'other',name:'Another user',items:[]}]})});
 await s.initialize(base,'base');await s.edit(local);const saving=s.save();await entered;const later=structuredClone(local);later.menus[0].items[0].description='Typed during acknowledgment';const editing=s.edit(later);release();await editing;await saving;
 assert.equal(s.draft.menus.length,2);assert.equal(s.draft.menus[0].items[0].description,'Typed during acknowledgment');
});
