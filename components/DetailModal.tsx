"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, FileDown, FolderOpen,
  Heart, Pause, Play, X,
} from "lucide-react";
import { useGallery } from "./GalleryProvider";
import { SEC_LABEL, copyText, imgUrl, pad2, thumbUrl, txtUrl } from "@/lib/ui";

const SLIDE_MS = 6000;

export function DetailModal() {
  const { data, modal, closeModal, stepModal, setSlideshow, favs, setFav, toast } = useGallery();
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const infoRef = useRef<HTMLElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const item = modal ? modal.list[modal.index] : null;

  // 换图时重置缩放 / 滚动位置 / 复制状态，并把缩略图滚到中间
  useEffect(() => {
    setZoom(null);
    setCopied(false);
    if (infoRef.current) infoRef.current.scrollTop = 0;
    const el = stripRef.current?.querySelector<HTMLElement>(".film-item.active");
    if (el && typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      } catch {
        /* older browsers */
      }
    }
  }, [item?.id]);

  // 键盘快捷键
  useEffect(() => {
    if (!modal || !item) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepModal(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepModal(1);
      } else if (e.key === "Escape") {
        closeModal();
      } else if (e.key === "f" || e.key === "F") {
        const on = setFav(item.id);
        toast(on ? "已收藏 ♥" : "已取消收藏");
      } else if (e.key === "c" || e.key === "C") {
        copyText(item.prompt).then((ok) => toast(ok ? "提示词已复制" : "复制失败"));
      } else if (e.key === " ") {
        e.preventDefault();
        setSlideshow(!modal.slideshow);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, item, stepModal, closeModal, setFav, toast, setSlideshow]);

  // 幻灯片计时
  useEffect(() => {
    if (!modal || !modal.slideshow) return;
    const t = setTimeout(() => stepModal(1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [modal, stepModal]);

  const qualChips = useMemo(() => {
    if (!item) return [] as string[];
    return item.quality
      .join(",")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [item]);

  if (!modal || !item) return null;

  const fav = favs.has(item.id);
  const meta = item.meta || {};
  const kv: Array<[string, string, boolean?]> = [];
  if (meta.tool) kv.push(["生成工具", meta.tool]);
  if (meta.model) kv.push(["模型", meta.model]);
  if (meta.text_encoder) kv.push(["文本编码器", meta.text_encoder]);
  if (meta.vae) kv.push(["VAE", meta.vae]);
  if (meta.sampler || meta.scheduler) kv.push(["采样器", [meta.sampler, meta.scheduler].filter(Boolean).join(" · ")]);
  if (meta.steps != null || meta.denoise != null) {
    kv.push([
      "步数",
      [meta.steps != null ? meta.steps + " 步" : null, meta.denoise != null ? "降噪 " + meta.denoise : null].filter(Boolean).join(" · "),
    ]);
  }
  if (meta.cfg != null) kv.push(["CFG", String(meta.cfg)]);
  if (meta.seed != null) kv.push(["种子 Seed", String(meta.seed)]);
  const rw = item.w || meta.width;
  const rh = item.h || meta.height;
  if (rw && rh) kv.push(["分辨率", rw + " × " + rh]);
  if (meta.aspect) kv.push(["画幅", String(meta.aspect).replace(/\s*\(.*\)/, "")]);
  kv.push(["大小", item.sizeLabel]);
  kv.push(["文件名", item.file]);
  if (meta.loras && meta.loras.length) kv.push(["LoRA × " + meta.loras.length, meta.loras.join(" · "), true]);
  if (meta.extra && meta.extra.length) for (const e of meta.extra) kv.push([e.label, e.value]);

  const rootWin = data.root.replace(/\//g, "\\");
  const hasMeta = kv.length > 2; // 除了大小 / 文件名之外的生成参数

  const onImgClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (zoom) {
      setZoom(null);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.width ? ((e.clientX - r.left) / r.width) * 100 : 50;
    const y = r.height ? ((e.clientY - r.top) / r.height) * 100 : 50;
    setZoom({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  const toggleSlideshow = () => {
    setSlideshow(!modal.slideshow);
    toast(modal.slideshow ? "已停止幻灯片" : "幻灯片播放中 · 6 秒/张 · 空格暂停");
  };

  const copyPrompt = () => {
    copyText(item.prompt).then((ok) => {
      toast(ok ? "提示词已复制到剪贴板" : "复制失败");
      if (ok) {
        setCopied(true);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(false), 1600);
      }
    });
  };

  const goTo = (i: number) => stepModal(i - modal.index);

  return (
    <div
      className="modal lightbox-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={item.title}>
        <div className={"stage" + (zoom ? " zoomed" : "")} id="stage">
          <button className="nav-btn prev" title="上一张 (←)" onClick={() => stepModal(-1)}>
            <ChevronLeft size={22} />
          </button>

          <div className="stage-media">
            <img
              key={item.id}
              className="stage-img"
              id="stageImg"
              src={imgUrl(item)}
              alt={item.title}
              draggable={false}
              onClick={onImgClick}
              style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
            />
          </div>

          <button className="nav-btn next" title="下一张 (→)" onClick={() => stepModal(1)}>
            <ChevronRight size={22} />
          </button>

          <div className="stage-topline">
            <span className="stage-counter">
              {pad2(modal.index + 1)} / {pad2(modal.list.length)}
            </span>
            <span className="stage-hint">{zoom ? "点击图片还原" : "点击图片放大 2×"}</span>
          </div>

          {modal.list.length > 1 && (
            <div className="filmstrip" ref={stripRef}>
              {modal.list.map((x, i) => (
                <button
                  key={x.id}
                  className={"film-item" + (i === modal.index ? " active" : "")}
                  onClick={() => goTo(i)}
                  title={x.title}
                  aria-label={x.title}
                >
                  <img src={thumbUrl(x, 160)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          <div className={"ss-bar" + (modal.slideshow ? " run" : "")} key={item.id + ":" + (modal.slideshow ? "1" : "0")}>
            <i />
          </div>
        </div>

        <aside className="info" id="infoPane" ref={infoRef}>
          <div className="info-head">
            <div>
              <div className="info-kicker">
                {item.date} · {item.char}
              </div>
              <h2 className="info-title">{item.title}</h2>
            </div>
            <button className="close-btn" title="关闭 (Esc)" onClick={closeModal}>
              <X size={16} />
            </button>
          </div>

          <div className="info-tags">
            {item.tags.map((t) => (
              <span className="tag accent" key={t}>
                #{t}
              </span>
            ))}
            {rw && rh ? (
              <span className="tag">
                {rw}×{rh}
              </span>
            ) : null}
            <span className="tag">{item.sizeLabel}</span>
            {fav && <span className="tag tag-fav">♥ 已收藏</span>}
          </div>

          <div className="actions">
            <button
              className={"act-btn" + (fav ? " on" : "")}
              onClick={() => {
                const on = setFav(item.id);
                toast(on ? "已收藏 ♥" : "已取消收藏");
              }}
            >
              <Heart size={14} fill={fav ? "currentColor" : "none"} /> {fav ? "已收藏" : "收藏"}
            </button>
            <button className={"act-btn primary" + (copied ? " copied" : "")} title="复制完整提示词 (C)" onClick={copyPrompt}>
              {copied ? <Check size={15} /> : <Copy size={14} />} {copied ? "已复制" : "复制提示词"}
            </button>
            {item.promptFile ? (
              <a className="act-btn" href={txtUrl(item)} download={item.promptFile}>
                <FileDown size={14} /> 下载提示词
              </a>
            ) : (
              <span className="act-btn disabled" title="这张图没有同名 .txt 提示词文件">
                <FileDown size={14} /> 无提示词文件
              </span>
            )}
            <a className="act-btn" href={imgUrl(item)} download={item.file}>
              <Download size={14} /> 下载图片
            </a>
            <button
              className="act-btn"
              title="复制图片完整路径"
              onClick={() => {
                copyText(rootWin + "\\" + item.date + "\\" + item.file).then((ok) => toast(ok ? "图片路径已复制" : "复制失败"));
              }}
            >
              <FolderOpen size={14} /> 复制路径
            </button>
            <a className="act-btn" href={imgUrl(item)} target="_blank" rel="noreferrer" title="在新标签页查看原图">
              <ExternalLink size={14} /> 查看原图
            </a>
            <button
              className={"act-btn span2" + (modal.slideshow ? " on" : "")}
              title="幻灯片播放 (空格)"
              onClick={toggleSlideshow}
            >
              {modal.slideshow ? <Pause size={14} /> : <Play size={14} />}
              {modal.slideshow ? "停止幻灯片" : "开始幻灯片播放（6 秒 / 张）"}
            </button>
          </div>

          <section className="panel">
            <h4>提示词 Prompt</h4>
            {qualChips.length > 0 && (
              <div className="qual">
                {qualChips.map((c, i) => (
                  <span className="qchip" key={i}>
                    {c}
                  </span>
                ))}
              </div>
            )}
            {item.sections.length > 0 ? (
              item.sections.map((s) => (
                <div className="sec" key={s.key}>
                  <div className="sec-label">
                    {SEC_LABEL[s.key] || s.key}
                    <span>{s.key}</span>
                  </div>
                  <p>{s.text}</p>
                </div>
              ))
            ) : item.prompt ? (
              <div className="sec">
                <p style={{ whiteSpace: "pre-wrap" }}>{item.prompt}</p>
              </div>
            ) : (
              <p style={{ color: "var(--muted)", fontSize: 13, margin: "8px 0 0" }}>
                没有提示词：可以在图片旁边放一个同名 .txt，或写入 PNG 元数据。
              </p>
            )}
            {meta.negative && (
              <div className="sec sec-neg">
                <div className="sec-label">
                  反向提示词<span>negative prompt</span>
                </div>
                <p>{meta.negative}</p>
              </div>
            )}
          </section>

          <section className="panel">
            <h4>{hasMeta ? "生成信息" : "文件信息"}</h4>
            <div className="kv">
              {kv.map(([k, v, wide], i) => (
                <div className={wide ? "wide" : ""} key={k + i}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>
          </section>

          {item.prompt && (
            <details className="raw panel">
              <summary>原始提示词全文</summary>
              <pre>{item.prompt}</pre>
            </details>
          )}
        </aside>
      </div>
    </div>
  );
}
