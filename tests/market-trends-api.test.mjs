import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/market-trends.js';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;return this;}});
test('market API serves attributed public history and forecasts without upstream calls or writes',async()=>{
 const old=global.fetch;global.fetch=()=>{throw Error('No upstream call allowed');};
 try {const res=response();await handler({method:'GET',url:'/api/market-trends'},res);assert.equal(res.code,200);assert.equal(res.value.data.schemaVersion,1);assert.equal(res.value.data.series.length,9);assert.equal(res.value.data.sources[0].id,'bls');assert.match(res.headers['Cache-Control'],/s-maxage/);assert.equal(Object.hasOwn(res.value.data,'ingredients'),false);}
 finally{global.fetch=old;}
});
test('market API rejects writes and caller-selected queries',async()=>{
 let res=response();await handler({method:'POST'},res);assert.equal(res.code,405);
 res=response();await handler({method:'GET',url:'/api/market-trends?url=https://evil.test'},res);assert.equal(res.code,400);
});
