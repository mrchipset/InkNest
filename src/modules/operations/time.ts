export function wallTime(timestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(timestamp);
  const p = Object.fromEntries(parts.map((i) => [i.type, i.value]));
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
}
// Check both sides of a possible DST change, rejecting ambiguous or missing minutes.
export function resolveTime(value: string, zone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))
    throw Error("请选择日期和时间");
  const guess = Date.parse(value + ":00Z");
  if (!Number.isFinite(guess)) throw Error("时间无效");
  const matches = new Set<number>();
  for (const shift of [-86400000, 0, 86400000]) {
    const anchor = guess + shift;
    const offset = Date.parse(wallTime(anchor, zone) + ":00Z") - anchor;
    const candidate = guess - offset;
    if (wallTime(candidate, zone) === value) matches.add(candidate);
  }
  if (matches.size !== 1)
    throw Error("该时间不存在或因夏令时重复，请选择其他时间");
  return [...matches][0];
}
