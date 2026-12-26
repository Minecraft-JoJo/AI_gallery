"use client";

import Link from "next/link";
import React, { useRef } from "react";
import type { DateGroup } from "@/lib/types";
import { isIsoDate, weekday } from "@/lib/ui";

export function DateCard({ d, index }: { d: DateGroup; index: number }) {
  const ref = useRef<HTMLAnchorElement>(null);

  const onMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    el.style.setProperty("--rx", ((0.5 - y) * 5).toFixed(2) + "deg");
    el.style.setProperty("--ry", ((x - 0.5) * 5).toFixed(2) + "deg");
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  const cover = d.cover.slice(0, 4);
  const rest = cover.slice(1);
  const big = cover[0];
  const enc = encodeURIComponent;
  const wd = isIsoDate(d.date) ? weekday(d.date) : "图集";
  const label = isIsoDate(d.date) ? d.date.replace(/-/g, ".") : d.date;

  return (
    <Link
      ref={ref}
      className="date-card tilt"
      href={"/day/" + enc(d.date)}
      style={{ animationDelay: index * 90 + "ms" }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <div className="date-collage">
        {big ? (
          <div className="big">
            <img src={`/api/thumb/${enc(d.date)}/${enc(big)}?w=560`} alt="" decoding="async" />
          </div>
        ) : (
          <div className="big" />
        )}
        <div className="col" style={{ gridTemplateRows: `repeat(${Math.max(1, rest.length)}, 1fr)` }}>
          {rest.map((f) => (
            <div key={f}>
              <img src={`/api/thumb/${enc(d.date)}/${enc(f)}?w=360`} alt="" decoding="async" />
            </div>
          ))}
        </div>
      </div>
      <div className="dc-glare" />
      <div className="dc-border" />
      <div className="dc-body">
        <div>
          <div className="dc-date">{label}</div>
          <div className="dc-sub">
            {wd} · {d.count} 张作品
          </div>
        </div>
        <div className="dc-right">
          <div className="dc-chars">
            {d.chars.slice(0, 4).map((c) => (
              <span className="chip" key={c}>
                {c}
              </span>
            ))}
            {d.chars.length > 4 && <span className="chip">+{d.chars.length - 4}</span>}
          </div>
          <div className="dc-count">
            打开图集 <span className="dc-arrow">→</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
