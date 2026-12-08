import {validateReportRelease} from '../../src/features/menu-cross-utilization/reportFeedValidation.js';
import {createHash} from 'node:crypto';
export const REPORT_URL='https://www.ams.usda.gov/mnreports/fvwtrds.pdf';
const hash=value=>createHash('sha256').update(value).digest('hex');
export function classifyPrice(text){
  const phrases=[...text.matchAll(/\bPrices\s+([^.!?]+)[.!?]/gi)].map(m=>m[1].trim());
  if(phrases.length!==1)return 'Context';
  const phrase=phrases[0];
  if(/^(?:(?:slightly|much|generally) )?higher$/i.test(phrase))return 'Up';
  if(/^(?:(?:slightly|much|generally) )?lower$/i.test(phrase))return 'Down';
  if(/^(?:generally )?(?:unchanged|steady)$/i.test(phrase))return 'Steady';
  return 'Context'; // Form-specific, mixed or ambiguous commentary is never flattened to one arrow.
}
export function parseShippingPages(pages,{collectedAt=new Date().toISOString(),contentHash}={}){
  const date=pages[0]?.find(i=>/^\w+ \d{2}, \d{4}$/.test(i.str))?.str;
  const timestamp=Date.parse(date ? date+' 00:00:00 GMT' : '');
  if(!Number.isFinite(timestamp)||timestamp>Date.parse(collectedAt))throw Error('Invalid report publication date');
  const publishedAt=new Date(timestamp).toISOString().slice(0,10);
  if(!pages[0]?.some(i=>i.str==='NATIONAL SHIPPING POINT TRENDS'))throw Error('Unexpected report layout');
  const introductory=pages[0].filter(i=>i.y>=610&&i.y<665).sort((a,b)=>b.y-a.y||a.x-b.x).map(i=>i.str).join(' ').replace(/\s+/g,' ');
  const period=introductory.match(/Prices are for .+?unless otherwise stated\./i)?.[0];
  if(!period)throw Error('Missing price comparison period');
  const rows=[];let skipped=0;
  for(let n=0;n<pages.length;n++){
    let commodity=null,region=null,parts=[];
    const flush=()=>{
      if(!region)return;
      const summary=parts.join(' ').replace(/\s+/g,' ').trim();
      if(!commodity||!summary||summary.length>6000||!/[.!?)]$/.test(summary)){skipped++;return;}
      rows.push({id:hash(`${publishedAt}|${commodity}|${region}|${summary}`),commodity,title:commodity,geography:region,country:'US',direction:classifyPrice(summary),summary,publishedAt,collectedAt,source:'USDA AMS National Shipping Point Trends',url:`${REPORT_URL}#page=${n+1}`,page:n+1,contentHash,basis:'Shipping-point report; named forms and markets only',period,collectionMethod:'Automatic public report extraction',expiresAt:new Date(timestamp+14*86400000).toISOString()});
    };
    // PDF text runs retain separate uppercase region labels. Never carry identity across page boundaries.
    const items=pages[n].filter(i=>i.y>80&&i.y<665&&i.str.trim()).sort((a,b)=>b.y-a.y||a.x-b.x);
    for(const item of items){
      const s=item.str.trim();
      if(/^---[A-Z]/.test(s)){flush();commodity=s.slice(3).trim();region=null;parts=[];continue;}
      if(item.x>80&&/^[A-Z ,()\/-]{3,}$/.test(s)){flush();commodity=null;region=null;parts=[];continue;}
      if(item.x<40&&/^[A-Z][A-Z ,().'0-9\/-]{2,}$/.test(s)){
        flush();region=s;parts=[];continue;
      }
      if(region)parts.push(s);
    }
    // The final paragraph can continue on the next page even when it ends in punctuation.
    // Without a following structural boundary, quarantine it instead of guessing completeness.
    if(region)skipped++;
  }
  if(rows.length<10||rows.length>1000)throw Error('Unexpected report coverage');
  return validateReportRelease({schemaVersion:1,sourceId:'usda-shipping-trends',publishedAt,collectedAt,contentHash,sourceUrl:REPORT_URL,rows,skipped});
}
export async function collectShippingReport({fetchImpl=fetch,now=new Date().toISOString()}={}){
  const response=await fetchImpl(REPORT_URL,{signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!response.ok||!response.body)throw Error(`Report download failed (HTTP ${response.status})`);
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;if(size>5_000_000){throw Error('Report too large');}chunks.push(chunk);}
  const bytes=Buffer.concat(chunks);
  if(bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Expected PDF');
  // Explicit import keeps the worker in the serverless bundle and registers
  // PDF.js's Node worker handler without relying on its computed import path.
  await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc=await getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true}).promise;
  try{
    if(doc.numPages>40)throw Error('Report page limit');
    const pages=[];let chars=0;
    for(let n=1;n<=doc.numPages;n++){
      const content=await(await doc.getPage(n)).getTextContent();
      const items=content.items.map(i=>({str:i.str||'',x:Math.round(i.transform[4]),y:Math.round(i.transform[5])}));
      chars+=items.reduce((sum,i)=>sum+i.str.length,0);if(chars>500000)throw Error('Report text limit');pages.push(items);
    }
    return parseShippingPages(pages,{collectedAt:now,contentHash:hash(bytes)});
  }finally{await doc.destroy();}
}
