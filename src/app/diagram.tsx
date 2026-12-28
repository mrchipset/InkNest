"use client";
import { useEffect, useRef } from "react";
import { renderDiagram } from "@/modules/editor/diagram";
import { Expand } from "@/components/reading/actions";
export default function Diagram(props: { language: string; source: string }) {
  if (props.language !== "mermaid") return <Canvas {...props} />;
  return (
    <Expand title="流程图">
      {(_, button) => (
        <div className="diagram-panel">
          <div className="code-caption">
            <span>Mermaid</span>
            {button}
          </div>
          <Canvas {...props} />
        </div>
      )}
    </Expand>
  );
}
function Canvas({ language, source }: { language: string; source: string }) {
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
