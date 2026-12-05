import React,{useId} from 'react';
const ringStyle={taste:{label:'Taste',fill:'#f3d58e',ink:'#69450c'},aroma:{label:'Aroma',fill:'#b7d6aa',ink:'#31582b'},texture:{label:'Texture',fill:'#b6d3e9',ink:'#264f72'}};
const point=(r,a)=>[260+r*Math.cos(a*Math.PI/180),260+r*Math.sin(a*Math.PI/180)];
function arc(r,start,end,reverse=false){const p=point(r,reverse?end:start),q=point(r,reverse?start:end);return `M${p} A${r} ${r} 0 ${end-start>180?1:0} ${reverse?0:1} ${q}`;}
function wedge(inner,outer,start,end){
 // Split full circles to avoid the coincident SVG arc endpoint case.
 if(end-start>=359.99){return `M260 ${260-outer} A${outer} ${outer} 0 1 1 260 ${260+outer} A${outer} ${outer} 0 1 1 260 ${260-outer} M260 ${260-inner} A${inner} ${inner} 0 1 0 260 ${260+inner} A${inner} ${inner} 0 1 0 260 ${260-inner}`;}
 const a=point(outer,start),b=point(outer,end),c=point(inner,end),d=point(inner,start),large=end-start>180?1:0;
 return `M${a} A${outer} ${outer} 0 ${large} 1 ${b} L${c} A${inner} ${inner} 0 ${large} 0 ${d} Z`;
}
export default function WpTactGraphic({wheel,highlighted,onSelect}){
 const id=useId().replace(/:/g,'');
 const muted=segment=>highlighted.length&&!segment.contributors.some(k=>highlighted.includes(k));
 const segment=(s,dimension,inner,outer,index,fill,ink)=>{
  const mid=(s.start+s.end)/2,bottom=Math.sin(mid*Math.PI/180)>.1;
  const pathId=`${id}-${dimension}-${index}`,label=dimension==='color'?`${s.foodName}: ${s.tag}`:`${ringStyle[dimension].label}: ${s.tag}`;
  const chosen=()=>onSelect({dimension,tag:s.tag,contributors:s.contributors,label});
  const short=s.tag==='White/Cream'?'Cream':s.tag==='Crisp/Crunchy'?'Crunchy':s.tag==='Sour/Acidic'?'Acidic':s.tag;
  const radius=(inner+outer)/2,available=radius*(s.end-s.start)*Math.PI/180;
  return <g key={`${dimension}-${index}`} role="button" tabIndex="0" aria-label={label} onClick={chosen} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chosen();}}} className="wp-wheel-segment" opacity={muted(s)?.22:1} data-testid={dimension==='color'?'tact-color-segment':'tact-intensity-segment'} data-food-key={s.foodKey} data-tag={s.tag} data-start={s.start} data-end={s.end}>
   <title>{label}. Select to see contributing foods.</title>
   <path d={wedge(inner,outer,s.start,s.end)} fill={fill} fillRule="evenodd" stroke="#fffdf5" strokeWidth="2"/>
   <path id={pathId} d={arc(radius,s.start+1,s.end-1,bottom)} fill="none" stroke="none"/>
   {available>short.length*(dimension==='color'?7:8)+12&&<text fill={ink} fontSize={dimension==='color'?14:16} fontWeight="700" dy="5" pointerEvents="none"><textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">{short}</textPath></text>}
  </g>;
 };
 return <svg viewBox="0 0 520 520" role="group" aria-label="Taste Aroma Color Texture wheel" className="wp-tact-graphic">
  <circle cx="260" cy="260" r="248" fill="#f7f5ee"/>
  {wheel.rings.map((r,i)=>{const style=ringStyle[r.dimension];return <g key={r.dimension} aria-label={`${style.label} ring`}><circle cx="260" cy="260" r={145+i*40} fill="none" stroke={style.fill} strokeOpacity=".25" strokeWidth="36"/>{r.segments.map((s,j)=>segment(s,r.dimension,127+i*40,163+i*40,j,style.fill,style.ink))}</g>;})}
  <circle cx="260" cy="260" r="119" fill="#e6e7df"/>
  {wheel.colors.map((s,i)=>segment(s,'color',45,119,i,s.fill,s.fill==='#285238'?'#fff':'#000'))}
  {!wheel.colors.length&&<text x="260" y="215" textAnchor="middle" fontSize="14" fill="#647269">Add foods to build color</text>}
  <circle cx="260" cy="260" r="45" fill="#101419" stroke="#fffdf5" strokeWidth="3"/>
  <text x="260" y="258" textAnchor="middle" fill="white" fontSize="20" fontWeight="800">TACT</text><text x="260" y="273" textAnchor="middle" fill="#d5e6da" fontSize="9">YOUR BUILD</text>
 </svg>;
}
