"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "../posts/send";
import type { overview } from "@/modules/backup/control";
type Data = Awaited<ReturnType<typeof overview>>;
function date(value: string | number) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}
export default function Console({ initial }: { initial: Data }) {
  const router = useRouter();
  const [data, setData] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [selected, select] = useState(""),
    [verified, mark] = useState("");
  const { maintenance, list, lastRestore } = data;
  async function run(
    action: "maintenance" | "verify" | "create" | "restore",
    fields: Record<string, unknown> = {},
  ) {
    if (busy) return;
    setBusy(true);
    fail("");
    say("处理中，请稍候…");
    try {
      const result = await send("backup", "POST", { action, ...fields });
      if (action === "restore") {
        window.location.reload();
        return;
      }
      if (action === "verify") mark(result.id);
      say(
        action === "verify"
          ? "文件、数据库和媒体校验通过"
          : action === "create"
            ? result.warning
              ? "备份创建成功，保留策略执行异常，请检查系统日志"
              : result.removed
                ? "备份已创建并校验，已清理 " + result.removed + " 份旧备份"
                : "备份已创建并校验"
            : "维护状态已更新",
      );
      const response = await fetch("/api/v1/backup", { cache: "no-store" });
      if (!response.ok) throw Error("请刷新页面确认当前状态");
      setData((await response.json()).data);
      router.refresh();
    } catch (e) {
      fail((e as Error).message);
      say("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="maintenance" disabled={busy}>
      <div className="maint-head">
        <div>
          <strong>{maintenance ? "维护模式已开启" : "站点正常开放"}</strong>
          <small>
            {maintenance
              ? "访客暂时无法访问，内容写入已暂停。"
              : "恢复前请开启维护模式，并等待写入完成。"}
          </small>
        </div>
        <button
          onClick={() => {
            if (
              maintenance ||
              confirm("开启后访客将暂时无法访问站点，确定继续？")
            ) {
              select("");
              void run("maintenance", { enabled: !maintenance });
            }
          }}
        >
          {maintenance ? "退出维护模式" : "进入维护模式"}
        </button>
      </div>
      {lastRestore && (
        <p suppressHydrationWarning>
          上次恢复于 {date(lastRestore.time)}，来源 {lastRestore.source}
          。恢复前备份为 {lastRestore.safety}。
        </p>
      )}
      <div className="maint-head">
        <h2>整站备份 · {list.length}</h2>
        <button onClick={() => run("create")}>创建备份</button>
      </div>
      <small>
        保存在服务器
        DATA_DIR/backups，包含私密内容。请另行加密保存异机副本。仅列出整站目录，SQLite
        单文件快照不在此列。
      </small>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
      {selected && (
        <form
          method="post"
          key={selected}
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const password = new FormData(form).get("password");
            form.reset();
            void run("restore", { id: selected, password });
          }}
        >
          <h3>确认恢复 · {selected}</h3>
          <p>
            系统会先备份当前站点，再切换至选中的副本。保留当前管理员账号和密码，清除会话并撤销恢复库内所有
            Agent 令牌。成功后自动开放站点，请重新登录。
          </p>
          <label>
            当前管理员密码
            <input
              required
              type="password"
              name="password"
              autoComplete="current-password"
              maxLength={128}
            />
          </label>
          <button type="submit">确认恢复并重新登录</button>{" "}
          <button type="button" onClick={() => select("")}>
            取消
          </button>
        </form>
      )}
      {list.map((b) => (
        <article key={b.id}>
          <div>
            <strong>
              {b.id.startsWith("before-") ? "恢复前备份" : "整站备份"} ·{" "}
              <time suppressHydrationWarning>
                {b.createdAt ? date(b.createdAt) : "清单不可读"}
              </time>
            </strong>
            <small>{b.id}</small>
            {b.createdAt && (
              <small>
                {b.files} 个文件 · {(b.bytes / 1048576).toFixed(2)} MiB · v
                {b.appVersion} {verified === b.id ? "· 本次校验通过" : ""}
              </small>
            )}
          </div>
          <div>
            <button
              disabled={!b.createdAt}
              onClick={() => {
                mark("");
                void run("verify", { id: b.id });
              }}
            >
              校验
            </button>{" "}
            <button
              disabled={!maintenance || !b.createdAt}
              onClick={() => {
                select(b.id);
                fail("");
                say("");
                window.scrollTo(0, 0);
              }}
            >
              恢复
            </button>
          </div>
        </article>
      ))}
    </fieldset>
  );
}
