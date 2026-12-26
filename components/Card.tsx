"use client";

import React, { useEffect, useRef, useState } from "react";
import type { GalleryItem } from "@/lib/types";
import { thumbUrl } from "@/lib/ui";
import { useGallery } from "./GalleryProvider";

export function Card({
  item,
  index,
  onOpen,
}: {
  item: GalleryItem;
  index: number;
  onOpen: () => void;
}) {
  const { favs, setFav, toast } = useGallery();
  const fav = favs.has(item.id);
  const [loaded, setLoaded] = useState(false);
  const [pop, setPop] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // 缓存图片可能在 hydration 之前就已经加载完成，补一次检查
  useEffect(() => {
    if (imgRef.current && imgRef.current.complete) setLoaded(true);
  }, []);

  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    el.style.setProperty("--rx", ((0.5 - y) * 4).toFixed(2) + "deg");
    el.style.setProperty("--ry", ((x - 0.5) * 4).toFixed(2) + "deg");
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  const ratio = item.w && item.h ? `${item.w} / ${item.h}` : "2 / 3";

  return (
    <article
      ref={ref}
      className={"card tilt" + (loaded ? " loaded" : "")}
      tabIndex={0}
      style={{ animationDelay: Math.min(index * 30, 420) + "ms" }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="card-media" style={{ aspectRatio: ratio }}>
        {!loaded && <div className="card-skeleton" />}
        <img
          ref={imgRef}
          src={thumbUrl(item, 520)}
          alt={item.title}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
      </div>
      <div className="card-glare" />
      <div className="card-ring" />
      <div className="card-top">
        <span className="char-badge">{item.char}</span>
        <button
          className={"star-btn" + (fav ? " on" : "") + (pop ? " pop" : "")}
          data-fav={item.id}
          title="收藏"
          aria-label="收藏"
          onClick={(e) => {
            e.stopPropagation();
            const on = setFav(item.id);
            setPop(true);
            setTimeout(() => setPop(false), 480);
            toast(on ? "已收藏 ♥" : "已取消收藏");
          }}
        >
          {fav ? "♥" : "♡"}
        </button>
      </div>
      <div className="card-info">
        <h3 className="card-title">{item.title}</h3>
        <div className="card-tags">{item.tags.map((t) => "#" + t).join(" ")}</div>
        <div className="card-meta">
          <span>{item.w ? `${item.w}×${item.h}` : ""}</span>
          <span className="card-zoom">查看详情 ↗</span>
        </div>
      </div>
    </article>
  );
}
