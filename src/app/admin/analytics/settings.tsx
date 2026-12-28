"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "../posts/send";
export default function Settings({
  enabled,
  retentionDays,
}: {
  enabled: boolean;
  retentionDays: number;
}) {
  const router = useRouter();
  const [message, say] = useState(""),
    [busy, setBusy] = useState(false);
  async function apply(data?: FormData) {
    const keep = Number(data?.get("days"));
    if (
      data &&
      keep < retentionDays &&
      !confirm("缩短保留期限将永久删除过期统计，确定继续？")
    )
      return;
    if (!data && !confirm("立即清理超过已保存保留期限的统计记录？")) return;
    setBusy(true);
    say("");
    try {
      if (data) {
        await send("analytics/settings", "PATCH", {
          enabled: data.has("enabled"),
          retentionDays: keep,
        });
        say("统计设置已保存");
      } else {
        const result = await send("analytics/retention/run", "POST", {});
        say("已清理 " + result.removed + " 条过期记录");
      }
      router.refresh();
    } catch (err) {
      say((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="analytics-settings">
      <details>
        <summary>统计设置与数据保留</summary>
        <p>
          默认保留 90
          天。每日首次记录访问或查看报表时自动清理过期数据。关闭采集后，历史记录仍按期限清理。
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void apply(new FormData(e.currentTarget));
          }}
        >
          <label>
            <input type="checkbox" name="enabled" defaultChecked={enabled} />{" "}
            启用访问统计
          </label>
          <label>
            保留天数{" "}
            <input
              type="number"
              min="1"
              max="365"
              name="days"
              required
              defaultValue={retentionDays}
            />
          </label>
          <button disabled={busy}>保存设置</button>
          <button type="button" disabled={busy} onClick={() => void apply()}>
            清理过期记录
          </button>
        </form>
        <small role="status">{message}</small>
      </details>
    </section>
  );
}
