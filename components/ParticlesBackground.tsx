"use client";

import { useMemo } from "react";
import Particles, { ParticlesProvider } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import type { ISourceOptions } from "@tsparticles/engine";
import { useGallery } from "./GalleryProvider";

/**
 * 背景星空粒子（tsParticles）：满屏星点 + 星点之间细线相连，始终显示。
 * 开关只控制「鼠标靠近时星点向指针连线（grab）」是否启用（状态保存在 localStorage）。
 */
export function ParticlesBackground() {
  const { particlesOn } = useGallery();

  const options = useMemo<ISourceOptions>(
    () => ({
      fullScreen: { enable: true, zIndex: -4 },
      detectRetina: true,
      fpsLimit: 60,
      background: { color: { value: "transparent" } },
      particles: {
        number: { value: 110, density: { enable: true, width: 1600, height: 1000 } },
        color: { value: ["#e9c98c", "#8ddccb", "#f0a3c2", "#dfe6f5"] },
        shape: { type: ["circle", "star"] },
        opacity: {
          value: { min: 0.25, max: 0.75 },
          animation: { enable: true, speed: 0.5, sync: false },
        },
        size: { value: { min: 1, max: 2.8 } },
        move: {
          enable: true,
          speed: 0.4,
          direction: "none",
          outModes: { default: "out" },
          random: true,
          straight: false,
        },
        links: { enable: true, distance: 130, color: "#9fb4d8", opacity: 0.16, width: 1 },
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

  return (
    <ParticlesProvider init={loadSlim}>
      <Particles id="bg-particles" className="bg-particles" options={options} />
    </ParticlesProvider>
  );
}
