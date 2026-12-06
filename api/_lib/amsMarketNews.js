const SOURCE='https://mymarketnews.ams.usda.gov/mymarketnews-api/reports';
const ENDPOINT='https://marsapi.ams.usda.gov/services/v1.2/reports';
const TTL=6*60*60*1000;
const LIMIT=2_000_000;

async function boundedJson(response) {
  if(!response.ok||Number(response.headers.get('content-length'))>LIMIT)throw Error('Source unavailable');
  const reader=response.body.getReader();let bytes=0;const chunks=[];
  try {
    while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>LIMIT)throw Error('Source too large');chunks.push(value);}
  } finally {await reader.cancel();}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function createAmsCatalogReader({fetchImpl=(...args)=>fetch(...args),now=Date.now}={}) {
  let cached=null,pending=null,retryAt=0,lastKey=null;
  return async function read(key) {
    if(!key)return {status:'not-configured',sourceUrl:SOURCE,reports:[],retrievedAt:null};
    if(key!==lastKey){cached=null;retryAt=0;lastKey=key;}
    if(cached&&now()-Date.parse(cached.retrievedAt)<TTL)return {...cached,status:'available'};
    if(pending)return pending;
    if(now()<retryAt)return cached?{...cached,status:'stale'}:{status:'unavailable',sourceUrl:SOURCE,reports:[],retrievedAt:null};
    pending=(async()=>{
      try {
        const response=await fetchImpl(ENDPOINT,{headers:{Accept:'application/json',Authorization:`Basic ${Buffer.from(`${key}:`).toString('base64')}`},redirect:'error',signal:AbortSignal.timeout(12000)});
        const payload=await boundedJson(response);
        // USDA documentation wraps the table of contents in results; accept its raw array variant too.
        const input=Array.isArray(payload)?payload:payload.results;
        if(!Array.isArray(input)||!input.length||input.length>10000)throw Error('Invalid report catalog');
        const reports=input.map(row=>{
          if(!/^\d{1,12}$/.test(String(row.slug_id))||typeof row.slug_name!=='string'||!row.slug_name||row.slug_name.length>100||typeof row.report_name!=='string'||!row.report_name||row.report_name.length>500)throw Error('Invalid report');
          return {id:String(row.slug_id),slug:row.slug_name,title:row.report_name};
        });
        cached={sourceUrl:SOURCE,retrievedAt:new Date(now()).toISOString(),reports};
        return {...cached,status:'available'};
      } catch {
        retryAt=now()+60000;
        return cached?{...cached,status:'stale'}:{status:'unavailable',sourceUrl:SOURCE,reports:[],retrievedAt:null};
      } finally {pending=null;}
    })();
    return pending;
  };
}
