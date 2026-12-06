// Discovery hints only: a food family does not certify a comparable market series.
export function suggestCommodityFamily(label) {
  const text=String(label||'').toLowerCase();
  if (/\b(sauce|soup|base|seasoning|dressing|blend|mix)\b/.test(text)) return null;
  if (/\b(coconut|almond|soy|oat|cashew|peanut|plant)\b/.test(text)&&/\b(milk|butter|cream|cheese|yogurt)\b/.test(text)) return null;
  const families=[['Poultry',/\b(chicken|turkey)\b/],['Beef',/\bbeef\b/],['Pork',/\b(pork|bacon|ham)\b/],['Dairy',/\b(milk|butter|cream|cheese|yogurt)\b/],['Oils',/\boil\b/],['Grains',/\b(rice|wheat|oats|barley)\b/],['Produce',/\b(carrots?|cabbage|onions?|potatoes?|tomatoes?|lettuce|celery)\b/]];
  const found=families.filter(([,pattern])=>pattern.test(text));
  return found.length===1?found[0][0]:null;
}

export function compareIngredientPresence(data,a,b) {
  if(data?.source!=='recipe-ingredient-presence')return {status:'unsupported',rows:[]};
  const selected=[a,b].map(name=>data.menus.find(menu=>menu.name===name));
  if(a===b||selected.some(menu=>!menu?.hasIngredientData))return {status:'incomplete',rows:[]};
  const keys=[...new Set(selected.flatMap(menu=>menu.matchKeys))];
  const rows=keys.map(key=>({key,label:data.ingredientLabels[key],menus:selected.filter(menu=>menu.matchKeys.includes(key)).map(menu=>menu.name),family:suggestCommodityFamily(data.ingredientLabels[key]),mappingStatus:'Unreviewed',marketChange:null})).sort((x,y)=>x.label.localeCompare(y.label));
  return {status:'available',rows,releaseVersion:data.releaseVersion,coverageNote:'This presence cohort excludes approved pantry ingredients, including some cooking oils. Total commodity exposure is unknown. Ingredient quantities, recipe-level links and reviewed market mappings are not included.'};
}
