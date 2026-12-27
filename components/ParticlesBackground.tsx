"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Particles, { ParticlesProvider } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import type { Container, ISourceOptions } from "@tsparticles/engine";
import { useGallery } from "./GalleryProvider";

/**
 * 背景星空粒子（tsParticles）：满屏星点 + 星点之间细线相连，始终显示。
 * 开关只控制「鼠标靠近时星点向指针连线（grab）」是否启用（状态保存在 localStorage）。
 * 省电：36→30 粒子、20fps、无 retina、失焦暂停、页面空闲（IdlePause）自动 pause，系统减弱动效时不渲染。
 */
export function ParticlesBackground() {
  const { particlesOn } = useGallery();
  const [reduced, setReduced] = useState(false);
  const containerRef = useRef<Container | null>(null);

  useEffect(() => {
    try {
      setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      /* ignore */
    }
  }, []);

  // 空闲时暂停画布循环，有操作立即恢复
  useEffect(() => {
    const onIdle = (e: Event) => {
      const c = containerRef.current;
      if (!c) return;
      try {
        const idle = !!(e as CustomEvent<{ idle?: boolean }>).detail?.idle;
        if (idle) c.pause();
        else c.play();
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("app:idle", onIdle);
    return () => window.removeEventListener("app:idle", onIdle);
  }, []);

  const particlesLoaded = useCallback(async (container?: Container) => {
    containerRef.current = container ?? null;
    try {
      if (document.documentElement.classList.contains("is-idle")) container?.pause();
    } catch {
      /* ignore */
    }
  }, []);

  const options = useMemo<ISourceOptions>(
    () => ({
      fullScreen: { enable: true, zIndex: -4 },
      detectRetina: false,
      fpsLimit: 20,
      pauseOnBlur: true,
      pauseOnOutsideViewport: true,
      background: { color: { value: "transparent" } },
      particles: {
        number: { value: 30, density: { enable: true, width: 1600, height: 1000 } },
        color: { value: ["#e9c98c", "#8ddccb", "#f0a3c2", "#dfe6f5"] },
        shape: { type: ["circle", "star"] },
        opacity: { value: { min: 0.25, max: 0.7 } },
        size: { value: { min: 1, max: 2.6 } },
        move: {
          enable: true,
          speed: 0.3,
          direction: "none",
          outModes: { default: "out" },
          random: true,
          straight: false,
        },
        links: { enable: true, distance: 120, color: "#9fb4d8", opacity: 0.16, width: 1 },
      },
      interactivity: {
        detectsOn: "window",
        events: {
          // 只开关「鼠标与星星连线」，背景星星与星点连线一直保留
          onHover: { enable: particlesOn, mode: "grab" },
          onClick: { enable: false },
          resize: { enable: true },
        },
        modes: {
          grab: { distance: 200, links: { opacity: 0.45, color: "#e9c98c" } },
        },
      },
    }),
    [particlesOn]
  );

  // 系统开了「减弱动态效果」时不渲染粒子背景
  if (reduced) return null;

  return (
    <ParticlesProvider init={loadSlim}>
      <Particles id="bg-particles" className="bg-particles" options={options} particlesLoaded={particlesLoaded} />
    </ParticlesProvider>
  );
}
