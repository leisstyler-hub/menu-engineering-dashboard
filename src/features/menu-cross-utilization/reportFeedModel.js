export function currentReportRows(releases,now=new Date().toISOString()){
 const today=Date.parse(now),seen=new Map();
 return [...releases].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||b.collectedAt.localeCompare(a.collectedAt)).flatMap(release=>release.rows.filter(row=>{
  const key=`${row.commodity}|${row.geography}`;
  if(seen.has(key)&&seen.get(key)!==release)return false;seen.set(key,release);
  return Date.parse(row.publishedAt+'T00:00:00Z')<=today&&today<Date.parse(row.expiresAt);
 }));
}
export function reportMatchesLabel(row,label){
 const normalize=s=>String(s).toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
 const text=normalize(label);
 if(/\b(canned|dried|frozen|sauce|soup|paste|puree|juice|powder|mix|blend|vinegar|pie)\b/.test(text))return false;
 const commodity=normalize(row.commodity);
 return (` ${text} `).includes(` ${commodity} `);
}
