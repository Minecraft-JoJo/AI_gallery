"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Heart, Info, Search, Sparkles, X } from "lucide-react";
import { useGallery } from "./GalleryProvider";
import { DateCard } from "./DateCard";
import { CountUp } from "./CountUp";
import { fmtDateTime, thumbUrl } from "@/lib/ui";
import type { GalleryItem } from "@/lib/types";

const SUGGESTIONS = ["雷电影", "青花瓷", "俯拍", "夜景", "水彩", "波普"];

export function HomeView() {
  const { data, favs, openModal } = useGallery();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const s = data.stats;

  const submit = () => {
    const v = q.trim();
    if (v) router.push("/search?q=" + encodeURIComponent(v));
  };

  const heroItems = useMemo(() => {
    const map = new Map(data.images.map((i) => [i.id, i]));
    return data.heroIds.map((id) => map.get(id)).filter(Boolean) as GalleryItem[];
  }, [data]);

  const featured = useMemo<GalleryItem[]>(() => {
    const map = new Map(data.images.map((i) => [i.id, i]));
    return data.featuredIds.map((id) => map.get(id)).filter(Boolean) as GalleryItem[];
  }, [data]);

  const openById = (it: GalleryItem) => {
    const idx = data.images.findIndex((x) => x.id === it.id);
    if (idx >= 0) openModal(data.images, idx);
  };

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-kicker">
            <span className="hero-kicker-line" />
            Universal AI Gallery · 通用模型图库
          </div>
          <h1 className="hero-title">
            <span className="hero-line">
              把每一次<em>生成</em>
            </span>
            <span className="hero-line">
              收藏成<em>光</em>
            </span>
          </h1>
          <p className="lead">
            放进文件夹就会自动出现的 AI 作品集。支持 ComfyUI / Stable Diffusion WebUI / NovelAI 元数据与结构化 JSON，
            <span className="lead-em">任何模型跑出来的图片都能在这里优雅地查看。</span>
          </p>

          <div className="hero-stats">
            <div className="stat">
              <b>
                <CountUp value={s.images} />
              </b>
              <span>图片</span>
            </div>
            <div className="stat">
              <b>
                <CountUp value={s.dates} />
              </b>
              <span>日期 / 合集</span>
            </div>
            <div className="stat">
              <b>
                <CountUp value={s.chars} />
              </b>
              <span>角色 / 主题</span>
            </div>
            <div className="stat">
              <b>
                <CountUp value={s.prompts} />
              </b>
              <span>提示词</span>
            </div>
          </div>

          <div className="hero-search">
            <div className="search-wrap">
              <Search className="s-ico" strokeWidth={2} />
              <input
                id="homeSearch"
                className="search-input"
                placeholder="搜索提示词、角色、标签、场景… 回车开始搜索"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
              />
              {q && (
                <button className="search-clear" onClick={() => setQ("")} title="清空">
                  ✕
                </button>
              )}
            </div>
            <Link className="pill-btn" href="/favs">
              <Heart size={14} /> 收藏夹 ({favs.size})
            </Link>
            <button className="pill-btn" onClick={() => setInfoOpen(true)} title="这是什么？">
              <Info size={14} /> 这是什么？
            </button>
          </div>
          <div className="hero-suggest">
            <span className="suggest-label">试试</span>
            {SUGGESTIONS.map((sg) => (
              <button key={sg} className="suggest-chip" onClick={() => router.push("/search?q=" + encodeURIComponent(sg))}>
                {sg}
              </button>
            ))}
          </div>
        </div>

        <HeroVisual items={heroItems} onOpen={openById} />
      </section>

      {featured.length > 1 && (
        <section className="marquee-section">
          <div className="section-head compact">
            <h2>
              <Sparkles size={18} style={{ verticalAlign: "-2px", marginRight: 8, color: "var(--accent)" }} />
              精选展映
            </h2>
            <span>由 sidecar JSON 的 featured 标记决定 · 悬停暂停 · 点击放大</span>
          </div>
          <div className="marquee-wrap">
            <div className="marquee">
              {[...featured, ...featured].map((it, i) => (
                <button
                  key={i}
                  className="marquee-item"
                  title={it.title}
                  onClick={() => openModal(featured, i % featured.length)}
                  tabIndex={i >= featured.length ? -1 : 0}
                >
                  <img src={thumbUrl(it, 420)} alt={it.title} loading="lazy" decoding="async" />
                  <span className="marquee-tag">{it.title}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="section-head">
        <h2>日期归档</h2>
        <span>
          {data.dates.length} 个日期 · {s.images} 张作品
        </span>
      </div>

      {data.dates.length ? (
        <div className="date-grid">
          {data.dates.map((d, i) => (
            <DateCard key={d.date} d={d} index={i} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <b>图库还是空的</b>
          把图片放进图库根目录的任意文件夹（推荐使用 2026-12-26 这样的日期名），本页会自动刷新。
        </div>
      )}

      <footer className="foot">
        <div className="foot-glow" />
        <span>AI 自动生成 · 自动整理 · 自动策展</span>
        <span className="foot-dot">·</span>
        <span suppressHydrationWarning>数据更新于 {fmtDateTime(data.generated)}</span>
      </footer>

      {infoOpen && (
        <div
          className="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoOpen(false);
          }}
        >
          <div className="info-sheet" role="dialog" aria-modal="true" aria-label="关于本图库">
            <div className="info-sheet-top">
              <span className="info-sheet-badge">✦ AI GENERATED · AI MANAGED</span>
              <button className="close-btn" onClick={() => setInfoOpen(false)} title="关闭">
                <X size={16} />
              </button>
            </div>
            <h3>这是「AI 生成图片」的管理系统</h3>
            <p className="info-sheet-lead">
              图库里的每一张图都由 AI 调用 ComfyUI API 生成，并由 AI 自动写入结构化信息、自动整理、自动策展。
            </p>
            <div className="info-steps">
              <div className="info-step">
                <b>01</b>
                <strong>AI 出图</strong>
                <span>你告诉 AI 想要什么，它调用 ComfyUI 工作流生成图片。</span>
              </div>
              <div className="info-step">
                <b>02</b>
                <strong>自动写 JSON</strong>
                <span>每张图旁边自动生成 sidecar JSON：提示词、参数、角色、标签。</span>
              </div>
              <div className="info-step">
                <b>03</b>
                <strong>自动整理</strong>
                <span>按日期归档，自动挑选首页 Hero 与「精选展映」。</span>
              </div>
              <div className="info-step">
                <b>04</b>
                <strong>在这里浏览</strong>
                <span>搜索、筛选、排序、收藏、幻灯片、查看完整提示词与生成参数。</span>
              </div>
            </div>
            <div className="info-callout">
              <strong>请不要自己手动生图</strong>
              <p>只有让 AI 来生成，图片才会带上完整信息并被自动整理。如果你已经自己生成了图片，把它发给 AI，让 AI 整理入库。</p>
            </div>
            <div className="info-sheet-foot">
              <button className="pill-btn" onClick={() => setInfoOpen(false)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- 首页右侧：漂浮图卡轮播（由 sidecar.hero 指定） ---------- */
function HeroVisual({ items, onOpen }: { items: GalleryItem[]; onOpen: (it: GalleryItem) => void }) {
  const picks = items.slice(0, 3);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (picks.length < 2) return;
    const t = setInterval(() => setActive((a) => (a + 1) % picks.length), 4200);
    return () => clearInterval(t);
  }, [picks.length]);

  if (!picks.length) {
    return (
      <div className="hero-visual hero-visual-empty" aria-hidden="true">
        <div className="hv-ring" />
      </div>
    );
  }

  return (
    <div className="hero-visual">
      <div className="hv-ring" />
      <div className="hv-ring hv-ring-2" />
      {picks.map((it, i) => (
        <button
          key={it.id}
          className={`hv-card hv-${i}` + (active === i ? " on" : "")}
          onClick={() => onOpen(it)}
          title={it.title}
          aria-label={it.title}
        >
          <img src={thumbUrl(it, 640)} alt={it.title} />
          <span className="hv-caption">{it.title}</span>
        </button>
      ))}
    </div>
  );
}
