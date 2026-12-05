import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // 선수 기록·영상 목록은 서버 함수가 파일로 읽는다. 픽스처는 배포물에 넣지 않는다.
  outputFileTracingIncludes: {
    "/api/**": ["./data/**"],
    // Claude 영상 폴백용 ffmpeg 바이너리 (Vercel에는 ffmpeg가 없다)
    "/api/scout/analyze": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingExcludes: { "/**": ["./fixtures/**", "./samples/**"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
