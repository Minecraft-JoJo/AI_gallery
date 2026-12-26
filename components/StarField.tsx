"use client";

import { useEffect, useRef } from "react";

/** 背景星尘 canvas：缓慢漂移的光点 + 偶发流星，纯装饰。 */
export function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    let raf = 0;
    type Star = { x: number; y: number; r: number; a: number; sp: number; ph: number; hue: number };
    let stars: Star[] = [];
    type Shooter = { x: number; y: number; vx: number; vy: number; life: number; max: number };
    let shooter: Shooter | null = null;
    let nextShoot = 3000 + Math.random() * 4000;

    const init = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(110, Math.floor((w * h) / 16000));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.4 + Math.random() * 1.3,
        a: 0.15 + Math.random() * 0.55,
        sp: 0.05 + Math.random() * 0.22,
        ph: Math.random() * Math.PI * 2,
        hue: Math.random() < 0.3 ? 45 : Math.random() < 0.5 ? 170 : 210,
      }));
    };

    let last = performance.now();
    const draw = (t: number) => {
      const dt = Math.min(50, t - last);
      last = t;
      ctx.clearRect(0, 0, w, h);
      const light = document.documentElement.getAttribute("data-theme") === "light";
      for (const s of stars) {
        s.y -= s.sp * dt * 0.06;
        if (s.y < -4) s.y = h + 4;
        const tw = 0.55 + 0.45 * Math.sin(t * 0.0012 + s.ph);
        ctx.beginPath();
        ctx.fillStyle = light
          ? `hsla(${s.hue}, 60%, 45%, ${s.a * tw * 0.35})`
          : `hsla(${s.hue}, 80%, 78%, ${s.a * tw})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 流星
      nextShoot -= dt;
      if (!shooter && nextShoot <= 0) {
        shooter = {
          x: w * (0.25 + Math.random() * 0.65),
          y: -20,
          vx: -(0.25 + Math.random() * 0.25),
          vy: 0.55 + Math.random() * 0.3,
          life: 0,
          max: 900 + Math.random() * 500,
        };
        nextShoot = 6000 + Math.random() * 9000;
      }
      if (shooter) {
        shooter.life += dt;
        shooter.x += shooter.vx * dt;
        shooter.y += shooter.vy * dt;
        const k = 1 - shooter.life / shooter.max;
        if (k <= 0) shooter = null;
        else {
          const len = 110;
          const n = Math.hypot(shooter.vx, shooter.vy) || 1;
          const tx = shooter.x - (shooter.vx / n) * len;
          const ty = shooter.y - (shooter.vy / n) * len;
          const g = ctx.createLinearGradient(shooter.x, shooter.y, tx, ty);
          g.addColorStop(0, light ? `rgba(165,111,30,${0.5 * k})` : `rgba(233,201,140,${0.75 * k})`);
          g.addColorStop(1, "rgba(233,201,140,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(shooter.x, shooter.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(draw);
    };

    init();
    raf = requestAnimationFrame(draw);
    const onResize = () => init();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} className="bg-stars" aria-hidden="true" />;
}
