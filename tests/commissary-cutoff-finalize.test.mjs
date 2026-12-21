
import test from "node:test";
import assert from "node:assert/strict";
import { makeWeeklyDigestHandler } from "../api/commissary/weekly-digest.js";
import { cutoffInstant } from "../lib/commissaryCutoffSchedule.js";
import { buildOrderRecord } from "../src/features/commissary-ordering/commissaryModel.js";
import { changedDraftQuantities } from "../src/features/commissary-ordering/commissaryDraftObservation.js";
import { DIGEST_COLUMNS } from "../lib/commissaryWeeklyDigest.js";
import storageHandler from "../api/storage/records.js";

test("Wednesday reports positive unsaved drafts separately but never commits order quantities", async ()=>{
  const weekStart="2026-12-28",now=new Date("2026-12-24T01:00:27Z");
  const prior=buildOrderRecord({cafe:"Dawson",weekStart,now:new Date("2026-12-24T00:59:45Z")});
  prior.grill.core.items["5294.29"]={mrn:"5294.29",item:"Grilled Vegetables",portion:"1/2 cup",itemWasteCost:0.8757};
  prior.grill.core.quantities["5294.29"].friday=10;
  const staged=structuredClone(prior);staged.grill.core.quantities["5294.29"].friday=15;
  const key="commissaryDigest|"+weekStart;
  const draftId="commissaryDraft|"+weekStart+"|dawson|test";
  const calls=[];
  const storage=async(path,options={})=>{
    calls.push([path,options]);
    if(options.method){
      if(path.includes("on_conflict"))assert.equal(JSON.parse(options.body)[0].record_id,key);
      else assert.equal(new URL("http://synthetic/"+path).searchParams.get("record_id"),"eq."+key);
      return [{record_id:key}];
    }
    if(path.includes("commissaryDraft"))return [{record_id:draftId,updated_at:prior.updatedAt,record_payload:{
      "Record ID":draftId,cafe:"Dawson",weekStart,changes:changedDraftQuantities(prior,staged),staged,
    }}];
    return [{record_id:prior["Record ID"],record_type:"Commissary Order",updated_at:prior.updatedAt,record_payload:prior}];
  };
  const provider=async(url,options)=>{
    if(options.method==="GET")return Response.json({id:1});
    const body=JSON.parse(options.body);
    if(url.endsWith("/sheets"))return Response.json({resultCode:0,result:{id:1,columns:DIGEST_COLUMNS.map((title,i)=>({title,id:i+1}))}});
    if(url.endsWith("/rows")){
      const col=title=>DIGEST_COLUMNS.indexOf(title)+1;
      assert(body.some(row=>row.cells.some(c=>c.columnId===col("Unsaved Quantity")&&c.value===15)
        &&row.cells.some(c=>c.columnId===col("Saved Quantity")&&c.value===10)));
      assert(!body.some(row=>row.cells.some(c=>c.columnId===col("Saved Quantity")&&c.value===15)));
      return Response.json({resultCode:0,result:body.map((_,i)=>({id:i+100}))});
    }
    return Response.json({resultCode:0});
  };
  const res=()=>({setHeader(){},status(code){this.code=code;return this;},json(body){return {code:this.code,...body}}});
  const handler=makeWeeklyDigestHandler({env:{CRON_SECRET:"synthetic",SMARTSHEET_ACCESS_TOKEN:"synthetic"},storage,fetcher:provider,now:()=>now});
  assert.equal(new Date(cutoffInstant(weekStart)).toISOString(),"2026-12-24T01:00:00.000Z");
  const result=await handler({method:"GET",headers:{authorization:"Bearer synthetic"}},res());
  assert.equal(result.emailAccepted,true);
  assert.equal(result.draftLines,1);
  assert.equal(prior.grill.core.quantities["5294.29"].friday,10);
  assert(calls.every(([path,options])=>!options.method||!path.includes("commissaryOrder")));
  const direct=await storageHandler({method:"POST",body:{action:"upsertRecords",records:[prior],context:{tool:"commissaryOrders"}}},res());
  assert.equal(direct.code,403);
});
