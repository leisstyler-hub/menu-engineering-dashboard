import test from 'node:test';
import assert from 'node:assert/strict';
import {presenceRecord,updatePresence} from '../../lib/ssmtPresence.js';
const body={sessionId:'11111111-1111-4111-8111-111111111111',activity:'editing',location:{screen:'editor',menuId:'m'},user_id:'spoof',name:'spoof',value:'private draft'};
test('presence uses authenticated identity and transmits no field contents',()=>{
 const row=presenceRecord(body,{user_id:'real'},new Date('2026-12-10T00:00:00Z'));
 assert.equal(row.user_id,'real');assert.equal(row.menu_id,'m');assert.equal('value' in row,false);assert.equal('name' in row,false);
 assert.throws(()=>presenceRecord({...body,location:{screen:'arbitrary',menuId:'m'}},{user_id:'real'}));
});
test('presence is opt-in and excludes stale and inactive members in the query',async()=>{
 const old=process.env.SSMT_PRESENCE_ENABLED;
 try {
  delete process.env.SSMT_PRESENCE_ENABLED;
  assert.equal((await updatePresence(body,{user_id:'real'},()=>{throw Error('must not write');})).enabled,false);
  process.env.SSMT_PRESENCE_ENABLED='true';const calls=[];
  await updatePresence(body,{user_id:'real'},async(path,options)=>{calls.push({path,options});return [];},new Date('2026-12-10T00:01:00Z'));
  assert.match(calls[1].path,/ssmt_members.active=eq.true/);assert.match(decodeURIComponent(calls[1].path),/updated_at=gte.2026-12-10T00:00:00.000Z/);
 } finally {if(old===undefined)delete process.env.SSMT_PRESENCE_ENABLED;else process.env.SSMT_PRESENCE_ENABLED=old;}
});
