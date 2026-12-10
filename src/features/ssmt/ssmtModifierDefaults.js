export const FREE_MODIFIER_PRICE_ID = 'ssmt-modifier-zero';

// Changing type must not reset any values already entered in the group.
export function selectModifierType(group, type, itemName, areas) {
  const next={ ...group, modifierType: type };
  if(group.defaultFields?.name)next.name={Remove:'Customize',Addition:'Make It Better',Force:'Make It Mine',Custom:'New modifier group'}[type]||group.name;
  if(group.defaultFields?.minQty)next.minQty='0';
  if(group.defaultFields?.maxQty)next.maxQty=String((group.choices||[]).length*(type==='Remove'?1:2));
  if(type==='Remove')next.choices=group.choices?.map(choice=>({...choice,
    ...(choice.mrnDefault?{mrn:'N/A'}:{}),
    ...(choice.priceDefault?{priceSelectorId:FREE_MODIFIER_PRICE_ID,price:'0.00',areaPrices:Object.fromEntries(areas.map(area=>[area,'0.00']))}:{})
  }));
  return next;
}

export function resizeModifierGroup(group, areas) {
  if(group.defaultFields)return selectModifierType(group,group.modifierType,'',areas);
  // Older groups have no provenance. Treat their saved limits as authored.
  return group;
}

export function modifierIsForced(group){return Number(group.minQty)>0;}
