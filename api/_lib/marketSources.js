import XLSX from 'xlsx';
import {MARKET_SERIES} from '../../src/features/menu-cross-utilization/marketTrendModel.js';

const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(T.*Z)?$/.test(value)&&Number.isFinite(Date.parse(value));

export function parseBlsHistory(payload,expectedIds) {
  if(payload?.status!=='REQUEST_SUCCEEDED'||!Array.isArray(payload.Results?.series))throw Error('BLS request failed');
  const input=payload.Results.series;
  if(input.length!==expectedIds.length||new Set(input.map(row=>row.seriesID)).size!==expectedIds.length)throw Error('Missing or duplicate BLS series');
  return input.map(series=>{
    const metadata=MARKET_SERIES.find(row=>row.id===series.seriesID);
    if(!metadata||!expectedIds.includes(metadata.id)||!Array.isArray(series.data))throw Error('Unexpected BLS series');
    const observations=series.data.filter(row=>row.period!=='M13').map(row=>{
      if(!/^M(0[1-9]|1[0-2])$/.test(row.period)||!/^\d{4}$/.test(row.year)||typeof row.value!=='string'||!row.value.trim()||!Number.isFinite(Number(row.value))||Number(row.value)<0)throw Error('Invalid BLS observation');
      return {period:`${row.year}-${row.period.slice(1)}`,value:Number(row.value),preliminary:(row.footnotes||[]).some(note=>note.code==='P')};
    }).sort((a,b)=>a.period.localeCompare(b.period));
    if(!observations.length||new Set(observations.map(row=>row.period)).size!==observations.length)throw Error('Missing or duplicate BLS observations');
    return {...metadata,source:'bls',unit:'Producer price index points (series-specific base)',observations};
  });
}

export function parseErsOutlook(csv,publishedAt) {
  if(!validDate(publishedAt))throw Error('ERS publication date required');
  const book=XLSX.read(csv,{type:'string',raw:true});
  const rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:null,raw:true});
  if(JSON.stringify(rows[0])!==JSON.stringify(['Producer Price Index item','Attribute','Unit','Value']))throw Error('Unexpected ERS columns');
  const groups=new Map();
  for(const [category,attribute,unit,raw] of rows.slice(1)){
    const match=/^(Lower bound|Midpoint|Upper bound) of forecast interval (\d{4})$/.exec(attribute||'');
    if(!match)continue;
    if(typeof category!=='string'||!category||category.length>160||unit!=='Percent change')throw Error('Invalid ERS forecast');
    const value=raw===null||raw===''?null:Number(raw);
    if(value!==null&&!Number.isFinite(value))throw Error('Invalid ERS number');
    const key=`${category}|${match[2]}`;
    const forecast=groups.get(key)||{category,year:Number(match[2]),low:null,midpoint:null,high:null,publishedAt};
    const field={'Lower bound':'low',Midpoint:'midpoint','Upper bound':'high'}[match[1]];
    if(forecast[`_${field}`])throw Error('Duplicate ERS forecast');
    forecast[field]=value;forecast[`_${field}`]=true;groups.set(key,forecast);
  }
  if(!groups.size)throw Error('No ERS forecasts');
  return [...groups.values()].map(({category,year,low,midpoint,high,publishedAt})=>{
    if((low!==null&&midpoint!==null&&low>midpoint)||(high!==null&&midpoint!==null&&midpoint>high)||(low!==null&&high!==null&&low>high))throw Error('Invalid ERS interval');
    return {category,year,low,midpoint,high,publishedAt};
  });
}

export {validateMarketSnapshot} from '../../src/features/menu-cross-utilization/marketTrendModel.js';
