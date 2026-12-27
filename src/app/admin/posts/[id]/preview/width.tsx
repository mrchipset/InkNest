"use client";
import { useState } from "react";
export default function Width({ children }: { children: React.ReactNode }) {
  const [width, setWidth] = useState(0);
  return (
    <>
      <nav aria-label="预览宽度">
        {["自适应", "手机", "平板"].map((name, i) => (
          <button
            key={name}
            aria-pressed={width === i}
            onClick={() => setWidth(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      <div
        style={{ maxWidth: ["710px", "375px", "768px"][width], margin: "auto" }}
      >
        {children}
      </div>
    </>
  );
}
