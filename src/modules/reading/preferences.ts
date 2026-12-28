export const choices = {
  size: ["默认", "15px", "16px", "17px", "18px", "20px"],
  width: ["标准", "紧凑", "宽屏"],
  leading: ["标准", "紧凑", "宽松"],
  font: ["系统", "宋体", "黑体"],
};
export const defaults = {
  size: "默认",
  width: "标准",
  leading: "标准",
  font: "系统",
};
export type Preferences = typeof defaults;
export function preferences(value: unknown) {
  const result = { ...defaults };
  if (!value || typeof value !== "object") return result;
  for (const k of Object.keys(choices) as (keyof Preferences)[]) {
    const option = (value as Preferences)[k];
    if (choices[k].includes(option)) result[k] = option;
  }
  return result;
}
