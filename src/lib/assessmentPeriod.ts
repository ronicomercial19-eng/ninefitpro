import { businessDate } from "../services/dailyContextRules";

export function assessmentPeriod(days: number, now = new Date()) {
  const end = businessDate(now);
  const start = new Date(end + "T12:00:00Z");
  start.setUTCDate(start.getUTCDate() - Math.max(0, days - 1));
  const lower = start.toISOString().slice(0, 10);
  return (date: string) => !days || (date.slice(0, 10) >= lower && date.slice(0, 10) <= end);
}
