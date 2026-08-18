import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Deployment: emit a self-contained standalone build (smaller, easier to
     run with `node .next/standalone/server.js` or a container). */
  output: "standalone",
  reactCompiler: true,
};

export default nextConfig;
