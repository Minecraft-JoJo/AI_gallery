import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 图片与提示词通过 /api/file/... 路由从磁盘上的图库根目录读取，
  // 根目录默认为本项目内的 pics 文件夹（AI_gallery/pics），可用环境变量 GALLERY_ROOT 覆盖。
  //
  // exifr 在打包进 server bundle 时会因为动态加载 node 内置模块失败而打印
  // "Couldn't load fs / zlib"，标记为外部包后运行时直接从 node_modules require，恢复正常。
  serverExternalPackages: ["exifr"],
};

export default nextConfig;
