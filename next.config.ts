import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Scoutline 시연판은 public/scoutline 의 정적 앱이다. /scoutline 주소로 바로 열리게 한다.
  rewrites() {
    return [{ source: "/scoutline", destination: "/scoutline/index.html" }];
  },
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
