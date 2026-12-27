"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Fuse from "fuse.js";
import { Search } from "lucide-react";
import { useGallery } from "./GalleryProvider";
import { Card } from "./Card";
import { Masonry } from "./Masonry";

const SUGGESTIONS = ["雷电影", "青花瓷", "俯拍", "夜景", "水彩", "波普"];

export function SearchView() {
  const { data, openModal } = useGallery();
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") || "";
  const [input, setInput] = useState(q);

  // URL 里的关键词变化时同步输入框
  useEffect(() => {
    setInput(q);
  }, [q]);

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

  const list = useMemo(() => {
    const query = q.trim();
    if (!query) return [];
    return fuse.search(query).map((r) => r.item);
  }, [fuse, q]);

  const topTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of data.images) for (const t of it.tags) map.set(t, (map.get(t) || 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 24);
  }, [data]);

  const submit = () => {
    const v = input.trim();
    router.push(v ? "/search?q=" + encodeURIComponent(v) : "/search");
  };

  return (
    <>
      <div className="day-head">
        <div>
          <Link className="back-link" href="/">
            <span className="back-arrow">←</span> 返回日期归档
          </Link>
          <h1 className="day-title" style={{ fontSize: "clamp(26px, 3.4vw, 42px)" }}>
            {q ? `“${q}” 的搜索结果` : "搜索"}
            <small>{list.length} 张</small>
          </h1>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-wrap">
          <Search className="s-ico" strokeWidth={2} />
          <input
            id="searchInput"
            className="search-input"
            placeholder="换个关键词试试… 回车搜索（支持模糊搜索）"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
          />
          {input && (
            <button className="search-clear" onClick={() => setInput("")} title="清空">
              ✕
            </button>
          )}
        </div>
      </div>

      {!q && topTags.length > 0 && (
        <div className="suggest-block">
          <div className="suggest-label">热门标签</div>
          <div className="hero-suggest">
            {topTags.map(([t, n]) => (
              <button key={t} className="suggest-chip" onClick={() => router.push("/search?q=" + encodeURIComponent(t))}>
                #{t} <i>{n}</i>
              </button>
            ))}
          </div>
        </div>
      )}

      {q && list.length === 0 ? (
        <div className="empty">
          <b>没有找到相关作品</b>
          换个关键词试试：
          <div className="hero-suggest" style={{ justifyContent: "center", marginTop: 16 }}>
            {SUGGESTIONS.map((sg) => (
              <button key={sg} className="suggest-chip" onClick={() => router.push("/search?q=" + encodeURIComponent(sg))}>
                {sg}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {list.length > 0 && (
        <Masonry>
          {list.map((it, i) => (
            <Card key={it.id} item={it} index={i} onOpen={() => openModal(list, i)} />
          ))}
        </Masonry>
      )}
    </>
  );
}
