"use client";

import { useEffect } from "react";

/**
 * 全局「空闲自动暂停」：
 * 15 秒没有任何鼠标 / 键盘 / 滚动 / 触摸操作后，给 <html> 加 .is-idle（CSS 暂停所有动画），
 * 并派发 app:idle 事件（粒子画布随之 pause）。任何操作立即恢复。
 */
export function IdlePause({ idleMs = 15000 }: { idleMs?: number }) {
  useEffect(() => {
    const root = document.documentElement;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let idle = false;

    const setIdle = (v: boolean) => {
      if (idle === v) return;
      idle = v;
      root.classList.toggle("is-idle", v);
      try {
        window.dispatchEvent(new CustomEvent("app:idle", { detail: { idle: v } }));
      } catch {
        /* ignore */
      }
    };
    const wake = () => {
      setIdle(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), idleMs);
    };
    const events: Array<keyof WindowEventMap> = ["pointermove", "pointerdown", "wheel", "keydown", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
    const onVis = () => {
      if (document.hidden) setIdle(true);
      else wake();
    };
    document.addEventListener("visibilitychange", onVis);
    wake();

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, wake));
      document.removeEventListener("visibilitychange", onVis);
      if (timer) clearTimeout(timer);
      root.classList.remove("is-idle");
    };
  }, [idleMs]);

  return null;
}
