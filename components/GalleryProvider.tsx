"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import type { GalleryData, GalleryItem } from "@/lib/types";

export interface ModalState {
  list: GalleryItem[];
  index: number;
  slideshow: boolean;
}

interface ToastItem {
  id: number;
  text: string;
}

interface GalleryCtx {
  data: GalleryData;
  favs: Set<string>;
  setFav: (id: string, force?: boolean) => boolean;
  modal: ModalState | null;
  openModal: (list: GalleryItem[], index: number, opts?: { slideshow?: boolean }) => void;
  closeModal: () => void;
  stepModal: (delta: number) => void;
  setSlideshow: (on: boolean) => void;
  toast: (msg: string) => void;
  refreshNow: () => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  particlesOn: boolean;
  toggleParticles: () => void;
  infoOpen: boolean;
  setInfoOpen: (v: boolean) => void;
}

const Ctx = createContext<GalleryCtx | null>(null);

export function useGallery(): GalleryCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useGallery must be used inside <GalleryProvider>");
  return c;
}

function syncImgParam(stem: string | null) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (stem) url.searchParams.set("img", stem);
    else url.searchParams.delete("img");
    window.history.replaceState(window.history.state, "", url.toString());
  } catch {
    /* ignore */
  }
}

type ViewTransitionDoc = Document & { startViewTransition?: (cb: () => void) => unknown };

