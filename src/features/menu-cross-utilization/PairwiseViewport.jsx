import React, { useLayoutEffect, useRef, useState } from 'react';

// Keep scroll updates here so navigating does not rerender every matrix cell.
export default function PairwiseViewport({ children }) {
  const viewport = useRef(null);
  const [position, setPosition] = useState({ x: 0, y: 0, maxX: 0, maxY: 0 });
  useLayoutEffect(() => {
    const node = viewport.current;
    const measure = () => setPosition({
      x: Math.round(node.scrollLeft), y: Math.round(node.scrollTop),
      maxX: Math.max(0, node.scrollWidth - node.clientWidth),
      maxY: Math.max(0, node.scrollHeight - node.clientHeight),
    });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    node.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => { observer.disconnect(); node.removeEventListener('scroll', measure); };
  }, [children]);

  return <>
    <div className="mb-3 grid shrink-0 grid-cols-[1fr_1fr_auto] items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
      {[['Columns', 'x', 'maxX', 'left'], ['Rows', 'y', 'maxY', 'top']].map(([label, axis, max, property]) => (
        <label key={axis} className="min-w-0 text-xs font-bold text-slate-700">
          <span className="flex justify-between gap-2"><span>{label}</span><span className="font-normal">{position[max] ? `${Math.round(position[axis] / position[max] * 100)}%` : 'All visible'}</span></span>
          <input type="range" className="pairwise-navigation-range block w-full" min="0" max={position[max]} step="1"
            aria-label={`Scroll matrix ${label.toLowerCase()}`} disabled={!position[max]} value={position[axis]}
            onChange={event => viewport.current.scrollTo({ [property]: Number(event.target.value), behavior: 'instant' })} />
        </label>
      ))}
      <button type="button" aria-label="Back to first cell" title="Back to first cell" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        onClick={() => viewport.current.scrollTo({ left: 0, top: 0, behavior: 'instant' })}>Reset</button>
    </div>
    <div ref={viewport} data-testid="pairwise-matrix-grid"
      className="pairwise-matrix-scroll min-h-0 flex-1 rounded-lg border border-slate-200"
      role="region" aria-label="Scrollable Pairwise matrix" tabIndex={0}>
      {children}
    </div>
  </>;
}
