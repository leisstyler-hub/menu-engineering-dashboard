import { isCommissaryTestWeek } from "./commissaryTestWeek.js";

export const ROXANNE_SAME_DAY_EFFECTIVE_WEEK = "2026-12-28";
export const ROXANNE_DAILY_SERVICE_DAYS = Object.freeze(["monday", "tuesday", "wednesday", "thursday", "friday"]);
export const roxanneDayDeliveryKey = (day) => day === "friday" ? "friday-service" : day;
export const ROXANNE_SAME_DAY_KEYS = Object.freeze(ROXANNE_DAILY_SERVICE_DAYS.map(roxanneDayDeliveryKey));
export const usesRoxanneSameDayDelivery = (cafe, weekStart = "") => cafe === "Roxanne Coffee"
  && weekStart >= ROXANNE_SAME_DAY_EFFECTIVE_WEEK && !isCommissaryTestWeek(weekStart);

export function projectRoxanneSameDayLine(line, byServiceDay) {
  return { ...line, friday: 0, ...Object.fromEntries(ROXANNE_DAILY_SERVICE_DAYS.map((day) =>
    [roxanneDayDeliveryKey(day), Number(byServiceDay?.[day] || 0)])) };
}
