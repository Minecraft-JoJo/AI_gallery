export interface PromptSection {
  key: string;
  text: string;
}

export interface MetaEntry {
  label: string;
  value: string;
}

/** 通用生成元数据：不绑定某一个 UI / 模型，解析到什么就填什么。 */
export interface GenMeta {
  tool?: string;
  model?: string;
  text_encoder?: string;
  vae?: string;
  loras?: string[];
  aspect?: string;
  seed?: number | string;
  steps?: number;
  cfg?: number;
  sampler?: string;
  scheduler?: string;
  denoise?: number;
  negative?: string;
  width?: number;
  height?: number;
  /** 其他无法归类的键值（原样展示） */
  extra?: MetaEntry[];
}

export interface GalleryItem {
  id: string;
  stem: string;
  /** 集合 / 日期（图片所在的顶层文件夹名） */
  date: string;
  file: string;
  promptFile: string;
  /** 同名结构化 sidecar（<stem>.json）是否存在 */
  hasSidecar: boolean;
  title: string;
  char: string;
  tags: string[];
  collections: string[];
  featured: boolean;
  hero: boolean;
  order: number;
  /** 文件修改时间（毫秒），用于时间排序 */
  mtime: number;
  w: number;
  h: number;
  bytes: number;
  sizeLabel: string;
  prompt: string;
  quality: string[];
  sections: PromptSection[];
  meta: GenMeta;
}

export interface DateGroup {
  date: string;
  count: number;
  chars: string[];
  cover: string[];
  ids: string[];
}

export interface GalleryStats {
  dates: number;
  images: number;
  chars: number;
  prompts: number;
}

export interface GalleryData {
  generated: string;
  root: string;
  signature: string;
  stats: GalleryStats;
  chars: string[];
  dates: DateGroup[];
  images: GalleryItem[];
  /** 首页 Hero 漂浮图卡（由 sidecar.hero 指定，缺省自动挑选） */
  heroIds: string[];
  /** 首页精选展映（由 sidecar.featured 指定，缺省自动挑选） */
  featuredIds: string[];
}
