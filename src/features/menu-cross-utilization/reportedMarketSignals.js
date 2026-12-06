// Manually checked report summaries; these never become measured price history or SKU mappings.
const usda='https://mymarketnews.ams.usda.gov/filerepo/sites/default/files/3130/2026-11-27/1368345/ams_3130_01687_01.pdf';
const base={source:'USDA AMS National FOB Review',publishedAt:'2026-11-27',period:'2026-11-27 report',country:'US',basis:'Shipping-point market commentary',collectedAt:'2026-12-06'};
export const REPORTED_MARKET_SIGNALS=[
  {...base,id:'tomato-vine',commodity:'Tomatoes',title:'Vine-ripe tomatoes, 5x5 and 5x6',geography:'Mexico crossings through Nogales, Arizona',direction:'Up',summary:'USDA reported higher markets for 5x5 vine-ripe tomatoes and much higher markets for 5x6. The report described very limited supply and strong demand. Larger 4x4 and 4x5 sizes were approximately steady.',url:usda+'#page=18'},
  {...base,id:'tomato-grape',commodity:'Tomatoes',title:'Grape tomatoes',geography:'Mexico crossings through Nogales, Arizona',direction:'Down',summary:'USDA reported a lower market for grape tomatoes, with moderate demand and variation in quality and condition. This differs from the vine-ripe tomato sizes in the same report.',url:usda+'#page=18'},
  {...base,id:'apple-red',commodity:'Apples',title:'Michigan Red Delicious apples, 88s',geography:'Michigan, United States',direction:'Up',summary:'USDA described a slightly higher market for Red Delicious apples in the 88s size. This is specific to the named variety, size and shipping region.',url:usda+'#page=8'},
  {...base,id:'apple-honey',commodity:'Apples',title:'Michigan Honeycrisp apples',geography:'Michigan, United States',direction:'Down',summary:'USDA described a slightly lower Honeycrisp market. The direction differs from Red Delicious 88s in the same Michigan report.',url:usda+'#page=8'},
  {...base,id:'apple-other',commodity:'Apples',title:'Other Michigan apple varieties and sizes',geography:'Michigan, United States',direction:'Steady',summary:'For other Michigan apple varieties and sizes, USDA described markets as approximately steady. No national apple direction is inferred.',url:usda+'#page=8'},
  {id:'pakistan-flour',commodity:'Wheat flour',title:'Pakistan retail wheat flour',country:'PK',geography:'Pakistan domestic retail markets',direction:'Up',source:'FAO GIEWS Food Price Monitoring and Analysis',publishedAt:'2026-11-12',period:'October 2026',collectedAt:'2026-12-06',basis:'Domestic retail market analysis',summary:'FAO reported sharp monthly increases in retail wheat flour prices during October, citing constrained seasonal supply and elevated production and transport costs. This describes Pakistan, not US flour or Seattle supplier prices.',url:'https://www.fao.org/giews/food-prices/price-warnings/detail/en/c/1760843/'},
];

export function reportsForIngredient(label){
  const text=String(label||'').toLowerCase();
  if(/\b(canned|dried|frozen|sauce|soup|paste|puree|juice|ketchup|powder|mix|blend|cider|vinegar|pie|tart|butter|almond|rice|corn|gluten-free)\b/.test(text))return [];
  const commodity=/\btomatoes?\b/.test(text)?'Tomatoes':/\bapples?\b/.test(text)?'Apples':/\b(?:wheat flour|all[ -]purpose flour|flour, (?:wheat|all[ -]purpose))\b/.test(text)?'Wheat flour':null;
  return REPORTED_MARKET_SIGNALS.filter(row=>row.commodity===commodity);
}

// Keep history; current reporting expires by publication date, never collection time.
export function isCurrentReport(row,now=new Date().toISOString()){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(row.publishedAt||''))return false;
  const published=Date.parse(row.publishedAt+'T00:00:00Z');
  if(!Number.isFinite(published)||new Date(published).toISOString().slice(0,10)!==row.publishedAt)return false;
  const age=(Date.parse(now)-published)/86400000;
  return Number.isFinite(age)&&age>=0&&age<=30;
}
