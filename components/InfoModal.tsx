"use client";

import { X } from "lucide-react";
import { useGallery } from "./GalleryProvider";

/** 首页 / 顶栏的「说明」弹层：这是「AI 生成图片」的管理系统。 */
export function InfoModal() {
  const { infoOpen, setInfoOpen } = useGallery();
  if (!infoOpen) return null;

  return (
    <div
      className="modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) setInfoOpen(false);
      }}
    >
      <div className="info-sheet" role="dialog" aria-modal="true" aria-label="关于本图库">
        <div className="info-sheet-top">
          <span className="info-sheet-badge">✦ AI GENERATED · AI MANAGED</span>
          <button className="close-btn" onClick={() => setInfoOpen(false)} title="关闭">
            <X size={16} />
          </button>
        </div>
        <h3>这是「AI 生成图片」的管理系统</h3>
        <p className="info-sheet-lead">
          图库里的每一张图都由 AI 调用 ComfyUI API 生成，并由 AI 自动写入结构化信息、自动整理、自动策展。
        </p>
        <div className="info-steps">
          <div className="info-step">
            <b>01</b>
            <strong>让 AI 读 README 和 SKILL</strong>
            <span>先把项目的 README 与 SKILL 交给 AI 阅读，然后让 AI 生成图片。</span>
          </div>
          <div className="info-step">
            <b>02</b>
            <strong>自动写 JSON</strong>
            <span>每张图旁边自动生成 sidecar JSON：提示词、参数、角色、标签。</span>
          </div>
          <div className="info-step">
            <b>03</b>
            <strong>自动整理</strong>
            <span>按日期归档，自动挑选首页 Hero 与「精选展映」。</span>
          </div>
          <div className="info-step">
            <b>04</b>
            <strong>在这里浏览</strong>
            <span>搜索、筛选、排序、收藏、幻灯片、查看完整提示词与生成参数。</span>
          </div>
        </div>
        <div className="info-callout">
          <strong>请不要自己手动生图</strong>
          <p>只有让 AI 来生成，图片才会带上完整信息并被自动整理。如果你已经自己生成了图片，把它发给 AI，让 AI 整理入库。</p>
        </div>
        <div className="info-sheet-foot">
          <button className="pill-btn" onClick={() => setInfoOpen(false)}>
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}
