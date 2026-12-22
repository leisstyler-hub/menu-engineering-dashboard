import test from 'node:test';
import assert from 'node:assert/strict';
import {QuietSaveSession} from '../../src/features/ssmt/ssmtQuietSession.js';
import {mergeWorkspaceChanges,expandChanges} from '../../src/features/ssmt/ssmtQuietMerge.js';
const identity={id:'chef',role:'Chef',isAdmin:false};
const fixture=()=>({menus:[{id:'m',name:'Original',items:[{id:'i',mrn:'000123',description:'old'}]}],priceBook:[],modifierGroups:[]});
function journal(recovered=[]){return {recovered,rows:[],async put(row){this.rows.push(structuredClone(row));},async removeRecovered(){this.recovered=[];},async close(){}};}
function receipt(pending,workspace){return {commandId:pending.commandId,workspace,revision:'confirmed',committedAt:'2026-12-01T22:00:00Z'};}
test('a pending command with current safety guards replays unchanged after unrelated modifier work',async()=>{
 const base=fixture();base.menus.push({id:'other',name:'Other',items:[]});
 const submitted=structuredClone(base);submitted.menus[0].items[0].modifierGroups=['new-group'];submitted.modifierGroups.push({id:'new-group',name:'New',independentCopy:true,choices:[]});
 const draft=structuredClone(submitted);draft.menus[0].items[0].description='Typed after blocked save';
 const remote=structuredClone(base);remote.modifierGroups.push({id:'other-group',name:'Other',independentCopy:true,choices:[]});
 const pending={commandId:'unchanged-old-request',expectedIdentity:identity,submitted,workspace:{changes:diffWorkspace(base,submitted)}};
 let sent=0,saved=remote;const session=new QuietSaveSession({identity,journal:journal([{base,draft,pending}]),reload:async()=>({workspace:saved,revision:'latest'}),request:async request=>{assert.deepEqual(request,pending);sent++;const merged=mergeWorkspaceChanges(remote,expandChanges(request.workspace));assert.deepEqual(merged.conflicts,[]);saved=merged.workspace;return receipt(request,merged.workspace);}});
 await session.initialize(remote,'current');assert.equal(sent,1);assert.equal(session.pending,null);assert.equal(session.conflict,undefined);assert.equal(session.draft.menus[0].items[0].description,'Typed after blocked save');assert.equal(session.base.menus[0].items[0].description,'old');assert.equal(session.draft.modifierGroups.length,2);assert.equal(session.dirty,true);
});

