import { addDays, cutoffDateForWeek, isWeekLocked, pacificParts } from "../src/features/commissary-ordering/commissaryModel.js";

export const cutoffWindow = (weekStart, now) => {
  const local = pacificParts(now);
  return local.date===cutoffDateForWeek(weekStart)&&local.hour===17&&isWeekLocked(weekStart,now);
};

export function cutoffInstant(weekStart) {
  // Wednesday 17:00 America/Los_Angeles is either Thursday 00:00Z or 01:00Z.
  const date=addDays(cutoffDateForWeek(weekStart),1);
  for(const hour of ["00","01"]){
    const utc=new Date(`${date}T${hour}:00:00Z`);
    if(cutoffWindow(weekStart,utc)) return utc.valueOf();
  }
  throw new Error("The service week's cutoff did not resolve.");
}

