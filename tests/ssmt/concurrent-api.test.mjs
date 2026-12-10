import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/ssmt.js';
import {pack,unpack,revision} from '../../lib/ssmtServer.js';
import {diffWorkspace,compactChanges} from '../../src/features/ssmt/ssmtQuietMerge.js';
test('existing broad-guard commands from two accounts append groups through the authenticated API with receipts',async()=>{
 const keys=['SSMT_ACCOUNTS_ENABLED','SSMT_QUIET_SAVE_ENABLED','SSMT_APP_ORIGIN','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'],old=keys.map(k=>process.env[k]),fetch=globalThis.fetch;
 Object.assign(process.env,{SSMT_ACCOUNTS_ENABLED:'true',SSMT_QUIET_SAVE_ENABLED:'true',SSMT_APP_ORIGIN:'https://app.test',SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'synthetic'});
 const base={updatedAt:'2026-12-10T00:00:00Z',menus:['a','b'].map(id=>({id,name:id,items:[{id:'i',mrn:'0001.00',modifierGroups:[]}]})),modifierGroups:[],priceBook:[]};
 let payload=pack(base),actor='a',writes=0;const receipts=new Map();
 globalThis.fetch=async(url,options)=>{
  const path=String(url);let data;
  if(path.endsWith('/auth/v1/user'))data={id:actor};
  else if(path.includes('ssmt_members?'))data=[{user_id:actor,active:true,work_role:'Chef',is_admin:false}];
  else if(path.includes('ssmt_save_receipts?')){const id=new URL(path).searchParams.get('command_id').slice(3);data=receipts.has(id)?[receipts.get(id)]:[];}
  else if(path.includes('app_records?'))data=[{record_payload:payload}];
  else if(path.includes('rpc/ssmt_commit_command')){const args=JSON.parse(options.body);assert.deepEqual(args.p_expected,payload);payload=args.p_next;writes++;const receipt={request_hash:args.p_hash,result:args.p_result};receipts.set(args.p_command,receipt);data=receipt.result;}
  else throw Error('Unexpected '+path);
  return {ok:true,status:200,json:async()=>data};
 };
 const commands=['a','b'].map((id,index)=>{const draft=structuredClone(base);draft.modifierGroups.push({id:'g'+id,name:'Group '+id,independentCopy:true,choices:[{id:'c',mrn:'0002.00'}]});draft.menus[index].items[0].modifierGroups=['g'+id];return {action:'command',commandId:`${index+1}1111111-1111-4111-8111-111111111111`,expectedIdentity:{id,role:'Chef',isAdmin:false},workspace:compactChanges(diffWorkspace(base,draft))};});
 const send=async command=>{actor=command.expectedIdentity.id;const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};await handler({method:'POST',headers:{origin:'https://app.test',cookie:'__Host-ssmt=synthetic.token'},body:command},res);return res;};
 try{
  for(const command of commands){const result=await send(command);assert.equal(result.code,200,JSON.stringify(result.body));}
  const saved=unpack(payload);assert.equal(writes,2);assert.deepEqual(saved.modifierGroups.map(g=>g.id),['ga','gb']);assert.deepEqual(saved.menus.map(m=>m.items[0].modifierGroups),[['ga'],['gb']]);assert.equal(saved.menus[0].items[0].mrn,'0001.00');
  const replay=await send(commands[0]);assert.equal(replay.code,200);assert.equal(writes,2);
  const duplicate=structuredClone(commands[1]);duplicate.commandId='99999999-1111-4111-8111-111111111111';duplicate.workspace.changes.push(duplicate.workspace.changes[0]);assert.equal((await send(duplicate)).code,400);assert.equal(writes,2);
  const legacy=structuredClone(commands[0]);legacy.commandId='88888888-1111-4111-8111-111111111111';
  for(const change of legacy.workspace.changes){delete change.guardVersion;change.guards=change.guards.filter(index=>legacy.workspace.guards[index].path.at(-1)!=='lockedForCentric');}
  const rejected=await send(legacy);assert.equal(rejected.code,409);assert.equal(rejected.body.code,'SSMT_SAVE_GUARDS_UPGRADE_REQUIRED');assert.equal(writes,2);
  const previous={...receipts.get(commands[0].commandId).result,commandId:legacy.commandId};
  receipts.set(legacy.commandId,{request_hash:revision({changes:legacy.workspace,expectedIdentity:legacy.expectedIdentity}),result:previous});
  const oldReplay=await send(legacy);assert.equal(oldReplay.code,200);assert.deepEqual(oldReplay.body,previous);assert.equal(writes,2);
 }finally{globalThis.fetch=fetch;keys.forEach((key,i)=>old[i]===undefined?delete process.env[key]:process.env[key]=old[i]);}
});