const upgradeError=workspace=>Object.assign(Error('update required'),{status:409,details:{code:'SSMT_SAVE_GUARDS_UPGRADE_REQUIRED',workspace,revision:'latest'}});
test('legacy rejection archives original command and rebases original baseline before a new identity',async()=>{
 const base=fixture(),draft=fixture();draft.menus[0].items[0].mrn='000124';const pending={commandId:'old',submitted:structuredClone(draft),workspace:{changes:[]}};
 draft.menus[0].items[0].description='Later typing';const shared=fixture();shared.menus[0].name='Other user';let calls=0;
 const j=journal([{base,draft,pending}]),s=new QuietSaveSession({identity,journal:j,newId:()=> 'new',request:async p=>{if(++calls===1){assert.equal(p.commandId,'old');throw upgradeError(shared);}assert.equal(p.commandId,'new');return receipt(p,mergeWorkspaceChanges(shared,expandChanges(p.workspace)).workspace);}});
 await s.initialize(shared,'latest');assert.equal(s.pending,null);assert.equal(s.resolvedDrafts[0].pending.commandId,'old');assert.equal(s.draft.menus[0].name,'Other user');assert.equal(s.draft.menus[0].items[0].description,'Later typing');assert.equal(s.draft.menus[0].items[0].mrn,'000124');
 await s.save();assert.equal(s.dirty,false);
});
test('legacy rejection cannot hide a changed item lock or erase its protected draft on quota failure',async()=>{
 const base=fixture(),draft=fixture();draft.menus[0].items[0].mrn='000124';const pending={commandId:'old',submitted:draft,workspace:{changes:[]}},shared=fixture();shared.menus[0].items[0].lockedForCentric=true;
 const j=journal([{base,draft,pending}]),s=new QuietSaveSession({identity,journal:j,request:async()=>{throw upgradeError(shared);}});
 j.put=async()=>{throw Error('Quota');};await assert.rejects(s.initialize(shared,'latest'),/Quota/);assert.equal(j.recovered[0].pending.commandId,'old');assert.equal(j.recovered[0].draft.menus[0].items[0].mrn,'000124');
 const retry=new QuietSaveSession({identity,journal:journal(j.recovered),request:async()=>{throw upgradeError(shared);}});await retry.initialize(shared,'latest');assert.ok(retry.conflict.conflicts.length);assert.equal(retry.conflict.recovery.draft.menus[0].items[0].mrn,'000124');
});
test('active legacy upgrade is transactional across quota failures and overlapping typing',async()=>{
 const j=journal(),s=new QuietSaveSession({identity,journal:j,request:async()=>{throw upgradeError(fixture());}});await s.initialize(fixture(),'base');s.draft.menus[0].items[0].mrn='000124';s.pending={commandId:'old',submitted:structuredClone(s.draft),workspace:{changes:[]}};
 const put=j.put.bind(j);j.put=async row=>{if(!row.pending)throw Error('Quota');return put(row);};await assert.rejects(s.save(),/Quota/);assert.equal(s.pending.commandId,'old');assert.equal(s.resolvedDrafts.length,0);
 let release,entered;const waiting=new Promise(r=>entered=r);j.put=async row=>{if(!row.pending){await new Promise(r=>{release=r;entered();});}return put(row);};
 const saving=s.save();await waiting;const later=structuredClone(s.draft);later.menus[0].items[0].description='During archive';const editing=s.edit(later);release();await editing;await assert.rejects(saving,/draft changed/);assert.equal(s.pending.commandId,'old');assert.equal(j.rows.at(-1).draft.menus[0].items[0].description,'During archive');
 j.put=put;await assert.rejects(s.save(),/Retry Save/);assert.equal(s.pending,null);assert.equal(s.resolvedDrafts[0].pending.commandId,'old');assert.equal(s.draft.menus[0].items[0].description,'During archive');
});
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
 const base=fixture();base.menus[0].items[0].modifierGroups=['changed'];const draft=structuredClone(base),shared=structuredClone(base);draft.menus[0].name='Mine';shared.modifierGroups=[{id:'changed',choices:[]}];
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


test('ordinary edits isolate caller mutations and retain independent presented snapshots',async()=>{
 const j=journal(),s=new QuietSaveSession({identity,journal:j,request:()=>{throw Error('must not send');}});
 await s.initialize(fixture(),'base');
 const input=fixture();input.menus[0].items[0].description='typed';
 await s.edit(input);input.menus[0].items[0].mrn='caller mutation';
 assert.equal(s.draft.menus[0].items[0].mrn,'000123');
 // A receipt replaces the private snapshot; the editor still shows the previous one.
 s.draft=structuredClone(s.draft);s.draft.menus[0].name='rebased shared';
 const next=fixture();next.menus[0].items[0].description='typed again';
 await s.edit(next);
 assert.equal(s.draft.menus[0].name,'rebased shared');
 assert.equal(s.draft.menus[0].items[0].description,'typed again');
 assert.equal(j.rows.at(-1).draft.menus[0].name,'rebased shared');
});

