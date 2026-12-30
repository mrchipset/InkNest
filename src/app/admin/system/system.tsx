"use client";
import { useState } from "react";
import Link from "next/link";
import { send } from "../posts/send";
import type { EventRecord } from "@/core/events";
import type { settings } from "@/core/settings";
import type { diagnostics } from "@/modules/operations/diagnostics";
type Options = ReturnType<typeof settings>;
type Report = Awaited<ReturnType<typeof diagnostics>>;
const MiB = 1024 * 1024;
function size(bytes: number | null) {
  if (bytes === null) return "无法读取";
  if (bytes >= 1024 * MiB) return (bytes / 1024 / MiB).toFixed(2) + " GiB";
  return (bytes / MiB).toFixed(2) + " MiB";
}
const labels = {
  request: "请求",
  started: "调度器启动",
  published: "定时发布",
  failure: "执行失败",
  settings_saved: "设置保存",
  activation_failed: "恢复切换失败",
  created: "备份创建",
  verified: "备份校验",
  maintenance_on: "开启维护",
  maintenance_off: "关闭维护",
  restored: "完成恢复",
  pruned: "清理备份",
  cleanup_failed: "备份清理失败",
};
async function get<T>(resource: string) {
  const response = await fetch("/api/v1/system/" + resource, {
    cache: "no-store",
  });
  if (!response.ok) throw Error("读取失败，请检查登录状态及服务器权限");
  return (await response.json()).data as T;
}
export default function System({
  maintenance,
  initial,
  maxBytes,
  defaultTimezone,
}: {
  initial: Options;
  maintenance: boolean;
  maxBytes: number;
  defaultTimezone: string;
}) {
  const [options, set] = useState(initial),
    [saved, commit] = useState(initial),
    [message, say] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [report, show] = useState<Report>(),
    [logs, list] = useState<EventRecord[]>(),
    [filter, choose] = useState("all");
  const zone = saved.timezone ?? defaultTimezone;
  const format = (n: number) =>
    new Date(n).toLocaleString("zh-CN", { timeZone: zone, hour12: false });
  async function run(job: () => Promise<void>) {
    wait(true);
    fail("");
    say("");
    try {
      await job();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save() {
    try {
      new Intl.DateTimeFormat("en", {
        timeZone: options.timezone ?? defaultTimezone,
      });
    } catch {
      throw Error("请输入有效的 IANA 时区，如 Asia/Shanghai");
    }
    if (
      options.keep &&
      options.keep !== saved.keep &&
      !confirm(
        "继续后，每次新建后台备份都会自动删除超出保留数量的受管备份，无法撤销。确认启用？",
      )
    )
      return;
    const data = await send("settings", "PATCH", options);
    set(data);
    commit(data);
    show(undefined);
    say("系统设置已保存");
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "inknest-diagnostics-" + report!.time + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const visible = logs?.filter(
    (row) =>
      filter === "all" ||
      (filter === "errors" ? row.status >= 400 : row.module === filter),
  );
  return (
    <fieldset className="ops" disabled={busy}>
      {maintenance ? (
        <p>维护模式下可运行诊断、查看日志。请退出维护模式后再修改设置。</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(save);
          }}
        >
          <h2>站点设置</h2>
          <label>
            站点时区
            <input
              list="timezones"
              placeholder={"跟随部署 · " + defaultTimezone}
              value={options.timezone ?? ""}
              onChange={(e) =>
                set({ ...options, timezone: e.target.value || null })
              }
            />
          </label>
          <datalist id="timezones">
            {[
              "UTC",
              "Asia/Shanghai",
              "Asia/Hong_Kong",
              "Asia/Taipei",
              "Asia/Tokyo",
              "America/New_York",
              "America/Los_Angeles",
              "Europe/London",
              "Europe/Paris",
              "Australia/Sydney",
            ].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <small>
            留空使用部署时区 {defaultTimezone}
            。调整后影响日期显示、统计分日和新排期，已有发布时刻不变。
          </small>
          <label>
            单张图片上限（MiB）
            <input
              type="number"
              min={1}
              max={Math.floor(maxBytes / MiB)}
              placeholder={"跟随部署 · " + size(maxBytes)}
              disabled={maxBytes < MiB}
              value={
                options.uploadBytes === null ? "" : options.uploadBytes / MiB
              }
              onChange={(e) =>
                set({
                  ...options,
                  uploadBytes: e.target.value
                    ? Number(e.target.value) * MiB
                    : null,
                })
              }
            />
          </label>
          <small>
            留空使用部署上限 {size(maxBytes)}，后台设置不能突破此限制。
          </small>
          <label>
            后台整站备份保留份数
            <input
              type="number"
              min={2}
              max={100}
              placeholder="不自动清理"
              value={options.keep || ""}
              onChange={(e) =>
                set({ ...options, keep: Number(e.target.value) })
              }
            />
          </label>
          <small>
            留空关闭。填写 2–100 后，每次成功创建后台备份才清理旧副本。仅清理
            M8.2 起登记的手动备份，保留恢复前备份、上次恢复来源及外部备份。
            <Link href="/admin/maintenance">管理备份 ↗</Link>
          </small>
          <button>保存系统设置</button>
        </form>
      )}
      <p role="status">{busy ? "处理中…" : message}</p>
      {error && <p role="alert">{error}</p>}
      <div className="ops-line">
        <h2>运行诊断</h2>
        <button
          onClick={() =>
            run(async () => show(await get<Report>("diagnostics")))
          }
        >
          运行检查
        </button>
      </div>
      <small>检查数据库和磁盘，汇总备份空间。大型站点建议在低峰期运行。</small>
      {report && (
        <>
          <p>
            {format(report.time)} · InkNest {report.appVersion} · Node{" "}
            {report.node} · 进程已运行 {Math.floor(report.uptime / 60)} 分钟
          </p>
          <dl>
            {[
              ["数据库完整性", report.database.ok ? "正常" : "检查失败"],
              [
                "主库 / WAL",
                size(report.database.bytes) + " / " + size(report.database.wal),
              ],
              [
                "磁盘可用 / 总量",
                report.disk
                  ? size(report.disk.free) + " / " + size(report.disk.total)
                  : "无法读取",
              ],
              ["当前媒体", size(report.uploads)],
              [
                "备份目录",
                size(report.backups) +
                  " · " +
                  (report.managed ?? "未知") +
                  " 份受管备份",
              ],
              ["恢复实例（含当前实例）", size(report.instances)],
              [
                "定时发布",
                report.scheduler.scheduled +
                  " 项待发布 · 每 " +
                  report.scheduler.interval / 1000 +
                  " 秒检查",
              ],
              [
                "下一次计划",
                report.scheduler.next ? format(report.scheduler.next) : "暂无",
              ],
              ["最近 200 条日志中的服务错误", report.errors],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {report.disk?.low && (
            <p role="alert">可用磁盘不足 5% 或 512 MiB，请尽快检查。</p>
          )}
          <button onClick={download}>下载诊断报告</button>
          <small>
            JSON 报告仅包含运行指标，不含日志正文、用户资料或目录路径。
          </small>
        </>
      )}
      <div className="ops-line">
        <h2>运行日志</h2>
        <button
          onClick={() =>
            run(async () => list(await get<EventRecord[]>("logs")))
          }
        >
          读取日志
        </button>
      </div>
      {logs && (
        <>
          <label>
            筛选最近 200 条 · {zone}{" "}
            <select value={filter} onChange={(e) => choose(e.target.value)}>
              <option value="all">全部</option>
              <option value="errors">异常</option>
              {[
                "scheduler",
                "recovery",
                "backup",
                "settings",
                "auth",
                "content",
                "agent",
                "analytics",
                "system",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {!visible?.length && <p>暂无匹配日志</p>}
          <ol>
            {visible?.map((e, i) => (
              <li key={i}>
                <small>
                  {format(e.time)} · {e.module}
                </small>
                {labels[e.event]} {e.method}{" "}
                {e.count !== undefined ? e.count + " 项" : ""}{" "}
                <strong data-error={e.status >= 400}>{e.status}</strong>{" "}
                {e.phase} {e.code}
                <small>{e.requestId}</small>
              </li>
            ))}
          </ol>
        </>
      )}
    </fieldset>
  );
}
