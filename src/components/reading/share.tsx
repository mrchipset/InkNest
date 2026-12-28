"use client";
import { Copy } from "./actions";
import "./print.css";
export function Share({
  canonical,
  markdown,
}: {
  canonical: string;
  markdown?: string;
}) {
  return (
    <div id="article-tools" className="reading-tools reader-share">
      <Copy label="复制文章链接" text={() => canonical} />
      {markdown && (
        <>
          <Copy
            label="复制 Markdown 正文"
            text={async () => {
              const response = await fetch(markdown, {
                redirect: "error",
                cache: "no-store",
              });
              if (
                !response.ok ||
                !response.headers
                  .get("content-type")
                  ?.startsWith("text/markdown")
              )
                throw Error("Markdown unavailable");
              return response.text();
            }}
          />
          <a href={markdown} target="_blank" rel="noreferrer">
            查看 Markdown
          </a>
          <a download href={markdown}>
            下载 Markdown
          </a>
        </>
      )}
      <button type="button" onClick={() => window.print()}>
        打印 / PDF
      </button>
    </div>
  );
}
