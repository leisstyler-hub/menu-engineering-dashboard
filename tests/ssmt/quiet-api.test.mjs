import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/ssmt.js';
import {pack,unpack,revision} from '../../lib/ssmtServer.js';
import {diffWorkspace} from '../../src/features/ssmt/ssmtQuietMerge.js';
const response=()=>({setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
test('command saves merge fresh state, replay receipts and reject identity/payload mismatch without writes',async()=>{
 const keys=['SSMT_ACCOUNTS_ENABLED','SSMT_QUIET_SAVE_ENABLED','SSMT_APP_ORIGIN','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'],old=keys.map(k=>process.env[k]),fetch=globalThis.fetch;
 Object.assign(process.env,{SSMT_ACCOUNTS_ENABLED:'true',SSMT_QUIET_SAVE_ENABLED:'true',SSMT_APP_ORIGIN:'https://app.test',SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'synthetic'});
 const base={updatedAt:'2026-12-01T00:00:00.000Z',menus:[{id:'m',name:'Original',items:[{id:'i',mrn:'0001',description:'old'}]}],modifierGroups:[],priceBook:[]},local=structuredClone(base),remote=structuredClone(base);
 local.menus[0].items[0].description='local';remote.menus[0].name='remote';let payload=pack(remote),receipt=null,writes=0,role='Chef',admin=true;
 globalThis.fetch=async(url,options)=>{
  const path=String(url);let data;
  if(path.endsWith('/auth/v1/user'))data={id:'one'};
  else if(path.includes('ssmt_members?'))data=[{user_id:'one',active:true,work_role:role,is_admin:admin}];
  else if(path.includes('ssmt_save_receipts?'))data=receipt&&path.includes(command.commandId)?[receipt]:[];
  else if(path.includes('app_records?'))data=[{record_payload:payload}];
  else if(path.includes('rpc/ssmt_commit_command')){const args=JSON.parse(options.body);assert.deepEqual(args.p_expected,payload);writes++;payload=args.p_next;receipt={request_hash:args.p_hash,result:args.p_result};data=receipt.result;}
  else throw Error('Unexpected '+path);
  return {ok:true,status:200,json:async()=>data};
 };
 const command={action:'command',commandId:'11111111-1111-4111-8111-111111111111',expectedIdentity:{id:'one',role:'Chef',isAdmin:true},workspace:{changes:diffWorkspace(base,local)}};
 async function send(body=command){const res=response();await handler({method:'POST',headers:{origin:'https://app.test',cookie:'__Host-ssmt=synthetic.token'},body},res);return res;}
 try{
  let res=await send();assert.equal(res.code,200,JSON.stringify(res.body));assert.equal(writes,1);assert.equal(unpack(payload).menus[0].name,'remote');assert.equal(unpack(payload).menus[0].items[0].description,'local');assert.equal(res.body.revision,revision(payload));assert.ok(res.body.committedAt);
  res=await send();assert.equal(res.code,200,JSON.stringify(res.body));assert.equal(writes,1);
  res=await send({...command,workspace:{changes:[]}});assert.equal(res.code,409);assert.equal(writes,1);
  res=await send({...command,expectedIdentity:{id:'other',role:'Chef',isAdmin:true}});assert.equal(res.code,403);assert.equal(writes,1);
  const guarded=command.workspace.changes;
  for(const changes of [guarded.map(({guards,...change})=>change),guarded.map(change=>({...change,guards:change.guards.slice(1)})),guarded.map(change=>({...change,guards:change.guards.map(guard=>({...guard,before:{exists:'invalid'}}))}))]){
   res=await send({...command,commandId:'33333333-3333-4333-8333-333333333333',workspace:{changes}});
   assert.equal(res.code,400,JSON.stringify(res.body));assert.equal(writes,1);
  }
  for(const nextRole of ['Chef','Experience']){
   role=nextRole;admin=false;const fresh=unpack(payload),unauthorized=structuredClone(fresh);
   if(role==='Chef')unauthorized.menus[0].owners=[{id:'someone',email:'synthetic@example.test'}];else unauthorized.menus[0].name='Forbidden rename';
   res=await send({...command,commandId:'44444444-4444-4444-8444-444444444444',expectedIdentity:{id:'one',role,isAdmin:false},workspace:{changes:diffWorkspace(fresh,unauthorized)}});
   assert.equal(res.code,403,JSON.stringify(res.body));assert.equal(writes,1);
  }
  delete process.env.SSMT_QUIET_SAVE_ENABLED;res=await send();assert.equal(res.code,503);assert.equal(writes,1);
 }finally{globalThis.fetch=fetch;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});
