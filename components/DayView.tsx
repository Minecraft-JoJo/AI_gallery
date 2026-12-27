"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Heart, Play, Search, X } from "lucide-react";
import { useGallery } from "./GalleryProvider";
import { Card } from "./Card";
import { Masonry } from "./Masonry";
import { SortSelect } from "./SortSelect";
import { isIsoDate, weekday } from "@/lib/ui";

type SortKey = "time-desc" | "time-asc" | "title" | "size" | "fav" | "shuffle";
type Layout = "masonry" | "grid";

const SORT_OPTS: Array<[SortKey, string]> = [
  ["time-desc", "时间：最新优先"],
  ["time-asc", "时间：最早优先"],
  ["title", "按标题"],
  ["size", "按文件大小"],
  ["fav", "收藏优先"],
  ["shuffle", "随机打乱"],
];

export function DayView({ date }: { date: string }) {
  const { data, favs, openModal } = useGallery();
  const all = useMemo(() => data.images.filter((i) => i.date === date), [data, date]);

  const [q, setQ] = useState("");
  const [char, setChar] = useState("全部");
  const [sort, setSort] = useState<SortKey>("time-desc");
  const [favOnly, setFavOnly] = useState(false);
  const [layout, setLayout] = useState<Layout>("masonry");
  const [shuffleIds, setShuffleIds] = useState<string[] | null>(null);

  // 切换日期时重置筛选
  useEffect(() => {
    setQ("");
    setChar("全部");
    setSort("time-desc");
    setFavOnly(false);
    setShuffleIds(null);
  }, [date]);

  const chars = useMemo(() => ["全部", ...Array.from(new Set(all.map((i) => i.char)))], [all]);

  useEffect(() => {
    if (!chars.includes(char)) setChar("全部");
  }, [chars, char]);

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    let arr = all.filter((it) => {
      if (char !== "全部" && it.char !== char) return false;
      if (favOnly && !favs.has(it.id)) return false;
      if (qq) {
        const hay = [it.title, it.char, it.tags.join(" "), it.prompt, it.file].join(" ").toLowerCase();
        if (!hay.includes(qq)) return false;
      }
      return true;
    });
    if (sort === "time-desc") arr = [...arr].sort((a, b) => b.mtime - a.mtime);
    else if (sort === "time-asc") arr = [...arr].sort((a, b) => a.mtime - b.mtime);
    else if (sort === "title") arr = [...arr].sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN"));
    else if (sort === "size") arr = [...arr].sort((a, b) => b.bytes - a.bytes);
    else if (sort === "fav") arr = [...arr].sort((a, b) => Number(favs.has(b.id)) - Number(favs.has(a.id)));
    else if (sort === "shuffle" && shuffleIds) {
      const pos = new Map(shuffleIds.map((id, i) => [id, i] as const));
      arr = [...arr].sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
    }
    return arr;
  }, [all, q, char, sort, favOnly, favs, shuffleIds]);

  const onSort = (v: string) => {
    if (v === "shuffle") {
      const ids = all.map((i) => i.id);
      for (let k = ids.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [ids[k], ids[j]] = [ids[j], ids[k]];
      }
      setShuffleIds(ids);
    }
    setSort(v as SortKey);
  };

  const filtering = q.trim() !== "" || char !== "全部" || favOnly;
  const clearFilters = () => {
    setQ("");
    setChar("全部");
    setFavOnly(false);
  };

  const favCount = all.filter((i) => favs.has(i.id)).length;
  const wd = isIsoDate(date) ? weekday(date) : "";
  const label = isIsoDate(date) ? date.replace(/-/g, ".") : date;

  return (
    <>
      <div className="day-head">
        <div>
          <Link className="back-link" href="/">
            <span className="back-arrow">←</span> 返回日期归档
          </Link>
          <h1 className="day-title">
            {label}
            {wd && <small>{wd}</small>}
          </h1>
          <div className="day-sub">
            共 <b>{all.length}</b> 张 · 当前显示 <b>{list.length}</b> 张 · 已收藏 <b>{favCount}</b> 张
          </div>
        </div>
      </div>

      {all.length > 0 && (
        <div className="toolbar">
          <div className="search-wrap">
            <Search className="s-ico" strokeWidth={2} />
            <input
              id="daySearch"
              className="search-input"
              placeholder="搜索当天作品：标题 / 角色 / 标签 / 提示词… (/）"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q && (
              <button className="search-clear" onClick={() => setQ("")} title="清空搜索">
                <X size={11} />
              </button>
            )}
          </div>
          <div className="chips">
            {chars.map((c) => (
              <button key={c} className={"fchip" + (char === c ? " on" : "")} onClick={() => setChar(c)}>
                {c}
              </button>
            ))}
          </div>
          <SortSelect value={sort} onChange={onSort} options={SORT_OPTS.map(([v, l]) => ({ value: v, label: l }))} />
          <button className={"pill-btn" + (favOnly ? " on" : "")} title="只看已收藏" onClick={() => setFavOnly((v) => !v)}>
            <Heart size={13} fill={favOnly ? "currentColor" : "none"} /> 只看收藏
          </button>
          <div className="seg">
            <button className={layout === "masonry" ? "on" : ""} onClick={() => setLayout("masonry")}>
              瀑布流
            </button>
            <button className={layout === "grid" ? "on" : ""} onClick={() => setLayout("grid")}>
              网格
            </button>
          </div>
          <button
            className="pill-btn"
            title="从当前列表开始幻灯片播放"
            onClick={() => list.length && openModal(list, 0, { slideshow: true })}
          >
            <Play size={13} /> 幻灯片
          </button>
          {filtering && (
            <button className="pill-btn pill-clear" onClick={clearFilters} title="清除全部筛选条件">
              <X size={13} /> 清除筛选
            </button>
          )}
        </div>
      )}

      {all.length === 0 ? (
        <div className="empty">
          <b>这个日期下还没有作品</b>
          把图片放进该文件夹后，这里会自动出现。
        </div>
      ) : list.length === 0 ? (
        <div className="empty">
          <b>没有匹配的作品</b>
          试试换个关键词，或清除筛选条件。
          <div style={{ marginTop: 16 }}>
            <button className="pill-btn" onClick={clearFilters}>
              清除筛选
            </button>
          </div>
        </div>
      ) : (
        layout === "grid" ? (
          <div className="grid-view">
            {list.map((it, i) => (
              <Card key={it.id} item={it} index={i} onOpen={() => openModal(list, i)} />
            ))}
          </div>
        ) : (
          <Masonry>
            {list.map((it, i) => (
              <Card key={it.id} item={it} index={i} onOpen={() => openModal(list, i)} />
            ))}
          </Masonry>
        )
      )}
    </>
  );
}
