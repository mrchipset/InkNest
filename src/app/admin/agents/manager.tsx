"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "../posts/send";
import type { dashboard } from "@/modules/agent/identity";

type Data = ReturnType<typeof dashboard>;
type Writer = Data["writers"][number];
function time(ms: number | null) {
  return ms
    ? new Date(ms).toISOString().slice(0, 16).replace("T", " ")
    : "从未使用";
}
function settings(data: FormData) {
  return {
    name: data.get("name"),
    canUpload: data.has("upload"),
    draftLimit: Number(data.get("drafts")),
    uploadMiB: Number(data.get("bytes")),
  };
}
function Fields({ agent }: { agent?: Writer }) {
  return (
    <>
      <label>
        Agent 名称
        <input
          name="name"
          required
          maxLength={60}
          placeholder="Codex Writer"
          defaultValue={agent?.name}
        />
      </label>
      <div className="pair">
        <label>
          每日新草稿上限
          <input
            name="drafts"
            type="number"
            required
            min={0}
            max={1000}
            defaultValue={agent?.draftLimit ?? 20}
          />
        </label>
        <label>
          每日上传上限（MiB）
          <input
            name="bytes"
            type="number"
            required
            min={0}
            max={10240}
            defaultValue={agent?.uploadMiB ?? 100}
          />
        </label>
      </div>
      <label>
        <input
          name="upload"
          type="checkbox"
          defaultChecked={agent?.canUpload ?? true}
        />{" "}
        允许上传图片
      </label>
    </>
  );
}
function Days() {
  return (
    <label>
      令牌有效天数
      <input
        name="days"
        type="number"
        required
        min={1}
        max={365}
        defaultValue={90}
      />
    </label>
  );
}
export default function Manager({
  data,
  queue,
}: {
  data: Data;
  queue: React.ReactNode;
}) {
  const [token, reveal] = useState(""),
    [busy, set] = useState(false),
    [message, say] = useState("");
  const router = useRouter();
  async function run(input: object) {
    set(true);
    say("");
    try {
      const result = await send("agents", "POST", input);
      reveal(result.token ?? "");
      say(result.token ? "令牌仅显示一次，请立即妥善保存。" : "已保存");
      router.refresh();
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    } catch (e) {
      say((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <section className="agent-panel">
      <h1>Agent 管理</h1>
      <p>
        Writer
        只能创建和修改自己尚未被接管的私密文章草稿，查询公开文章、分类和标签。不能发布、删除或访问知识库。
      </p>
      <small>
        时间及每日用量均按 UTC 计算。额度和草稿归属在轮换令牌后保留。
      </small>
      <p role="status">{message}</p>
      {token && (
        <div className="agent-secret">
          <label>
            一次性令牌
            <input
              readOnly
              autoComplete="off"
              value={token}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <nav>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(token);
                  say("已复制令牌，请保存后关闭。");
                } catch {
                  say("请手动复制令牌");
                }
              }}
            >
              复制令牌
            </button>
            <button
              onClick={() => {
                reveal("");
                say("");
              }}
            >
              已保存，关闭
            </button>
          </nav>
        </div>
      )}
      <fieldset disabled={busy || !!token}>
        <details>
          <summary>＋ 新建 Agent</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void run({
                action: "create",
                ...settings(form),
                days: Number(form.get("days")),
              });
            }}
          >
            <Fields />
            <Days />
            <button>创建并生成令牌</button>
          </form>
        </details>
        <h2>写作助手 · {data.writers.length}</h2>
        {data.writers.map((w) => (
          <details key={w.id}>
            <summary>
              {w.name} ·{" "}
              {w.revoked
                ? "令牌已撤销"
                : !w.enabled
                  ? "已停用"
                  : w.expiresAt <= data.now
                    ? "已过期"
                    : "启用中"}
            </summary>
            <p>
              到期 {time(w.expiresAt)} · 最近使用 {time(w.lastUsedAt)}
            </p>
            <p>
              今日新建 {w.draftsUsed} / {w.draftLimit} 篇 · 上传{" "}
              {(w.bytesUsed / 1048576).toFixed(2)} / {w.uploadMiB} MiB
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run({
                  action: "configure",
                  id: w.id,
                  ...settings(new FormData(e.currentTarget)),
                });
              }}
            >
              <Fields agent={w} />
              <button>保存权限与额度</button>
            </form>
            <nav>
              <button
                onClick={() =>
                  void run({ action: "enable", id: w.id, enabled: !w.enabled })
                }
              >
                {w.enabled ? "停用" : "启用"}
              </button>
              {!w.revoked && (
                <button
                  className="danger"
                  onClick={() => {
                    if (confirm("立即撤销此令牌？已有草稿将保留。"))
                      void run({ action: "revoke", id: w.id });
                  }}
                >
                  撤销令牌
                </button>
              )}
            </nav>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (confirm("生成新令牌后旧令牌立即失效，是否继续？"))
                  void run({
                    action: "rotate",
                    id: w.id,
                    days: Number(new FormData(e.currentTarget).get("days")),
                  });
              }}
            >
              <Days />
              <button>重新生成令牌</button>
            </form>
          </details>
        ))}
      </fieldset>
      {queue}
      <h2>操作日志</h2>
      <small>最近 100 条 · 仅记录操作、资源编号与结果</small>
      {data.events.map((e) => (
        <article key={e.id}>
          <div>
            <strong>{e.name}</strong> · {e.action} · HTTP {e.status}
            <small>
              {time(e.createdAt)} {e.resource}
            </small>
          </div>
        </article>
      ))}
    </section>
  );
}
