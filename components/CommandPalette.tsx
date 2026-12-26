"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Fuse from "fuse.js";
import { useGallery } from "./GalleryProvider";
import { thumbUrl } from "@/lib/ui";
import type { GalleryItem } from "@/lib/types";

interface Entry {
  id: string;
  kind: "action" | "date" | "image";
  label: string;
  hint?: string;
  icon?: string;
  thumb?: string;
  run: () => void;
}

export function CommandPalette() {
  const { data, paletteOpen, setPaletteOpen, openModal, toggleTheme } = useGallery();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const fuse = useMemo(
    () =>
      new Fuse(data.images, {
        keys: [
          { name: "title", weight: 3 },
          { name: "char", weight: 2 },
          { name: "tags", weight: 2 },
          { name: "prompt", weight: 1 },
          { name: "file", weight: 1 },
          { name: "date", weight: 1 },
        ],
        threshold: 0.34,
        ignoreLocation: true,
      }),
    [data]
  );

  // Ctrl+K / ⌘K 开关
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);

  useEffect(() => {
    if (paletteOpen) {
      setQ("");
      setActive(0);
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [paletteOpen]);

  const entries = useMemo<Entry[]>(() => {
    if (!paletteOpen) return [];
    const query = q.trim().toLowerCase();
    const match = (s: string) => !query || s.toLowerCase().includes(query);

    const allActions: Entry[] = [
      {
        id: "a-random",
        kind: "action",
        icon: "✦",
        label: "随机漫游一张",
        hint: "R",
        run: () => {
          setPaletteOpen(false);
          if (data.images.length) openModal(data.images, Math.floor(Math.random() * data.images.length));
        },
      },
      { id: "a-favs", kind: "action", icon: "♥", label: "打开收藏夹", run: () => { setPaletteOpen(false); router.push("/favs"); } },
      { id: "a-home", kind: "action", icon: "⌂", label: "回到首页", run: () => { setPaletteOpen(false); router.push("/"); } },
      { id: "a-theme", kind: "action", icon: "◐", label: "切换深浅主题", run: () => { setPaletteOpen(false); toggleTheme(); } },
      { id: "a-gallery", kind: "action", icon: "▦", label: "按日期浏览图集", run: () => { setPaletteOpen(false); router.push("/"); } },
    ];
    const actions: Entry[] = allActions.filter((a) => match(a.label));

    const dates: Entry[] = data.dates
      .filter((d) => match(d.date))
      .map((d) => ({
        id: "d-" + d.date,
        kind: "date",
        icon: "▦",
        label: d.date,
        hint: d.count + " 张",
        run: () => {
          setPaletteOpen(false);
          router.push("/day/" + encodeURIComponent(d.date));
        },
      }));

    let imgs: Entry[] = [];
    if (query) {
      const matched: GalleryItem[] = fuse.search(query).map((r) => r.item);
      imgs = matched.slice(0, 24).map((it, i) => ({
        id: "i-" + it.id,
        kind: "image",
        label: it.title,
        hint: it.char + " · " + it.date,
        thumb: thumbUrl(it, 120),
        run: () => {
          setPaletteOpen(false);
          openModal(matched, i);
        },
      }));
    }
    return [...actions, ...dates, ...imgs].slice(0, 48);
  }, [paletteOpen, q, data, fuse, openModal, router, setPaletteOpen, toggleTheme]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!paletteOpen) return null;

  return (
    <div
      className="modal palette-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) setPaletteOpen(false);
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="命令面板">
        <div className="palette-input-row">
          <svg className="palette-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.6-3.6" />
          </svg>
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="搜索图片、日期，或输入指令…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(entries.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                entries[active]?.run();
              } else if (e.key === "Escape") {
                setPaletteOpen(false);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list" ref={listRef}>
          {entries.length === 0 && <div className="palette-empty">没有匹配结果，换个关键词试试</div>}
          {entries.map((en, i) => (
            <button
              key={en.id}
              type="button"
              data-idx={i}
              className={"palette-item" + (i === active ? " active" : "")}
              onMouseEnter={() => setActive(i)}
              onClick={en.run}
            >
              {en.thumb ? (
                <img className="palette-thumb" src={en.thumb} alt="" loading="lazy" />
              ) : (
                <span className="palette-ico">{en.icon}</span>
              )}
              <span className="palette-label">{en.label}</span>
              {en.hint && <span className="palette-hint">{en.hint}</span>}
            </button>
          ))}
        </div>
        <div className="palette-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> 选择
          </span>
          <span>
            <kbd>Enter</kbd> 打开
          </span>
          <span>
            <kbd>Ctrl</kbd>
            <kbd>K</kbd> 开关
          </span>
        </div>
      </div>
    </div>
  );
}
