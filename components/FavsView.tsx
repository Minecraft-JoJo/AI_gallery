"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useGallery } from "./GalleryProvider";
import { Card } from "./Card";
import { Masonry } from "./Masonry";

export function FavsView() {
  const { data, favs, openModal } = useGallery();
  const list = useMemo(() => data.images.filter((i) => favs.has(i.id)), [data, favs]);

  return (
    <>
      <div className="day-head">
        <div>
          <Link className="back-link" href="/">
            <span className="back-arrow">←</span> 返回日期归档
          </Link>
          <h1 className="day-title">
            我的收藏<small>{list.length} 张</small>
          </h1>
          <div className="day-sub">点击图片卡片右上角 ♡ 即可收藏，数据保存在本地浏览器。</div>
        </div>
      </div>

      {list.length ? (
        <Masonry>
          {list.map((it, i) => (
            <Card key={it.id} item={it} index={i} onOpen={() => openModal(list, i)} />
          ))}
        </Masonry>
      ) : (
        <div className="empty">
          <b>还没有收藏</b>
          去图集里挑几张喜欢的吧。
          <div style={{ marginTop: 16 }}>
            <Link className="pill-btn" href="/">
              去首页逛逛
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
