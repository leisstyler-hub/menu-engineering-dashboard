import {marketChange,sourceState} from './marketTrendModel.js';
export function ingredientMovement(benchmark,snapshot,months=1,now=new Date().toISOString()){
 const series=snapshot?.series?.find(row=>row.id===benchmark?.id);
 const change=marketChange(series?.observations||[],months);
 const freshness=sourceState(snapshot?.retrievedAt,change.period,now);
 const current=freshness==='Current snapshot'&&Number.isFinite(change.change);
 const direction=!current?'Unknown':change.change>0?'Up':change.change<0?'Down':'Steady';
 const detail=current?`${benchmark.title}: ${change.change.toFixed(1)}%, ${change.previousPeriod} to ${change.period}. Candidate category context, not this ingredient's price.`:`Category movement unknown. ${series?freshness:'No matched observations'}.`;
 return {current,direction,freshness,detail};
}
