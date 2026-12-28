"use client";
import { useState } from "react";
import { send } from "../posts/send";
export default function Claim({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const [busy, set] = useState(false),
    [error, say] = useState("");
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          set(true);
          try {
            await send("agents/claim/" + id, "POST", { version });
            location.reload();
          } catch (e) {
            say((e as Error).message);
            set(false);
          }
        }}
      >
        {busy ? "正在接管…" : "接管并审核"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
