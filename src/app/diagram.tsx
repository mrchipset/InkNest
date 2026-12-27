"use client";
import { useEffect, useRef } from "react";
import { renderDiagram } from "@/modules/editor/diagram";
export default function Diagram({
  language,
  source,
}: {
  language: string;
  source: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(
    () => renderDiagram(host.current!, language, source),
    [source, language],
  );
  return (
    <div className="diagram" ref={host}>
      {source}
    </div>
  );
}
