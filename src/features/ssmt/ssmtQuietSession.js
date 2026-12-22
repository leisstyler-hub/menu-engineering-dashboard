import {diffWorkspace,mergeWorkspaceChanges,equalJson,compactChanges,sameWorkspaceContent,snapshotWorkspaceContent} from './ssmtQuietMerge.js';
export class QuietSaveSession {
 constructor({identity,journal,request,reload,newId=()=>crypto.randomUUID()}){Object.assign(this,{identity,journal,request,reload,newId});this.base=null;this.draft=null;this.pending=null;this.inFlight=false;this.closed=false;this.recoveryConflicts=[];this.resolvedDrafts=[];this.writeChain=Promise.resolve();}
 async protect(incremental=false){
  const record={base:this.base,draft:this.draft,pending:this.pending,revision:this.revision,recoveryConflicts:this.recoveryConflicts,resolvedDrafts:this.resolvedDrafts};
  // IndexedDB captures the snapshot synchronously and orders transactions itself.
  try{const write=Promise.all([this.writeChain,incremental&&this.journal.edit?this.journal.edit(record,{immutableDraft:true}):this.journal.put(record)]);this.writeChain=write.catch(()=>{});await write;}catch(error){throw Object.assign(error,{draftProtectionFailed:true});}
 }
 async initializeOffline(){
  const rows=this.journal.recovered;
  if(!rows.length)throw new Error('No protected device draft is available. Reconnect to load the shared workspace.');
  if(rows.filter(row=>row.pending).length>1)throw new Error('Several saves need confirmation. Reconnect to recover these protected drafts.');
  const primary=rows.find(row=>row.pending)||rows[0];
  if(!primary.base||!primary.draft)throw new Error('A protected draft needs support to recover. It has been retained.');
  this.base=structuredClone(primary.base);this.draft=structuredClone(primary.draft);this.pending=primary.pending||null;this.revision=primary.revision||'';
  for(const row of rows){
   if(row!==primary)this.recoveryConflicts.push({base:row.base,draft:row.draft,conflicts:[]});
   if(row.recoveryConflicts?.length)this.recoveryConflicts.push(...row.recoveryConflicts);
   if(row.resolvedDrafts?.length)this.resolvedDrafts.push(...row.resolvedDrafts);
  }
  this.offerRecovery();await this.protect();await this.journal.removeRecovered();return this.present();
 }
 async initialize(workspace,revision){
  this.base=structuredClone(workspace);this.draft=structuredClone(workspace);this.revision=revision;
  const restore=[];let replayed=false,conflicted=null;
  // Replay immutable ambiguous requests first, then restore unsent draft edits.
  for(const row of this.journal.recovered){
   if(row.resolvedDrafts?.length)this.resolvedDrafts.push(...row.resolvedDrafts);
   if(row.recoveryConflicts?.length)this.recoveryConflicts.push(...row.recoveryConflicts);
   let base=row.base,draft=row.draft;
   if(!base||!draft)throw new Error('A protected draft needs support to recover. It has been retained.');
   if(row.pending){
    try{
     const result=await this.request(row.pending);
     this.validateReceipt(result,row.pending);
     const newer=diffWorkspace(row.pending.submitted,draft),rebased=mergeWorkspaceChanges(result.workspace,newer);
     if(rebased.conflicts.length){this.recoveryConflicts.push({base:row.pending.submitted,draft,conflicts:rebased.conflicts});draft=result.workspace;}else draft=rebased.workspace;
     base=result.workspace;
     replayed=true;
    }catch(error){
     if(error.status===409&&error.details?.code==='SSMT_SAVE_GUARDS_UPGRADE_REQUIRED'&&error.details.workspace){
      // Definitive non-commit: preserve the immutable old request, then rebase
      // from its original journal baseline using the current safety rules.
      this.resolvedDrafts.push({base,draft,pending:row.pending,reason:'Save safety rules updated',at:new Date().toISOString()});
      this.base=structuredClone(error.details.workspace);this.draft=structuredClone(error.details.workspace);this.revision=error.details.revision;
      restore.push({base,draft});replayed=true;continue;
     }
     if(error.status===409&&error.details?.workspace&&error.details?.conflicts){
      if(!conflicted)conflicted={row,details:error.details};else this.recoveryConflicts.push({base,draft,conflicts:error.details.conflicts});
      continue;
     }
     // An unresolved/ambiguous request must keep its exact identity for retry.
     // Keep its original row locked and untouched until it can be confirmed.
     throw Object.assign(new Error('Your protected draft is waiting for its previous save to be confirmed. Reconnect and reopen SSMT.'),{cause:error});
    }
   }
   restore.push({base,draft});
  }
  if(replayed&&this.reload){const latest=await this.reload();this.base=structuredClone(latest.workspace);this.draft=structuredClone(latest.workspace);this.revision=latest.revision;}
  for(const {base,draft} of restore){
   const restored=mergeWorkspaceChanges(this.draft,diffWorkspace(base,draft));
   if(restored.conflicts.length)this.recoveryConflicts.push({base,draft,conflicts:restored.conflicts});
   else this.draft=restored.workspace;
  }
  if(conflicted){
   if(diffWorkspace(this.base,this.draft).length)this.recoveryConflicts.push({base:this.base,draft:this.draft,conflicts:[]});
   this.base=structuredClone(conflicted.row.base);this.draft=structuredClone(conflicted.row.draft);this.pending=conflicted.row.pending;this.conflict=conflicted.details;
  }
  this.offerRecovery();
  await this.protect();await this.journal.removeRecovered();return this.present();
 }
 offerRecovery(){
  if(this.conflict||this.pending)return;
  while(this.recoveryConflicts.length){
   const recovery=this.recoveryConflicts[0];
   const restored=mergeWorkspaceChanges(this.draft,diffWorkspace(recovery.base,recovery.draft));
   if(restored.conflicts.length){this.conflict={workspace:structuredClone(this.draft),revision:this.revision,conflicts:restored.conflicts,recovery};return;}
   this.draft=restored.workspace;this.recoveryConflicts.shift();
  }
 }
 // The editor gets its own copy; retained snapshot branches stay private.
 present(){this.editorSource=structuredClone(this.draft);this.presentedDraft=this.draft;return this.editorSource;}
 async edit(workspace,{immutableEditor=false}={}){
  if(this.closed)return;
  // The editor may still display the pre-acknowledgment snapshot while a
  // journal write is in flight. Apply only its new edits to the rebased draft.
  const before=this.presentedDraft||this.draft;
  // Ordinary typing has nothing to rebase. Copy only changed workspace roots;
  // keep independent snapshots so later caller mutations cannot alter a draft.
  if(sameWorkspaceContent(before,this.draft)){
   this.draft=snapshotWorkspaceContent(this.draft,workspace,immutableEditor?this.editorSource:null);
   this.editorSource=immutableEditor?workspace:null;
   this.presentedDraft=this.draft;
   await this.protect(true);return;
  }
  const merged=mergeWorkspaceChanges(this.draft,diffWorkspace(before,workspace));
  this.editorSource=null;
  this.presentedDraft=structuredClone(workspace);
  if(merged.conflicts.length){this.recoveryConflicts.push({base:before,draft:structuredClone(workspace),conflicts:merged.conflicts});this.offerRecovery();}
  else this.draft=merged.workspace;
  await this.protect();
 }
 validateReceipt(result,pending){if(result?.commandId!==pending.commandId||!result.revision||!Array.isArray(result.workspace?.menus)||!result.committedAt)throw new Error('Save confirmation was incomplete. Your changes remain pending.');}
 get dirty(){return !!this.pending||!equalJson(diffWorkspace(this.base,this.draft),[])||this.recoveryConflicts.length>0;}
 async save(){
  if(this.inFlight||this.closed)return {busy:true};this.inFlight=true;
  try{
   if(!this.pending){
    const changes=diffWorkspace(this.base,this.draft);
    if(!changes.length){
     if(this.reload){
      const latest=await this.reload();
      if(!latest?.revision||!Array.isArray(latest.workspace?.menus))throw new Error('Shared changes could not be confirmed.');
      const edits=diffWorkspace(this.base,this.draft),merged=mergeWorkspaceChanges(latest.workspace,edits);
      if(merged.conflicts.length){this.conflict={workspace:latest.workspace,revision:latest.revision,conflicts:merged.conflicts};throw Object.assign(new Error('Some changes need your choice.'),{status:409});}
      this.base=structuredClone(latest.workspace);this.draft=merged.workspace;this.revision=latest.revision;this.offerRecovery();await this.protect();
     }
     return {workspace:this.present(),revision:this.revision,clean:!this.dirty};
    }
    this.pending={commandId:this.newId(),expectedIdentity:this.identity,workspace:compactChanges(changes),submitted:structuredClone(this.draft)};
   }
   await this.protect(); // Must commit device queue before any network request.
   let result;
   try{result=await this.request(this.pending);}catch(error){
    if(error.status===409&&error.details?.code==='SSMT_SAVE_GUARDS_UPGRADE_REQUIRED'){
     const beforeDraft=this.draft,beforePending=this.pending;
     const staged=Object.assign(Object.create(Object.getPrototypeOf(this)),this,{
      pending:null,conflict:null,resolvedDrafts:[...this.resolvedDrafts,{base:this.base,draft:this.draft,pending:this.pending,reason:'Save safety rules updated',at:new Date().toISOString()}],
     });
     const protectedUpgrade=staged.protect();this.writeChain=staged.writeChain;await protectedUpgrade;
     if(this.draft!==beforeDraft||this.pending!==beforePending){await this.protect();throw Object.assign(new Error('Your draft changed during the safety update. Retry Save; your original request is retained.'),{status:428});}
     this.pending=null;this.conflict=null;this.resolvedDrafts=staged.resolvedDrafts;
     throw Object.assign(new Error('Save safety checks updated. Your draft is protected. Retry Save to check it against the shared version.'),{status:428});
    }
    if(error.status===409&&error.details?.conflicts){this.conflict=error.details;}
    throw error;
   }
   this.validateReceipt(result,this.pending);
   const newer=diffWorkspace(this.pending.submitted,this.draft);
   const rebased=mergeWorkspaceChanges(result.workspace,newer);
   if(rebased.conflicts.length)this.recoveryConflicts.push({base:this.pending.submitted,draft:this.draft,conflicts:rebased.conflicts});
   this.base=structuredClone(result.workspace);this.draft=rebased.workspace;this.revision=result.revision;this.pending=null;this.conflict=null;
   this.offerRecovery();await this.protect();return {...result,workspace:this.present(),clean:!this.dirty};
  }finally{this.inFlight=false;}
 }
 async resolve(choices){
  if(!this.conflict)throw new Error('Reload the latest conflict before choosing.');
  const {workspace,revision,recovery}=this.conflict;
  // Rebase all unsent edits as well as the submitted command, using explicit
  // choices for changed paths. A new command is required after any choice.
  const originalBase=recovery?.base || this.base,originalDraft=recovery?.draft || this.draft;
  let changes=diffWorkspace(originalBase,originalDraft);
  const drop=new Set();
  for(const change of changes){
   const conflict=this.conflict.conflicts.find(c=>equalJson(c.path,change.path));
   if(!conflict)continue;
   const choice=choices[JSON.stringify(change.path)];
   if(!['mine','shared'].includes(choice))throw new Error('Choose a version for every competing change.');
   if(choice==='shared'){drop.add(change);continue;}
   if(conflict.dependency)throw new Error('Linked changes require review together. Both versions remain protected.');
   change.before=conflict.current;change.guards=[];
  }
  changes=changes.filter(change=>!drop.has(change));
  const merged=mergeWorkspaceChanges(workspace,changes);if(merged.conflicts.length)throw new Error('Additional linked changes need review. Both versions remain protected.');
  // Keep the displayed conflict and original draft usable until device storage
  // confirms the choice. A quota failure must not consume the retry state.
  const beforeDraft=this.draft,beforeConflict=this.conflict;
  const staged=Object.assign(Object.create(Object.getPrototypeOf(this)),this,{
   resolvedDrafts:[...this.resolvedDrafts,{base:originalBase,draft:originalDraft,choices,at:new Date().toISOString()}],
   recoveryConflicts:[...this.recoveryConflicts],draft:merged.workspace,conflict:null,
  });
  if(!recovery){staged.base=structuredClone(workspace);staged.revision=revision;staged.pending=null;}else staged.recoveryConflicts.shift();
  staged.offerRecovery();const protectedChoice=staged.protect();this.writeChain=staged.writeChain;await protectedChoice;
  if(this.draft!==beforeDraft||this.conflict!==beforeConflict){
   await this.protect();throw new Error('Your draft changed while resolving. Review the current choices again.');
  }
  for(const key of ['base','draft','revision','pending','conflict','resolvedDrafts','recoveryConflicts'])this[key]=staged[key];
  return this.present();
 }
 async close(){this.closed=true;await this.writeChain;await this.journal.close();}
}
