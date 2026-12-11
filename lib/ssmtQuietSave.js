import {validateFlagAuthors} from "../src/features/ssmt/ssmtFlags.js";
import {failure,service,storedWorkspace,pack,revision} from './ssmtServer.js';
import {mergeWorkspaceChanges,expandChanges,validateCommandGuards,requiresGuardUpgrade} from '../src/features/ssmt/ssmtQuietMerge.js';
import {validateWorkspaceShape,validateExperienceChange,auditChanges} from '../src/features/ssmt/ssmtAudit.js';
import {validateOpeningChange} from '../src/features/ssmt/ssmtOpening.js';
import {decodeSaveWorkspace} from './ssmtSaveTransport.js';
export const quietSaveEnabled=()=>process.env.SSMT_QUIET_SAVE_ENABLED==='true';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function workspaceReply(workspace,rev,extra={}){
 const packed=pack(workspace);
 if(packed.compressedWorkspace.length>4000000||packed.uncompressedWorkspaceBytes>40000000)throw failure('Shared workspace exceeds the safe transport size.',413);
 return {ok:true,workspaceEncoding:'gzip-base64-json-v1',compressedWorkspace:packed.compressedWorkspace,revision:rev,...extra};
}
export async function commitQuietSave(actor,body){
 if(!quietSaveEnabled())throw failure('Background collaboration is not activated. Your draft remains protected on this device.',503);
 const expected=body.expectedIdentity;
 if(!expected||expected.id!==actor.user_id||expected.role!==actor.work_role||expected.isAdmin!==actor.is_admin)throw failure('The signed-in account or permissions changed. Resume with the original account.',403);
 if(!uuid.test(body.commandId||''))throw failure('Invalid save identity.');
 const input=decodeSaveWorkspace(body);let changes;
 try{changes=expandChanges(input);}catch(error){throw failure(error.message);}
 if(!Array.isArray(changes)||changes.length>20000)throw failure('Invalid change set.');
 try{validateCommandGuards(changes);}catch(error){throw failure(error.message);}
 const hash=revision({changes:input,expectedIdentity:expected});
 const [receipt]=await service(`ssmt_save_receipts?actor_id=eq.${encodeURIComponent(actor.user_id)}&command_id=eq.${body.commandId}&select=request_hash,result&limit=1`);
 if(receipt){if(receipt.request_hash!==hash)throw failure('This save identity was already used for different changes.',409);return receipt.result;}
 if(requiresGuardUpgrade(changes)){
  const stored=await storedWorkspace();
  const error=failure('This save needs the updated SSMT safety checks. Preserve your private draft and reopen the updated app. No changes from this request were applied.',409);
  error.details={code:'SSMT_SAVE_GUARDS_UPGRADE_REQUIRED',...workspaceReply(stored.workspace,stored.revision)};
  throw error;
 }
 // Retry the complete read/merge/validate/CAS transaction, never a stale snapshot.
 for(let attempt=0;attempt<3;attempt++){
  const stored=await storedWorkspace();let merged;
  try{merged=mergeWorkspaceChanges(stored.workspace,changes);}catch(error){throw failure(error.message);}
  if(merged.conflicts.length){
   const error=failure('Some changes need your choice. Both versions have been retained.',409);
   error.details={conflicts:merged.conflicts,...workspaceReply(stored.workspace,stored.revision)};
   // Durable competing versions, private to this account. No canonical write.
   await service('ssmt_save_conflicts?on_conflict=actor_id,command_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({actor_id:actor.user_id,command_id:body.commandId,request_hash:hash,changes:input,conflicts:merged.conflicts,base_revision:stored.revision})});
   throw error;
  }
  const next={...merged.workspace,updatedAt:new Date().toISOString()};
  if(!next.menus?.length)throw failure('Refusing an empty workspace.');
  const shape=validateWorkspaceShape(next);if(shape)throw failure(shape);
  const assignmentsChanged=next.menus.some(menu=>{const old=stored.workspace.menus.find(m=>m.id===menu.id);return JSON.stringify(old?.owners||[])!==JSON.stringify(menu.owners||[])||old?.leadOwnerId!==menu.leadOwnerId||old?.dueDate!==menu.dueDate;});
  const members=assignmentsChanged&&actor.is_admin?await service('ssmt_members?select=user_id,email,active'):[];
  const opening=validateOpeningChange(stored.workspace,next,actor,members);if(opening)throw failure(opening,403);
      const flagAuthorError = validateFlagAuthors(stored.workspace, next, actor);
      if (flagAuthorError) throw failure(flagAuthorError, 403);
  if(actor.work_role==='Experience'){const error=validateExperienceChange(stored.workspace,next);if(error)throw failure(error,403);}
  const packed=pack(next),result=workspaceReply(next,revision(packed),{commandId:body.commandId,committedAt:next.updatedAt});
  try{
   return await service('rpc/ssmt_commit_command',{method:'POST',body:JSON.stringify({p_actor:actor.user_id,p_command:body.commandId,p_hash:hash,p_expected:stored.payload,p_next:packed,p_events:auditChanges(stored.workspace,next),p_role:actor.work_role,p_admin:actor.is_admin,p_result:result})});
  }catch(error){if(error.statusCode!==409||attempt===2)throw error;}
 }
}
