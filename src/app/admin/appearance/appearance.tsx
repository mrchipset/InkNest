"use client";
import { useState } from "react";
import Link from "next/link";
import { manifest, type Settings } from "@/themes/default/manifest";
import Library from "../media/library";
import { send } from "../posts/send";

export default function Appearance({ initial }: { initial: Settings }) {
  const [site, setSite] = useState(initial),
    [savedLogo, setSavedLogo] = useState(initial.logo);
  const [choosing, choose] = useState(false),
    [saving, save] = useState(false),
    [message, say] = useState("");
  function change(patch: Partial<Settings>) {
    setSite({ ...site, ...patch });
    say("");
  }
  const { menu } = site;
  return (
    <div className="appearance">
      <p>当前主题 · {manifest.name}</p>
      <fieldset
        disabled={saving}
        style={{ border: 0, padding: 0, minWidth: 0 }}
      >
        {(["name", "title", "description"] as const).map((key, i) => (
          <label key={key}>
            {["站点名称", "首页标题", "站点简介"][i]}
            <input
              value={site[key]}
              maxLength={[36, 50, 140][i]}
              onChange={(e) => change({ [key]: e.target.value })}
            />
          </label>
        ))}
        <h2>网站备案</h2>
        <p>
          填写完整备案号后，前台页脚会显示对应的查询链接。两项均可留空，清空后保存即可隐藏。
        </p>
        <div className="pair">
          <label>
            ICP备案号
            <input
              maxLength={64}
              value={site.icpFiling}
              placeholder="例如 京ICP备12345678号-1"
              onChange={(e) => change({ icpFiling: e.target.value })}
            />
          </label>
          <label>
            公安备案号
            <input
              maxLength={64}
              value={site.policeFiling}
              placeholder="例如 京公网安备 11000000000000 号"
              onChange={(e) => change({ policeFiling: e.target.value })}
            />
          </label>
        </div>
        <h2>Logo</h2>
        <p>
          保存后将公开所选图片的缩略图副本。删除媒体库原图不会移除站点 Logo。
        </p>
        <nav>
          {site.logo && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="Logo 预览"
                width="64"
                height="64"
                style={{ objectFit: "contain" }}
                src={
                  site.logo === savedLogo
                    ? "/api/v1/site-logo"
                    : site.logo + "?variant=thumb"
                }
              />
              <button onClick={() => change({ logo: "" })}>恢复默认图标</button>
            </>
          )}
          <button onClick={() => choose(!choosing)}>
            {choosing ? "收起媒体库" : "从媒体库选择"}
          </button>
        </nav>
        {choosing && (
          <Library
            choose={(pic) => {
              change({ logo: pic.url });
              choose(false);
            }}
          />
        )}
        <h2>顶部导航</h2>
        <p>
          手动导航最多 8
          项。页面管理中启用的公开页面会自动排在手动链接之后。使用 /
          开头的站内路径或 HTTPS 网址，每个地址只能出现一次。
        </p>
        {menu.map((item, index) => (
          <div
            key={index}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
              marginBottom: 12,
            }}
          >
            {(["label", "href"] as const).map((field, i) => (
              <input
                key={field}
                aria-label={"第" + (index + 1) + "项" + (i ? "地址" : "名称")}
                placeholder={i ? "地址" : "名称"}
                style={{ flex: i ? "2 1 180px" : "1 1 100px", minWidth: 0 }}
                maxLength={i ? 300 : 16}
                value={item[field]}
                onChange={(e) =>
                  change({
                    menu: menu.map((m, j) =>
                      j === index ? { ...m, [field]: e.target.value } : m,
                    ),
                  })
                }
              />
            ))}
            <button
              disabled={!index}
              onClick={() => {
                const next = [...menu];
                next.splice(index, 1);
                next.splice(index - 1, 0, item);
                change({ menu: next });
              }}
            >
              上移
            </button>
            <button
              disabled={menu.length === 1}
              onClick={() =>
                change({ menu: menu.filter((_, j) => j !== index) })
              }
            >
              移除
            </button>
          </div>
        ))}
        <button
          disabled={menu.length >= 8}
          onClick={() => change({ menu: [...menu, { label: "", href: "" }] })}
        >
          添加导航
        </button>
      </fieldset>
      <hr />
      <nav>
        <button
          disabled={saving}
          onClick={async () => {
            const result = manifest.settings.safeParse(site);
            if (!result.success) {
              say("请检查站点名称、首页标题和导航名称、地址是否有效或重复");
              return;
            }
            save(true);
            try {
              const saved = await send("appearance", "PATCH", result.data);
              setSite(saved);
              setSavedLogo(saved.logo);
              say("外观设置已保存");
            } catch (e) {
              say((e as Error).message);
            } finally {
              save(false);
            }
          }}
        >
          保存外观
        </button>
        <Link href="/" target="_blank">
          查看首页 ↗
        </Link>
        <span role="status">{message}</span>
      </nav>
    </div>
  );
}
