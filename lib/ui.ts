import { format } from "date-fns";
import { zhCN } from "date-fns/locale";
import type { GalleryItem } from "./types";

export const SEC_LABEL: Record<string, string> = {
  subject: "主体",
  outfit: "服装",
  action: "动作",
  composition: "构图",
  background: "背景",
  "color palette": "配色",
  lighting: "光线",
  "art style": "画风",
};

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function imgUrl(it: Pick<GalleryItem, "date" | "file">): string {
  return "/api/file/" + encodeURIComponent(it.date) + "/" + encodeURIComponent(it.file);
}

export function thumbUrl(it: Pick<GalleryItem, "date" | "file">, w = 520): string {
  return "/api/thumb/" + encodeURIComponent(it.date) + "/" + encodeURIComponent(it.file) + "?w=" + w;
}

export function txtUrl(it: Pick<GalleryItem, "date" | "promptFile">): string {
  if (!it.promptFile) return "";
  return "/api/file/" + encodeURIComponent(it.date) + "/" + encodeURIComponent(it.promptFile);
}

export function weekday(dateStr: string): string {
  if (!isIsoDate(dateStr)) return "";
  try {
    return format(new Date(dateStr + "T00:00:00"), "EEEE", { locale: zhCN });
  } catch {
    return "";
  }
}

export function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function fmtDateTime(iso: string): string {
  try {
    return format(new Date(iso), "yyyy-MM-dd HH:mm:ss");
  } catch {
    return iso;
  }
}

export function copyText(text: string): Promise<boolean> {
  if (!text) return Promise.resolve(false);
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => fallbackCopy(text)
    );
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
