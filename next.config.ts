import type { NextConfig } from "next";

// Dev tools (the Next.js "N" indicator and OpenUI Inspect) stay hidden so demos and screen
// recordings look like the real app. Set WAYFARE_DEVTOOLS=1 in .env to bring them back.
const showDevtools = process.env.WAYFARE_DEVTOOLS === "1";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: showDevtools ? undefined : false,
  env: { NEXT_PUBLIC_WAYFARE_DEVTOOLS: showDevtools ? "1" : "0" },
  // Next 16.3 + Vercel's adapter skips next-server.js.nft.json when standalone
  // is on; Vercel ignores standalone anyway. Keep it for Docker / self-host.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    turbopackMinify: false,
  },
};

export default nextConfig;
