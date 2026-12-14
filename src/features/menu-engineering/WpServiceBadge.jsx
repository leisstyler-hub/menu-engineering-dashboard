import React from 'react';
import {planningProfileFor} from './wpSmartModel.js';
export default function WpServiceBadge({food}) {
 const p=planningProfileFor(food),placement=p.placements[0];
 return <span className="wp-service-line" title={p.planningBasis}>
  <span className={`wp-service-badge wp-service-${placement.toLowerCase()}`}>{placement}</span>
  <span className="wp-service-basis">{p.conflicts.length?'Conflict · review required':p.planningEstimate?'Planning estimate':p.planningBasis}</span>
 </span>;
}
