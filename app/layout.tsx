import type { Metadata } from "next";
import "./globals.css";
import { scanGallery } from "@/lib/gallery";
import { GalleryProvider } from "@/components/GalleryProvider";
import { TopBar } from "@/components/TopBar";
import { DetailModal } from "@/components/DetailModal";
import { CommandPalette } from "@/components/CommandPalette";
import { ParticlesBackground } from "@/components/ParticlesBackground";
import { InfoModal } from "@/components/InfoModal";
import { IdlePause } from "@/components/IdlePause";
import { BackToTop } from "@/components/BackToTop";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI 画廊 · Universal AI Gallery",
  description: "AI 自动生成 + 自动整理：调用 ComfyUI API 出图、写结构化 JSON、自动策展的通用图库前端。",
};

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('gallery:theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initial = await scanGallery();
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="bg-aurora" />
        <div className="bg-noise" />
        <GalleryProvider initial={initial}>
          <IdlePause />
          <ParticlesBackground />
          <TopBar />
          <main className="app">{children}</main>
          <DetailModal />
          <CommandPalette />
          <InfoModal />
          <BackToTop />
        </GalleryProvider>
      </body>
    </html>
  );
}
