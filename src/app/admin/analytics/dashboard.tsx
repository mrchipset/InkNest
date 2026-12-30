import Link from "next/link";
import { report, range } from "@/modules/analytics/report";
import Graph from "./graph";
import Settings from "./settings";
import "./style.css";
type Data = ReturnType<typeof report>;
function Ranking({
  title,
  items,
}: {
  title: string;
  items: { name: string | null; hits: number; path?: string }[];
}) {
  return (
    <section>
      <h2>{title}</h2>
      {!items.length && <p>该时段暂无记录</p>}
      <ol>
        {items.map(({ name, hits, path }, i) => (
          <li key={path ?? name ?? i}>
            <span>
              {path ? (
                <Link prefetch={false} href={path}>
                  {name}
                </Link>
              ) : (
                (name ?? "直接或站内访问")
              )}
            </span>
            <strong>{hits.toLocaleString("zh-CN")}</strong>
            <i
              aria-hidden="true"
              style={{ width: (hits / items[0].hits) * 100 + "%" }}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
const titles = (list: Data["topPosts"]) =>
  list.map((item) => ({ ...item, name: item.title }));
export default function Dashboard({ period }: { period?: string }) {
  let data: Data;
  try {
    data = report(range.catch(7).parse(period));
  } catch {
    return (
      <main id="main-content" tabIndex={-1} className="desk">
        <h1>访问统计暂不可用</h1>
        <p>请检查数据库迁移和运行状态。仍可通过侧栏管理内容和会话。</p>
      </main>
    );
  }
  const { days, today, totals, timeZone, enabled, retentionDays } =
    data.overview;
  const average = totals.uv / Math.min(days, retentionDays);
  const cards = [
    ["pv", "浏览量 PV"],
    ["uv", "访客 UV"],
    ["agents", "AI Agent 请求"],
    ["crawlers", "爬虫请求"],
  ] as const;
  return (
    <main id="main-content" tabIndex={-1} className="traffic-board">
      <div className="dash-row">
        <div>
          <h1>访问概览</h1>
          <small>
            <span className={enabled ? "running" : "paused"}>
              {enabled ? "采集中" : "已暂停"}
            </span>{" "}
            · {today.day} · {timeZone}
          </small>
        </div>
        <nav aria-label="统计时段" className="seg">
          {[7, 30, 90, 365].map((n) => (
            <Link
              key={n}
              prefetch={false}
              href={"/admin?days=" + n}
              aria-current={n === days ? "page" : undefined}
            >
              {n} 天
            </Link>
          ))}
        </nav>
      </div>
      <div className="kpis">
        {cards.map(([key, label]) => (
          <section key={key}>
            <small>今日{label}</small>
            <strong>{today[key].toLocaleString("zh-CN")}</strong>
            <small>
              近 {days} 天{key === "uv" ? "日均" : "合计"}　
              {key === "uv"
                ? average > 0 && average < 0.1
                  ? "< 0.1"
                  : average.toLocaleString("zh-CN", {
                      maximumFractionDigits: 1,
                    })
                : totals[key].toLocaleString("zh-CN")}
            </small>
          </section>
        ))}
      </div>
      {days > retentionDays && (
        <p>
          当前保留 {retentionDays}{" "}
          天，较早日期可能缺少数据。汇总仅包含留存记录。
        </p>
      )}
      <Graph rows={data.trends} key={days} />
      <section className="formats">
        <h2>公开文档请求</h2>
        <div>
          <span>
            Markdown <strong>{totals.markdown}</strong>
          </span>
          <span>
            llms.txt <strong>{totals.index}</strong>
          </span>
          <span>
            客户端未识别 <strong>{totals.unknown}</strong>
          </span>
        </div>
        <small>
          按资源统计，包含已识别的 Agent 和爬虫请求。未识别是其中的子集。
        </small>
      </section>
      <div className="rankings">
        <Ranking title="读者热门内容" items={titles(data.topPosts)} />
        <Ranking title="Agent 常读内容" items={titles(data.agentPosts)} />
        <Ranking title="访问来源" items={data.sources} />
        <Ranking title="读者设备" items={data.devices} />
        <Ranking title="已识别的自动访问" items={data.clients} />
        <section>
          <h2>统计口径</h2>
          <p>
            读者打开公开页面并在浏览器中显示后计入 PV。同一访客 10
            秒内重复访问同一路径只计一次。
          </p>
          <p>
            UV
            按日对匿名浏览器标识去重。管理员访问、预取及拒绝跟踪的请求不计入。
          </p>
          <p>
            自动访问根据 User-Agent
            估算，无法验证真实身份。排行包含文章和独立页面。
          </p>
        </section>
      </div>
      <Settings enabled={enabled} retentionDays={retentionDays} />
    </main>
  );
}
