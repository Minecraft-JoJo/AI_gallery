import chokidar, { type FSWatcher } from "chokidar";
import { galleryRoot, quickSignature } from "@/lib/gallery";

export const dynamic = "force-dynamic";

const IGNORE_RE = /[\\/](gallery|node_modules|\.next|\.cache|\.git)([\\/]|$)|[\\/]\.[^\\/]+$/;

/**
 * SSE 实时通知：chokidar 监听图库根目录，出现新图片 / 新文件夹 / 新 JSON 时推送 changed 事件。
 * 另有 5 秒 stat 轮询兜底。
 */
export async function GET(request: Request) {
  const encoder = new TextEncoder();
  const root = galleryRoot();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let last = quickSignature();
      let debounce: ReturnType<typeof setTimeout> | null = null;
      let watcher: FSWatcher | null = null;

      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          /* stream already closed */
        }
      };
      const check = () => {
        try {
          const s = quickSignature();
          if (s !== last) {
            last = s;
            send({ type: "changed", signature: s });
          }
        } catch {
          /* ignore */
        }
      };
      const onChange = () => {
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(check, 350);
      };

      send({ type: "hello", signature: last });
      try {
        watcher = chokidar.watch(root, {
          ignoreInitial: true,
          depth: 2,
          persistent: true,
          ignored: (p: string) => IGNORE_RE.test(p),
        });
        watcher.on("all", onChange);
        watcher.on("error", () => {});
      } catch {
        watcher = null;
      }
      const iv = setInterval(check, 5000);
      const hb = setInterval(() => send({ type: "ping" }), 25000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(iv);
        clearInterval(hb);
        if (debounce) clearTimeout(debounce);
        try {
          void watcher?.close();
        } catch {
          /* ignore */
        }
        try {
          controller.close();
        } catch {
          /* ignore */
        }
      };
      request.signal.addEventListener("abort", cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
