"use client";
import { useState } from "react";
import type { FormEvent } from "react";
type Props = {
  setup: boolean;
  username?: string;
  sessions: { id: string; current: boolean; createdAt: number }[];
};
export default function Panel({ setup, username, sessions }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);
  const initial = setup && !created;
  async function send(path: string, data?: FormData) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/" + path, {
        method: path.startsWith("sessions/") ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json", "X-CMS-Request": "1" },
        body: data ? JSON.stringify(Object.fromEntries(data)) : undefined,
      });
      if (!response.ok) {
        setError((await response.json()).error.message);
        return;
      }
      if (path === "setup") setCreated(true);
      else window.location.reload();
    } catch {
      setError("连接失败，请稍后再试");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(initial ? "setup" : "login", new FormData(event.currentTarget));
  }
  return (
    <section aria-busy={busy}>
      <h1>{username ? "登录会话" : initial ? "创建管理员" : "管理员登录"}</h1>
      {username ? (
        <>
          <p>当前账号 · {username}</p>
          {sessions.map((s) => (
            <article key={s.id}>
              <div>
                {s.current ? "当前会话" : "其他会话"}
                <small>
                  {new Date(s.createdAt)
                    .toISOString()
                    .replace("T", " ")
                    .slice(0, 19)}{" "}
                  UTC
                </small>
              </div>
              <button
                disabled={busy}
                onClick={() => send(s.current ? "logout" : "sessions/" + s.id)}
              >
                {s.current ? "退出登录" : "撤销"}
              </button>
            </article>
          ))}
        </>
      ) : (
        <form key={String(initial)} onSubmit={submit} method="post">
          {initial && (
            <>
              <p>
                在服务器运行 <code>pnpm owner:setup</code>，获取 15
                分钟内有效的初始化码。
              </p>
              <label>
                初始化码
                <input name="code" required autoComplete="one-time-code" />
              </label>
            </>
          )}
          {created && <p role="status">管理员已创建，请登录。</p>}
          <label>
            用户名
            <input
              name="username"
              required
              minLength={3}
              maxLength={40}
              autoComplete="username"
              pattern="[A-Za-z0-9_.\-]+"
            />
          </label>
          {initial && (
            <small>3–40 位，可用英文字母、数字、点、下划线和短横线</small>
          )}
          <label>
            密码
            <input
              type="password"
              name="password"
              required
              minLength={12}
              maxLength={128}
              autoComplete={initial ? "new-password" : "current-password"}
            />
          </label>
          {initial && <small>请设置 12–128 位密码</small>}
          <button disabled={busy}>
            {busy ? "处理中…" : initial ? "创建管理员" : "登录"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
