import { normalizeTarget, wikiMatches } from "@/modules/knowledge/wiki";
type Targets = Map<string, string>;
function wiki(text: string, targets?: Targets) {
  if (!targets || !text.includes("[[")) return text;
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of wikiMatches(text)) {
    const label = match[2]?.trim() || match[1].trim();
    const url = targets.get(normalizeTarget(match[1]));
    parts.push(
      text.slice(start, match.index),
      url ? (
        <a key={match.index} href={url}>
          {label}
        </a>
      ) : (
        label
      ),
    );
    start = match.index + match[0].length;
  }
  return [...parts, text.slice(start)];
}
import type { ContentBlock, Inline } from "@/modules/editor/blocks";
import { splitCallout } from "@/modules/editor/callouts";
import { Anchor } from "@/components/reading/anchor";
import ImageZoom from "./image-zoom";
import Diagram from "./diagram";
import CodeSample, { CodeTabs } from "./code-sample";
import { Table } from "@/components/reading/table";
import { info } from "@/modules/reading/code";
import "@/components/reading/technical.css";
import { highlight } from "@/modules/editor/highlight";
import { diagrams } from "@/modules/editor/diagram";
import { createElement, type ReactNode } from "react";
function renderText(
  item: Extract<Inline[number], { type: "text" }>,
  targets?: Targets,
) {
  let text: ReactNode = item.styles.code ? item.text : wiki(item.text, targets);
  const s = item.styles;
  if (s.code) text = <code>{text}</code>;
  if (s.bold) text = <strong>{text}</strong>;
  if (s.italic) text = <em>{text}</em>;
  if (s.strike) text = <s>{text}</s>;
  if (s.underline) text = <u>{text}</u>;
  return text;
}
function rich(content: Inline, targets?: Targets) {
  return content.map((item, i) =>
    item.type === "link" ? (
      <a key={i} href={item.href} rel="noreferrer">
        {item.content.map((t, n) => (
          <span key={n}>{renderText(t)}</span>
        ))}
      </a>
    ) : (
      <span key={i}>{renderText(item, targets)}</span>
    ),
  );
}
function body(b: ContentBlock, id?: string, targets?: Targets, position = "") {
  const { content: c, props: p } = b;
  const text =
    typeof c === "string"
      ? wiki(c, targets)
      : Array.isArray(c)
        ? rich(c, targets)
        : null;
  switch (b.type) {
    case "paragraph":
      return <p className="paragraph">{text || "\u00a0"}</p>;
    case "heading":
      return createElement(
        "h" + (p?.level ?? 2),
        { id },
        text,
        id && <Anchor id={id} />,
      );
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
              {box.title.length ? rich(box.title, targets) : box.label}
            </Title>
            {box.body.length > 0 && (
              <div className="callout-body">{rich(box.body, targets)}</div>
            )}
          </Box>
        );
      }
      return <blockquote>{text}</blockquote>;
    }
    case "codeBlock": {
      const { language } = info(p?.language);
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
        <CodeSample
          language={p?.language || "text"}
          source={source}
          tokens={tokens}
          anchor={"code-" + position}
        />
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
        <Table>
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
                      <Tag key={j}>{rich(cell, targets)}</Tag>
                    ) : (
                      <Tag
                        key={j}
                        colSpan={cell.props.colspan}
                        rowSpan={cell.props.rowspan}
                        style={{ textAlign: cell.props.textAlignment }}
                      >
                        {rich(cell.content, targets)}
                      </Tag>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Table>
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
  prefix = "",
  ids,
  targets,
}: {
  rows: ContentBlock[];
  prefix?: string;
  targets?: Targets;
  ids?: Map<ContentBlock, string>;
}) {
  const output: ReactNode[] = [];
  const legacy =
    ids && new Map([...ids.keys()].map((b, i) => [b, "section-" + (i + 1)]));
  for (let i = 0; i < rows.length;) {
    const b = rows[i];
    const group = b.type === "codeBlock" && info(b.props?.language).group;
    if (group && !b.children?.length) {
      const start = i,
        names: string[] = [],
        samples: ReactNode[] = [];
      while (
        i < rows.length &&
        rows[i].type === "codeBlock" &&
        !rows[i].children?.length &&
        info(rows[i].props?.language).group === group
      ) {
        const item = rows[i++],
          meta = info(item.props?.language);
        names.push(meta.file || meta.language);
        samples.push(
          <div key={i}>{body(item, undefined, targets, prefix + i)}</div>,
        );
      }
      output.push(
        <CodeTabs key={start} names={names}>
          {samples}
        </CodeTabs>,
      );
      continue;
    }
    if (b.type === "numberedListItem" || b.type === "bulletListItem") {
      const Tag = b.type === "numberedListItem" ? "ol" : "ul";
      const items = [];
      const start = i;
      while (rows[i]?.type === b.type) {
        const item = rows[i++];
        items.push(
          <li key={i}>
            {body(item, undefined, targets)}
            <Blocks
              prefix={prefix + i + "-"}
              targets={targets}
              ids={ids}
              rows={item.children ?? []}
            />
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
          {legacy?.has(b) && (
            <span className="legacy-anchor" id={legacy.get(b)} />
          )}
          {body(b, ids?.get(b), targets, prefix + i)}
          {b.children?.length ? (
            <div className="nested">
              <Blocks
                prefix={prefix + i + "-"}
                targets={targets}
                ids={ids}
                rows={b.children}
              />
            </div>
          ) : null}
        </div>,
      );
    }
  }
  return output;
}
