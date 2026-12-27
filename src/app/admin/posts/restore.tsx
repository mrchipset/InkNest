"use client";
import { send } from "./send";
export default function Restore({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  return (
    <button
      onClick={async () => {
        try {
          await send("posts/" + id + "/restore", "POST", { version });
          location.reload();
        } catch (error) {
          alert((error as Error).message);
        }
      }}
    >
      恢复到草稿
    </button>
  );
}
