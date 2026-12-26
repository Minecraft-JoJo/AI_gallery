"use client";

import { useEffect, useRef, useState } from "react";
import { useGallery } from "./GalleryProvider";

/** 右下角悬浮按钮：随机漫游 + 回到顶部（带进度环）。 */
export function BackToTop() {
  const { data, openModal, modal } = useGallery();
  const [show, setShow] = useState(false);
  const ringRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      setShow(window.scrollY > 420);
      const c = ringRef.current;
      if (c) {
        const C = 2 * Math.PI * 20;
        c.style.strokeDasharray = `${C}`;
        c.style.strokeDashoffset = `${C * (1 - p)}`;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const random = () => {
    if (!data.images.length) return;
    openModal(data.images, Math.floor(Math.random() * data.images.length));
  };

  return (
    <div className={"fab-stack" + (modal ? " hidden" : "")}>
      <button className="fab" title="随机漫游一张 (R)" onClick={random}>
        ✦<span className="fab-tip">随机漫游</span>
      </button>
      <button
        className={"fab fab-top" + (show ? " show" : "")}
        title="回到顶部"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        tabIndex={show ? 0 : -1}
      >
        <svg className="fab-ring" viewBox="0 0 46 46" aria-hidden="true">
          <circle cx="23" cy="23" r="20" />
          <circle ref={ringRef} cx="23" cy="23" r="20" className="fab-ring-progress" />
        </svg>
        <span className="fab-arrow">↑</span>
        <span className="fab-tip">回到顶部</span>
      </button>
    </div>
  );
}