test('immutable editor roots retain newer typing and shared rebase through acknowledgment',async()=>{
 const j=journal(),base=fixture();base.priceBook=[{id:'p',price:'1.00'}];base.modifierGroups=[{id:'g',choices:[{id:'c',mrn:'0009',price:'0.50'}]}];
 let release,entered;const requested=new Promise(resolve=>entered=resolve);
 const s=new QuietSaveSession({identity,journal:j,request:async p=>{entered();await new Promise(resolve=>release=resolve);const shared=mergeWorkspaceChanges(base,expandChanges(p.workspace)).workspace;shared.menus.push({id:'shared',name:'Another user',items:[]});return receipt(p,shared);}});
 const initial=await s.initialize(base,'base');await s.edit(initial,{immutableEditor:true});
 const first={...initial,menus:[{...initial.menus[0],items:[{...initial.menus[0].items[0],description:'first'}]}]};await s.edit(first,{immutableEditor:true});
 const saving=s.save();await requested;
 const later={...first,menus:[{...first.menus[0],items:[{...first.menus[0].items[0],description:'newer'}]}]};
 await s.edit(later,{immutableEditor:true});release();const confirmed=await saving;
 assert.equal(confirmed.workspace.menus.length,2);assert.equal(s.draft.menus[0].items[0].description,'newer');
 const next={...confirmed.workspace,menus:confirmed.workspace.menus.map(m=>m.id==='m'?{...m,items:[{...m.items[0],description:'after ack'}]}:m),priceBook:[{id:'p',price:'2.00'}],modifierGroups:[{id:'g',choices:[{id:'c',mrn:'0009',price:'0.75'}]}]};
 await s.edit(next,{immutableEditor:true});assert.equal(s.draft.menus.length,2);assert.equal(s.draft.menus[0].items[0].description,'after ack');
 assert.equal(j.rows.at(-1).draft.priceBook[0].price,'2.00');
 assert.equal(s.draft.modifierGroups[0].choices[0].mrn,'0009');assert.equal(s.draft.modifierGroups[0].choices[0].price,'0.75');
});


test('ordinary snapshots preserve root edits, row order and removed fields through save',async()=>{
 const base={...fixture(),extension:{authority:'preserved'},priceBook:[{id:'price',price:'1.00'}],modifierGroups:[{id:'group',choices:[{id:'choice',mrn:'0009',label:'old'}]}]};
 let submitted;
 const s=new QuietSaveSession({identity,journal:journal(),request:async p=>{submitted=mergeWorkspaceChanges(base,expandChanges(p.workspace)).workspace;return receipt(p,submitted);}});
 await s.initialize(base,'base');
 const next=structuredClone(base);next.menus.unshift({id:'new',items:[],name:'new'});delete next.menus[1].items[0].description;
 next.modifierGroups[0].choices[0].label='new';next.priceBook=[];next.extension={authority:'editor-only change ignored'};
 await s.edit(next);const result=await s.save();
 assert.deepEqual(result.workspace.menus,next.menus);
 assert.deepEqual(result.workspace.modifierGroups,next.modifierGroups);
 assert.deepEqual(result.workspace.priceBook,[]);
 assert.deepEqual(result.workspace.extension,base.extension);
 assert.equal(result.clean,true);
});


test('workspace returned to the editor cannot mutate retained branches after a shallow edit',async()=>{
 const s=new QuietSaveSession({identity,journal:journal(),request:()=>{throw Error('must not send');}});
 const shown=await s.initialize(fixture(),'base');
 const next={...shown,menus:shown.menus.map(menu=>({...menu,name:'changed name'}))};
 await s.edit(next);
 next.menus[0].items[0].mrn='caller changed retained item';
 assert.equal(s.draft.menus[0].items[0].mrn,'000123');
 assert.equal(s.presentedDraft.menus[0].items[0].mrn,'000123');
});

