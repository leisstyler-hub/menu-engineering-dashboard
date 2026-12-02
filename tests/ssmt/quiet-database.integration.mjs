// Isolated PostgreSQL engine only. Never imports environment or production clients.
import {createRequire} from 'node:module';
const {PGlite}=createRequire(process.env.SSMT_TEST_DEPENDENCIES || import.meta.url)('@electric-sql/pglite');
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create table app_records(record_id text primary key,record_payload jsonb,updated_at timestamptz,updated_at_text text);');
await db.exec(readFileSync('supabase/ssmt-accounts.sql','utf8'));
const actor='11111111-1111-4111-8111-111111111111',command='22222222-2222-4222-8222-222222222222',hash='a'.repeat(64),id='ssmt|workspace|current';
await db.query('insert into auth.users values($1)',[actor]);
await db.query("insert into ssmt_members(user_id,email,work_role,is_admin) values($1,'synthetic@example.test','Chef',true)",[actor]);
const before={data:'preserved'},next={'Record ID':id,ssmtPayloadEncoding:'gzip-base64-json-v1',compressedWorkspace:'synthetic'};
await db.query('insert into app_records(record_id,record_payload) values($1,$2)',[id,before]);
await db.exec(readFileSync('supabase/ssmt-protect-workspace.sql','utf8'));
if(!process.argv.includes('--baseline')){
 const migration=readFileSync('supabase/ssmt-quiet-save.sql','utf8');
 await db.exec(migration);
 assert.deepEqual((await db.query('select record_payload from app_records where record_id=$1',[id])).rows[0].record_payload,before);
 assert.equal((await db.query('select * from ssmt_workspace_backups')).rows.length,0);
 assert.equal((await db.query('select * from ssmt_audit')).rows.length,0);
 // Reapplying an interrupted deployment must not rewrite operational data.
 await db.exec(migration);
 assert.deepEqual((await db.query('select record_payload from app_records where record_id=$1',[id])).rows[0].record_payload,before);
 assert.equal((await db.query('select * from ssmt_save_receipts')).rows.length,0);
 assert.equal((await db.query('select * from ssmt_save_conflicts')).rows.length,0);
}
const result={commandId:command,revision:'new-revision',committedAt:'2026-12-01T22:00:00Z'};
const args=[actor,command,hash,before,next,[{kind:'test',action:'edited'}],'Chef',true,result];
const call=()=>db.query('select ssmt_commit_command($1,$2,$3,$4,$5,$6,$7,$8,$9) as result',args);
assert.deepEqual((await call()).rows[0].result,result);
assert.deepEqual((await call()).rows[0].result,result);
assert.equal((await db.query('select * from ssmt_workspace_backups')).rows.length,1);
assert.equal((await db.query('select * from ssmt_audit')).rows.length,1);
assert.equal((await db.query('select * from ssmt_save_receipts')).rows.length,1);
args[2]='b'.repeat(64);await assert.rejects(call(),/identity reused/);args[2]=hash;
args[7]=false;await assert.rejects(call(),/membership changed/);args[7]=true;
args[1]='33333333-3333-4333-8333-333333333333';args[8]={...result,commandId:args[1]};await assert.rejects(call(),/Workspace changed/);
assert.equal((await db.query('select * from ssmt_save_receipts')).rows.length,1);
args[3]=next;args[4]={...next,changed:true};
await db.exec("alter table ssmt_save_receipts add constraint force_receipt_failure check (command_id='22222222-2222-4222-8222-222222222222') not valid");
await assert.rejects(call(),/force_receipt_failure/);
assert.deepEqual((await db.query('select record_payload from app_records')).rows[0].record_payload,next);
assert.equal((await db.query('select * from ssmt_workspace_backups')).rows.length,1);
assert.equal((await db.query('select * from ssmt_audit')).rows.length,1);
await assert.rejects(db.query('delete from app_records where record_id=$1',[id]),/deletion is prohibited/);
await db.exec('set role authenticated');
await assert.rejects(db.query('select * from ssmt_save_receipts'),/permission denied/);
await assert.rejects(call(),/permission denied/);
await db.close();console.log('Quiet-save SQL: duplicate replay, identity, CAS, receipt rollback, backups, audit and privilege checks passed.');
