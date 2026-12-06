import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const sql=readFileSync(new URL('../supabase/menu-intelligence-reference-cache.sql',import.meta.url),'utf8');
const tokenA='11111111-1111-4111-8111-111111111111',tokenB='22222222-2222-4222-8222-222222222222';
test('isolated public-reference cache grants one daily claim and keeps previous data on failure',async()=>{
 const db=new PGlite();
 try{
 await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');await db.exec(sql);await db.exec(sql);
 let result=await db.query('SELECT public.claim_market_reference_refresh($1::uuid) AS result',[tokenA]);assert.equal(result.rows[0].result.claimed,true);
 result=await db.query('SELECT public.claim_market_reference_refresh($1::uuid) AS result',[tokenB]);assert.equal(result.rows[0].result.claimed,false);
 result=await db.query('SELECT public.finish_market_reference_refresh($1::uuid,$2::jsonb) AS result',[tokenB,JSON.stringify({schemaVersion:1,series:[],outlook:[]})]);assert.equal(result.rows[0].result.saved,false);
 const sample=JSON.stringify({schemaVersion:1,series:[],outlook:[]});
 await db.query('SELECT public.finish_market_reference_refresh($1::uuid,$2::jsonb)',[tokenA,sample]);
 await db.exec("UPDATE public.menu_intelligence_reference_cache SET last_attempt_at=now()-interval '25 hours'");
 result=await db.query('SELECT public.claim_market_reference_refresh($1::uuid) AS result',[tokenB]);assert.equal(result.rows[0].result.claimed,true);
 await db.query('SELECT public.finish_market_reference_refresh($1::uuid,NULL)',[tokenB]);
 result=await db.query('SELECT public.read_market_reference_cache() AS result');assert.equal(result.rows[0].result.snapshot.schemaVersion,1);assert.equal(result.rows[0].result.status,'failed');
 await db.exec('SET ROLE anon');await assert.rejects(()=>db.query('SELECT public.read_market_reference_cache()'));await assert.rejects(()=>db.query('SELECT * FROM public.menu_intelligence_reference_cache'));await db.exec('RESET ROLE');
 await db.exec('SET ROLE service_role');result=await db.query('SELECT public.read_market_reference_cache() AS result');assert.equal(result.rows[0].result.status,'failed');
 }finally{await db.close();}
});
