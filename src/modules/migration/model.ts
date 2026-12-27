import { z } from "zod";
export const options = z
  .strictObject({
    action: z.enum(["inspect", "import", "verify", "rollback"]),
    source: z.string().min(1).optional(),
    run: z.uuid().optional(),
    "dry-run": z.boolean().default(false),
    publish: z.boolean().default(false),
    update: z.boolean().default(false),
  })
  .refine(
    (o) =>
      o.action === "rollback" ? !!o.run && !o.source : !!o.source && !o.run,
    "Supply --source, or --run for rollback",
  )
  .refine(
    (o) => o.action === "import" || (!o.update && !o.publish),
    "Only import accepts --update and --publish",
  );
export type Options = z.infer<typeof options>;
export type Source = {
  tablePrefix: string;
  authors: { uid: number; name: string }[];
  id: string;
  site: string;
  uploads: string;
  postPattern: string;
  pagePattern: string;
  entries: {
    cid: number;
    type: "page" | "post";
    title: string;
    slug: string;
    body: string;
    created: number;
    modified: number;
    status: string;
    protected: boolean;
    authorId: number;
    terms: number[];
  }[];
  terms: {
    mid: number;
    kind: "category" | "tag";
    name: string;
    slug: string;
    parent: number;
  }[];
  attachments: { cid: number; path: string; name: string }[];
  warnings: string[];
};
export type Report = {
  errors: string[];
  warnings: string[];
  [field: string]: unknown;
};
