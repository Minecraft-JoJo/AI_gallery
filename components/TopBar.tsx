"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Heart, HelpCircle, Info, Moon, RefreshCw, Search, Shuffle, Sparkles, StarOff, Sun, WandSparkles } from "lucide-react";
import { useGallery } from "./GalleryProvider";

const HELP_ROWS: Array<[string, string]> = [
  ["Ctrl / ⌘ + K", "打开命令面板（搜索图片 / 指令）"],
  ["/", "聚焦搜索框（日期页 / 首页）"],
  ["Enter", "在搜索框内开始搜索"],
  ["← / →", "上一张 / 下一张"],
  ["F", "收藏 / 取消收藏当前图片"],
  ["C", "复制当前图片的完整提示词"],
  ["空格", "开始 / 停止幻灯片播放"],
  ["R", "随机漫游一张"],
  ["Esc", "关闭弹层"],
  ["点击图片", "放大 / 还原（以点击位置为中心）"],
];

export function TopBar() {
  const { data, favs, theme, toggleTheme, openModal, modal, paletteOpen, setPaletteOpen, refreshNow, toast, particlesOn, toggleParticles, setInfoOpen } = useGallery();
  const [help, setHelp] = useState(false);
  const [organizing, setOrganizing] = useState(false);

  const random = useCallback(() => {
    if (!data.images.length) return;
    const idx = Math.floor(Math.random() * data.images.length);
    openModal(data.images, idx);
  }, [data, openModal]);

  const organize = useCallback(async () => {
    if (organizing) return;
    setOrganizing(true);
    try {
      const res = await fetch("/api/organize", { method: "POST" });
      const j = await res.json();
      if (j.ok) {
        toast(`✦ 自动整理完成：新建 ${j.created} 份 JSON · 更新 ${j.updated} 份 · Hero ${j.hero} · 精选 ${j.featured}`);
        refreshNow();
      } else {
        toast("整理失败：" + (j.error || "未知错误"));
      }
    } catch {
      toast("整理失败：无法连接服务");
    } finally {
      setOrganizing(false);
    }
  }, [organizing, refreshNow, toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select";
      if (e.key === "Escape") {
        setHelp(false);
        return;
      }
      if (typing || help || modal || paletteOpen) return;
      if (e.key === "/") {
        const inp = document.querySelector<HTMLInputElement>("#daySearch, #homeSearch, #searchInput");
        if (inp) {
          e.preventDefault();
          inp.focus();
        }
      } else if (e.key === "r" || e.key === "R") {
        random();
      } else if (e.key === "?") {
        setHelp(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, modal, paletteOpen, random]);

  return (
    <>
      <header className="topbar">
        <Link className="brand" href="/" title="返回首页">
          <span className="brand-mark">✦</span>
          <span className="brand-name">AI 画廊</span>
          <span className="brand-sub">Universal AI Gallery</span>
        </Link>
        <nav className="top-actions">
          <span className="live-note" title="自动监听图库目录，新图片出现时会自动加入">
            <span className="live-dot" />
            实时同步
          </span>
          <button className="palette-trigger" onClick={() => setPaletteOpen(true)} title="打开命令面板 (Ctrl/⌘ + K)">
            <Search size={14} />
            <span className="palette-trigger-text">搜索 / 指令</span>
            <kbd>⌘K</kbd>
          </button>
          <button className="pill-btn info-pill" onClick={() => setInfoOpen(true)} title="这是什么？AI 生成图片的管理系统">
            <Info size={13} /> 说明
          </button>
          <Link className="pill-btn" href="/favs" title="查看收藏夹">
            <Heart size={13} /> 收藏夹 ({favs.size})
          </Link>
          <button className="pill-btn hide-sm" onClick={random} title="随机打开一张 (R)">
            <Shuffle size={13} /> 随机漫游
          </button>
          <button
            className={"icon-btn" + (organizing ? " spinning" : "")}
            onClick={organize}
            title="自动整理图库：补全 sidecar JSON、自动策展首页 Hero / 精选"
            disabled={organizing}
          >
            <WandSparkles size={15} />
          </button>
          <button className="icon-btn" onClick={refreshNow} title="重新扫描图库目录">
            <RefreshCw size={14} />
          </button>
          <button
            className={"icon-btn" + (particlesOn ? " on" : "")}
            onClick={toggleParticles}
            title={particlesOn ? "关闭鼠标与星星的连线" : "开启鼠标与星星的连线"}
            aria-pressed={particlesOn}
          >
            {particlesOn ? <Sparkles size={15} /> : <StarOff size={15} />}
          </button>
          <button className="icon-btn" onClick={toggleTheme} title="切换深浅主题">
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button className="icon-btn" onClick={() => setHelp(true)} title="快捷键与帮助 (?)">
            <HelpCircle size={15} />
          </button>
        </nav>
      </header>

      {help && (
        <div
          className="modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelp(false);
          }}
        >
          <div className="help-sheet">
            <h3>操作指南</h3>
            <p>
              通用图库前端：自动监听根目录，任意文件夹（建议使用日期命名）里的图片都会自动出现。
              每张图对应一份结构化 <code>&lt;stem&gt;.json</code>（标题 / 角色 / 标签 / 提示词 / featured / hero / collections 等），
              也可从 ComfyUI、A1111 / Forge、NovelAI 的 PNG 元数据自动解析。
            </p>
            {HELP_ROWS.map(([k, d]) => (
              <div className="kbd-row" key={k}>
                <span>{d}</span>
                <kbd>{k}</kbd>
              </div>
            ))}
            <div style={{ marginTop: 18, textAlign: "right" }}>
              <button className="pill-btn" onClick={() => setHelp(false)}>
                <Sparkles size={13} /> 知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
