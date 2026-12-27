import type { ContentBlock, Inline } from "@/modules/editor/blocks";
import { splitCallout } from "@/modules/editor/callouts";
import ImageZoom from "./image-zoom";
import Diagram from "./diagram";
import CodeSample from "./code-sample";
import { highlight } from "@/modules/editor/highlight";
import { diagrams } from "@/modules/editor/diagram";
import { createElement, type ReactNode } from "react";
function renderText(item: Extract<Inline[number], { type: "text" }>) {
  let text: ReactNode = item.text;
  const s = item.styles;
  if (s.code) text = <code>{text}</code>;
  if (s.bold) text = <strong>{text}</strong>;
  if (s.italic) text = <em>{text}</em>;
  if (s.strike) text = <s>{text}</s>;
  if (s.underline) text = <u>{text}</u>;
  return text;
}
function rich(content: Inline) {
  return content.map((item, i) =>
    item.type === "link" ? (
      <a key={i} href={item.href} rel="noreferrer">
        {item.content.map((t, n) => (
          <span key={n}>{renderText(t)}</span>
        ))}
      </a>
    ) : (
      <span key={i}>{renderText(item)}</span>
    ),
  );
}
function body(b: ContentBlock, id?: string) {
  const { content: c, props: p } = b;
  const text = typeof c === "string" ? c : Array.isArray(c) ? rich(c) : null;
  switch (b.type) {
    case "paragraph":
      return <p className="paragraph">{text || "\u00a0"}</p>;
    case "heading":
      return createElement("h" + (p?.level ?? 2), { id }, text);
    case "quote": {
      const box =
        (typeof c === "string" || Array.isArray(c)) && splitCallout(c);
      if (box) {
        const Box = box.fold ? "details" : "aside";
        const Title = box.fold ? "summary" : "div";
        return (
          <Box
            className="callout"
            data-tone={box.tone}
            open={box.fold === "+" ? true : undefined}
          >
            <Title className="callout-title">
              <span aria-hidden="true" className="callout-icon">
                {box.icon}
              </span>
              {box.title.length ? rich(box.title) : box.label}
            </Title>
            {box.body.length > 0 && (
              <div className="callout-body">{rich(box.body)}</div>
            )}
          </Box>
        );
      }
      return <blockquote>{text}</blockquote>;
    }
    case "codeBlock": {
      const language = p?.language || "text";
      const source =
        typeof c === "string"
          ? c
          : Array.isArray(c)
            ? c
                .map((t) =>
                  t.type === "text"
                    ? t.text
                    : t.content.map((i) => i.text).join(""),
                )
                .join("")
            : "";
      if (diagrams.some((d) => d.language === language))
        return <Diagram language={language} source={source} />;
      const tokens = highlight(source, language);
      return (
        <CodeSample language={language}>
          {tokens.length
            ? tokens.map(({ from, to, className }) =>
                className ? (
                  <span key={from} className={className}>
                    {source.slice(from, to)}
                  </span>
                ) : (
                  source.slice(from, to)
                ),
              )
            : source}
        </CodeSample>
      );
    }
    case "divider":
      return <hr />;
    case "image":
      return (
        <figure>
          <ImageZoom url={p?.url ?? ""} caption={p?.caption ?? ""}>
            {/* Authenticated files must bypass the public Next image cache. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              loading="lazy"
              src={p?.url}
              alt={p?.caption || ""}
              width={p?.previewWidth}
            />
          </ImageZoom>
          {p?.caption && <figcaption>{p.caption}</figcaption>}
        </figure>
      );
    case "table":
      if (!c || typeof c === "string" || Array.isArray(c)) return null;
      return (
        <div className="table-scroll">
          <table>
            <tbody>
              {c.rows.map((r, i) => (
                <tr key={i}>
                  {r.cells.map((cell, j) => {
                    const Tag =
                      i < (c.headerRows ?? 0) || j < (c.headerCols ?? 0)
                        ? "th"
                        : "td";
                    return Array.isArray(cell) ? (
                      <Tag key={j}>{rich(cell)}</Tag>
                    ) : (
                      <Tag
                        key={j}
                        colSpan={cell.props.colspan}
                        rowSpan={cell.props.rowspan}
                        style={{ textAlign: cell.props.textAlignment }}
                      >
                        {rich(cell.content)}
                      </Tag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "checkListItem":
      return (
        <>
          {p?.checked ? "☑ " : "☐ "}
          {text}
        </>
      );
    case "toggleListItem":
    case "numberedListItem":
    case "bulletListItem":
      return text;
    default:
      return <p>暂不支持此块</p>;
  }
}
export function Blocks({
  rows,
  ids,
}: {
  rows: ContentBlock[];
  ids?: Map<ContentBlock, string>;
}) {
  const output: ReactNode[] = [];
  for (let i = 0; i < rows.length;) {
    const b = rows[i];
    if (b.type === "numberedListItem" || b.type === "bulletListItem") {
      const Tag = b.type === "numberedListItem" ? "ol" : "ul";
      const items = [];
      const start = i;
      while (rows[i]?.type === b.type) {
        const item = rows[i++];
        items.push(
          <li key={i}>
            {body(item)}
            <Blocks ids={ids} rows={item.children ?? []} />
          </li>,
        );
      }
      output.push(
        <Tag key={start} start={b.props?.start}>
          {items}
        </Tag>,
      );
    } else {
      output.push(
        <div key={i++} style={{ textAlign: b.props?.textAlignment }}>
          {body(b, ids?.get(b))}
          {b.children?.length ? (
            <div className="nested">
              <Blocks ids={ids} rows={b.children} />
            </div>
          ) : null}
        </div>,
      );
    }
  }
  return output;
}
