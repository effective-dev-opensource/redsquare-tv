import type { NextConfig } from "next";

const development = process.env.NODE_ENV !== "production";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""} https://www.youtube.com https://www.youtube-nocookie.com https://s.ytimg.com`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://i.ytimg.com https://yt3.ggpht.com https://pic.rtbcdn.ru https://pic.rutube.ru",
  `connect-src 'self'${development ? " ws: wss:" : ""} https://www.youtube.com https://www.youtube-nocookie.com`,
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://rutube.ru",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  outputFileTracingIncludes: {
    "/api/catalog/query": ["./src/data/generated/hackertube/**/*.json"],
    "/watch/[id]": ["./src/data/generated/hackertube/**/*.json"],
    "/search": ["./src/data/generated/hackertube/**/*.json"],
  },
  productionBrowserSourceMaps: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(), payment=(), autoplay=(self "https://www.youtube-nocookie.com" "https://www.youtube.com" "https://rutube.ru"), fullscreen=(self "https://www.youtube-nocookie.com" "https://www.youtube.com" "https://rutube.ru")' },
      ],
    }];
  },
};

export default nextConfig;
