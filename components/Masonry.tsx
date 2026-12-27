"use client";

import React, { useEffect, useState } from "react";

/**
 * 逐行填充的瀑布流：按 行优先（1→列1, 2→列2, 3→列3, 4→列4, 5→列1…）把卡片分到各列，
 * 避免 CSS column-count 的「按列填充」导致某列从第二行开始空一大截。
 * 所有卡片同高时就是整齐的网格（最后一行不满时从左排起）。
 */
export function Masonry({ children, className }: { children: React.ReactNode; className?: string }) {
  const [cols, setCols] = useState(4);

  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      setCols(w <= 520 ? 1 : w <= 820 ? 2 : w <= 1240 ? 3 : 4);
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  const items = React.Children.toArray(children).filter(Boolean);
  const columns: React.ReactNode[][] = Array.from({ length: cols }, () => []);
  items.forEach((child, i) => columns[i % cols].push(child));

  return (
    <div className={"masonry" + (className ? " " + className : "")}>
      {columns.map((col, ci) => (
        <div className="masonry-col" key={ci}>
          {col.map((child, i) => (
            <div className="masonry-cell" key={i}>
              {child}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
