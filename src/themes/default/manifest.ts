import { z } from "zod";
export const manifest = {
  id: "ink",
  name: "墨色山川",
  version: "1.0.0",
  settings: z.strictObject({
    name: z.string().trim().min(1).max(36),
    title: z.string().trim().min(1).max(50),
    description: z.string().trim().max(140),
    icpFiling: z.string().trim().max(64).default(""),
    policeFiling: z.string().trim().max(64).default(""),
    logo: z.string().regex(/^$|^\/api\/v1\/media\/[a-f\d-]{36}\/file$/),
    menu: z
      .array(
        z.strictObject({
          label: z.string().trim().min(1).max(16),
          href: z
            .string()
            .trim()
            .max(300)
            .refine((value) => {
              if (/[\s\\]/.test(value)) return false;
              if (value.startsWith("/")) return !value.startsWith("//");
              return (
                value.startsWith("https://") && z.url().safeParse(value).success
              );
            }),
        }),
      )
      .min(1)
      .max(8)
      .refine((menu) => new Set(menu.map((i) => i.href)).size === menu.length),
  }),
};
export type Settings = z.infer<typeof manifest.settings>;
export const defaults: Settings = {
  name: "InkNest",
  title: "墨巢手记",
  description: "记录开发实践、技术探索与日常思考。",
  icpFiling: "",
  policeFiling: "",
  logo: "",
  menu: [
    { label: "首页", href: "/" },
    { label: "归档", href: "/archives" },
    { label: "分类", href: "/categories" },
    { label: "标签", href: "/tags" },
  ],
};
export const pageTemplates = {
  default: "默认 · 正文",
  wide: "宽版 · 项目展示",
  profile: "简介 · 关于我",
} as const;
export type PageTemplate = keyof typeof pageTemplates;
