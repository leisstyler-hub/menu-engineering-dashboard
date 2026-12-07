const allowedDirections=new Set(['Up','Down','Steady','Context']);
const baseUrl='https://www.ams.usda.gov/mnreports/fvwtrds.pdf';
const day=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const instant=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value);
const keys=(value,allowed)=>Object.keys(value).every(key=>allowed.includes(key));
export function validateReportRelease(value){
 if(!value||!keys(value,['schemaVersion','sourceId','publishedAt','collectedAt','contentHash','sourceUrl','rows','skipped'])||value.schemaVersion!==1||value.sourceId!=='usda-shipping-trends'||value.sourceUrl!==baseUrl||!day(value.publishedAt)||!instant(value.collectedAt)||Date.parse(value.publishedAt)>Date.parse(value.collectedAt)||!/^[a-f0-9]{64}$/.test(value.contentHash)||!Number.isInteger(value.skipped)||value.skipped<0||!Array.isArray(value.rows)||value.rows.length<10||value.rows.length>1000)throw Error('Invalid report release');
 const ids=new Set();
 for(const row of value.rows){
  if(!row||!keys(row,['id','commodity','title','geography','country','direction','summary','publishedAt','collectedAt','source','url','page','contentHash','basis','period','collectionMethod','expiresAt'])||!/^[a-f0-9]{64}$/.test(row.id)||ids.has(row.id)||row.contentHash!==value.contentHash||row.publishedAt!==value.publishedAt||row.collectedAt!==value.collectedAt||!Number.isInteger(row.page)||row.page<1||row.page>40||row.url!==`${baseUrl}#page=${row.page}`||row.source!=='USDA AMS National Shipping Point Trends'||row.country!=='US'||!allowedDirections.has(row.direction)||!text(row.commodity,200)||!text(row.title,200)||!text(row.geography,300)||!text(row.summary,6000)||!text(row.period,600)||!text(row.basis,300)||!text(row.collectionMethod,100)||row.expiresAt!==new Date(Date.parse(value.publishedAt+'T00:00:00Z')+14*86400000).toISOString())throw Error('Invalid report row');
  ids.add(row.id);
 }
 if(JSON.stringify(value).length>3000000)throw Error('Report too large');
 return value;
}
