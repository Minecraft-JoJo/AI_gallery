import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 图片与提示词通过 /api/file/... 路由从磁盘上的图库根目录读取，
  // 根目录默认为本项目上一级（D:/main/AI/pics），可用环境变量 GALLERY_ROOT 覆盖。
};

export default nextConfig;
