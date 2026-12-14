import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Pin the project root to this folder so a package-lock.json in a parent folder is never picked up.
  turbopack: { root: path.resolve(__dirname) },
};
export default config;