test('first immutable editor edit protects changed and unchanged branches independently',async()=>{
 const j=journal(),s=new QuietSaveSession({identity,journal:j,request:()=>{throw Error('must not send');}});
 const shown=await s.initialize(fixture(),'base');
 const next={...shown,menus:shown.menus.map(menu=>({...menu,name:'first edit'}))};
 await s.edit(next,{immutableEditor:true});
 next.menus[0].name='caller mutation';shown.menus[0].items[0].mrn='changed outside session';
 assert.equal(s.draft.menus[0].name,'first edit');assert.equal(s.draft.menus[0].items[0].mrn,'000123');
 assert.equal(j.rows.at(-1).draft.menus[0].name,'first edit');
 assert.equal(j.rows.at(-1).draft.menus[0].items[0].mrn,'000123');
});

test('failed protection during shared conflict choice preserves retry and original draft',async()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].name='Mine';shared.menus[0].name='Theirs';
 const j=journal([{base,draft}]),s=new QuietSaveSession({identity,journal:j,request:async()=>{throw Error('must not send');}});await s.initialize(shared,'latest');
 const before=structuredClone({draft:s.draft,base:s.base,pending:s.pending,conflict:s.conflict,resolved:s.resolvedDrafts,recovery:s.recoveryConflicts});
 const choices=Object.fromEntries(s.conflict.conflicts.map(c=>[JSON.stringify(c.path),'shared']));const put=j.put;j.put=async()=>{throw Error('Quota exceeded');};
 await assert.rejects(s.resolve(choices),/Quota/);assert.deepEqual({draft:s.draft,base:s.base,pending:s.pending,conflict:s.conflict,resolved:s.resolvedDrafts,recovery:s.recoveryConflicts},before);
 j.put=put;await s.resolve(choices);assert.equal(s.draft.menus[0].name,'Theirs');assert.equal(s.resolvedDrafts.length,1);assert.equal(s.resolvedDrafts[0].draft.menus[0].name,'Mine');
});

import {diffWorkspace,validateCommandGuards} from '../../src/features/ssmt/ssmtQuietMerge.js';
test('description editing can merge beside unrelated modifier work but respects item lock',()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].items[0].description='new description';shared.modifierGroups=[{id:'unrelated',name:'Other work',choices:[]}];
 const changes=diffWorkspace(base,draft);validateCommandGuards(changes);const result=mergeWorkspaceChanges(shared,changes);assert.equal(result.conflicts.length,0);assert.equal(result.workspace.modifierGroups[0].name,'Other work');
 shared.menus[0].items[0].lockedForCentric=true;assert.equal(mergeWorkspaceChanges(shared,changes).conflicts.length,1);
 const forged=changes.map(c=>({...c,guards:c.guards.filter(g=>g.path.at(-1)!=='lockedForCentric')}));assert.throws(()=>validateCommandGuards(forged),/dependencies/);
});
test('editing while conflict protection is pending restores durable latest draft and retry state',async()=>{
 const base=fixture(),draft=fixture(),shared=fixture();draft.menus[0].name='Mine';shared.menus[0].name='Theirs';
 const j=journal([{base,draft}]),s=new QuietSaveSession({identity,journal:j,request:async()=>{throw Error('must not send');}});await s.initialize(shared,'latest');
 const choices=Object.fromEntries(s.conflict.conflicts.map(c=>[JSON.stringify(c.path),'shared']));
 const originalConflict=structuredClone(s.conflict);const put=j.put.bind(j);let release,entered;
 const started=new Promise(r=>entered=r);let first=true;
 j.put=async row=>{if(first){first=false;entered();await new Promise(r=>release=r);}await put(row);};
 const resolving=s.resolve(choices);const rejected=assert.rejects(resolving,/changed/i);await started;
 const next=structuredClone(s.draft);next.menus[0].items[0].description='Newest edit';const editing=s.edit(next);
 release();await editing;await rejected;
 assert.equal(s.draft.menus[0].items[0].description,'Newest edit');assert.deepEqual(s.conflict,originalConflict);
 assert.equal(j.rows.at(-1).draft.menus[0].items[0].description,'Newest edit');assert.equal(s.resolvedDrafts.length,0);
});
