#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { imageFile, rewriteImages } from "./images.mjs";

const {
  INKNEST_URL: base,
  INKNEST_TOKEN: token,
  INKNEST_ASSETS_DIR: assets,
} = process.env;
if (!base || !token) throw Error("Set INKNEST_URL and INKNEST_TOKEN");
const url = URL.parse(base);
if (
  !url ||
  url.username ||
  url.password ||
  url.origin + "/" !== url.href ||
  !(
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  )
)
  throw Error("Use an HTTPS origin or loopback development URL");
const server = new McpServer({ name: "inknest-writer", version: "0.1.0" });
class ToolError extends Error {}
function tool(name, description, schema, run, readOnly = true) {
  server.registerTool(
    name,
    {
      description,
      inputSchema: z.strictObject(schema),
      annotations: { readOnlyHint: readOnly, destructiveHint: false },
    },
    async (args, { signal }) => {
      async function request(path, method = "GET", data) {
        const multipart = data instanceof FormData;
        const r = await fetch(url.origin + "/api/v1/agent/" + path, {
          method,
          redirect: "error",
          headers: {
            Authorization: "Bearer " + token,
            ...(data && !multipart
              ? { "Content-Type": "application/json" }
              : {}),
          },
          body: multipart ? data : JSON.stringify(data),
          signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        });
        const json = await r.json();
        if (!r.ok)
          throw new ToolError(
            (json.error?.code || r.status) +
              " " +
              (json.error?.message || "Request failed"),
          );
        return json.data;
      }
      async function upload(path) {
        const form = new FormData();
        try {
          form.append("file", await imageFile(assets, path));
        } catch {
          throw new ToolError(
            "Use a readable PNG, JPEG, WebP or GIF relative to INKNEST_ASSETS_DIR. Remote URLs and paths outside this directory are blocked.",
          );
        }
        return request("images", "POST", form);
      }
      try {
        const result = await run(args, request, upload);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      } catch (e) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                e instanceof ToolError
                  ? e.message
                  : "InkNest request failed. Check the origin, connection and image paths.",
            },
          ],
        };
      }
    },
  );
}
const id = z.uuid(),
  page = z.int().positive().max(100000).optional();
const names = z.array(z.string().min(1).max(60)).max(50).optional();
const fields = {
  title: z.string().trim().min(1).max(200),
  markdown: z.string().min(1).max(100000),
  slug: z.string().max(120).optional(),
  excerpt: z.string().max(500).optional(),
  categories: names,
  tags: names,
};
async function save({ id, ...data }, request, upload) {
  if (data.markdown) data.markdown = await rewriteImages(data.markdown, upload);
  return request(id ? "drafts/" + id : "drafts", id ? "PATCH" : "POST", data);
}
tool(
  "create_draft",
  "Save a private post draft for human review. Markdown images use paths relative to the configured asset folder. Only use existing public terms.",
  fields,
  save,
  false,
);
tool(
  "update_draft",
  "Edit an owned draft with its latest version. Markdown, when provided, replaces the whole body.",
  {
    ...fields,
    title: fields.title.optional(),
    markdown: fields.markdown.optional(),
    id,
    version: z.int().positive(),
  },
  save,
  false,
);
tool(
  "list_drafts",
  "List this writer's editable drafts, 20 per page.",
  { page },
  ({ page = 1 }, request) => request("drafts?page=" + page),
);
tool(
  "get_draft",
  "Read this writer's draft Markdown and version.",
  { id },
  ({ id }, request) => request("drafts/" + id),
);
tool(
  "upload_image",
  "Upload an image relative to the configured asset directory.",
  { path: z.string().min(1).max(1024) },
  ({ path }, request, upload) => upload(path),
  false,
);
tool(
  "search_posts",
  "Find published public posts for cross-references.",
  { q: z.string().max(100).optional(), page },
  ({ q = "", page = 1 }, request) =>
    request("posts?" + new URLSearchParams({ q, page: String(page) })),
);
for (const kind of ["categories", "tags"])
  tool("list_" + kind, "List public " + kind + ".", {}, (_, request) =>
    request(kind),
  );
await server.connect(new StdioServerTransport());