export function GalleryProvider({
  initial,
  children,
}: {
  initial: GalleryData;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<GalleryData>(initial);
  const dataRef = useRef(data);
  dataRef.current = data;

  const [favs, setFavs] = useState<Set<string>>(new Set());
  const favsRef = useRef<Set<string>>(favs);
  favsRef.current = favs;

  const [modal, setModal] = useState<ModalState | null>(null);
  const modalRef = useRef<ModalState | null>(modal);
  modalRef.current = modal;

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [particlesOn, setParticlesOn] = useState(true);
  const [infoOpen, setInfoOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);
  const toast = useCallback((msg: string) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t.slice(-3), { id, text: msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2300);
  }, []);

  const pathname = usePathname();
  const prevPath = useRef(pathname);

  /* ---------- 初始化：主题 / 收藏 / 深链 ---------- */
  useEffect(() => {
    const t = document.documentElement.getAttribute("data-theme");
    setTheme(t === "light" ? "light" : "dark");
    try {
      const pv = localStorage.getItem("gallery:particles");
      if (pv === "0") setParticlesOn(false);
    } catch {
      /* ignore */
    }
    try {
      // 第一次打开（从未看过说明）→ 自动弹出说明面板
      if (!localStorage.getItem("gallery:infoSeen")) setInfoOpen(true);
    } catch {
      /* ignore */
    }
    try {
      const raw = localStorage.getItem("gallery:favs");
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          const s = new Set<string>(arr.map(String));
          favsRef.current = s;
          setFavs(s);
        }
      }
    } catch {
      /* ignore */
    }
    try {
      const stem = new URLSearchParams(window.location.search).get("img");
      if (stem) {
        const it = dataRef.current.images.find((i) => i.stem === stem);
        if (it) {
          let list = dataRef.current.images;
          if (window.location.pathname.startsWith("/day/")) {
            const date = decodeURIComponent(window.location.pathname.split("/")[2] || "");
            const byDay = dataRef.current.images.filter((i) => i.date === date);
            if (byDay.some((i) => i.stem === stem)) list = byDay;
          }
          const idx = Math.max(0, list.findIndex((i) => i.stem === stem));
          const m = { list, index: idx, slideshow: false };
          modalRef.current = m;
          setModal(m);
          document.body.classList.add("modal-open");
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------- 切换页面时关闭弹层 ---------- */
  useEffect(() => {
    if (prevPath.current !== pathname) {
      prevPath.current = pathname;
      setPaletteOpen(false);
      if (modalRef.current) {
        modalRef.current = null;
        setModal(null);
        document.body.classList.remove("modal-open");
      }
    }
  }, [pathname]);

  /* ---------- 收藏 ---------- */
  const setFav = useCallback((id: string, force?: boolean): boolean => {
    const cur = favsRef.current;
    const on = force != null ? !!force : !cur.has(id);
    const next = new Set(cur);
    if (on) next.add(id);
    else next.delete(id);
    favsRef.current = next;
    setFavs(next);
    try {
      localStorage.setItem("gallery:favs", JSON.stringify(Array.from(next)));
    } catch {
      /* ignore */
    }
    return on;
  }, []);

  const toggleTheme = useCallback(() => {
    const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const next = cur === "dark" ? "light" : "dark";
    const apply = () => {
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("gallery:theme", next);
      } catch {
        /* ignore */
      }
      setTheme(next);
    };
    const doc = document as ViewTransitionDoc;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      if (doc.startViewTransition && !reduced) doc.startViewTransition(apply);
      else apply();
    } catch {
      apply();
    }
    toast(next === "dark" ? "已切换到深色主题" : "已切换到浅色主题");
  }, [toast]);

  const toggleParticles = useCallback(() => {
    setParticlesOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gallery:particles", next ? "1" : "0");
      } catch {
        /* ignore */
      }
      toast(next ? "✦ 已开启鼠标与星星的连线" : "已关闭鼠标与星星的连线（背景星星保留）");
      return next;
    });
  }, [toast]);

  useEffect(() => {
    if (!infoOpen) return;
    try {
      localStorage.setItem("gallery:infoSeen", "1");
    } catch {
      /* ignore */
    }
  }, [infoOpen]);

  /* ---------- 弹层 ---------- */
  const openModal = useCallback((list: GalleryItem[], index: number, opts?: { slideshow?: boolean }) => {
    if (!list.length) return;
    const idx = Math.max(0, Math.min(list.length - 1, index));
    const m: ModalState = { list, index: idx, slideshow: !!opts?.slideshow };
    modalRef.current = m;
    setModal(m);
    setPaletteOpen(false);
    document.body.classList.add("modal-open");
    syncImgParam(list[idx].stem);
  }, []);

  const closeModal = useCallback(() => {
    modalRef.current = null;
    setModal(null);
    document.body.classList.remove("modal-open");
    syncImgParam(null);
  }, []);

  const stepModal = useCallback((delta: number) => {
    const m = modalRef.current;
    if (!m || !m.list.length) return;
    const idx = (m.index + delta + m.list.length) % m.list.length;
    const next: ModalState = { ...m, index: idx };
    modalRef.current = next;
    setModal(next);
    syncImgParam(m.list[idx].stem);
  }, []);

  const setSlideshow = useCallback((on: boolean) => {
    const m = modalRef.current;
    if (!m) return;
    const next: ModalState = { ...m, slideshow: on };
    modalRef.current = next;
    setModal(next);
  }, []);

  /* ---------- 自动刷新：轮询 + SSE 监听目录 ---------- */
  const lastRefresh = useRef(0);
  const refresh = useCallback(
    async (manual = false) => {
      const now = Date.now();
      if (!manual && now - lastRefresh.current < 1200) return;
      lastRefresh.current = now;
      try {
        const res = await fetch("/api/gallery", { cache: "no-store" });
        if (!res.ok) return;
        const next: GalleryData = await res.json();
        const prev = dataRef.current;
        if (next.signature === prev.signature) {
          if (manual) toast("图库已是最新");
          return;
        }
        const prevIds = new Set(prev.images.map((i) => i.id));
        const added = next.images.filter((i) => !prevIds.has(i.id)).length;
        const newDates = next.dates.filter((d) => !prev.dates.some((p) => p.date === d.date)).length;

        dataRef.current = next;
        setData(next);
        if (added > 0) toast(`✦ 自动发现 ${added} 张新图片${newDates ? `（${newDates} 个新日期）` : ""}`);
        else toast("✦ 图库已自动刷新");

        const m = modalRef.current;
        if (m) {
          const map = new Map(next.images.map((i) => [i.id, i]));
          const list = m.list.map((x) => map.get(x.id)).filter(Boolean) as GalleryItem[];
          if (list.length) {
            const nm: ModalState = { ...m, list, index: Math.min(m.index, list.length - 1) };
            modalRef.current = nm;
            setModal(nm);
          }
        }
      } catch {
        /* network hiccup, ignore */
      }
    },
    [toast]
  );

  const refreshNow = useCallback(() => {
    refresh(true);
  }, [refresh]);

  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource("/api/events");
      es.onmessage = (ev) => {
        try {
          const j = JSON.parse(ev.data);
          if (j && j.type === "changed") refresh();
        } catch {
          /* ignore */
        }
      };
      es.onerror = () => {
        /* EventSource 会自动重连 */
      };
    } catch {
      /* ignore */
    }
    const iv = setInterval(() => refresh(), 15000);
    return () => {
      clearInterval(iv);
      es?.close();
    };
  }, [refresh]);

  const value = useMemo<GalleryCtx>(
    () => ({
      data,
      favs,
      setFav,
      modal,
      openModal,
      closeModal,
      stepModal,
      setSlideshow,
      toast,
      refreshNow,
      theme,
      toggleTheme,
      paletteOpen,
      setPaletteOpen,
      particlesOn,
      toggleParticles,
      infoOpen,
      setInfoOpen,
    }),
    [data, favs, setFav, modal, openModal, closeModal, stepModal, setSlideshow, toast, refreshNow, theme, toggleTheme, paletteOpen, particlesOn, toggleParticles, infoOpen]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              className="toast"
              key={t.id}
              initial={{ opacity: 0, y: 18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
