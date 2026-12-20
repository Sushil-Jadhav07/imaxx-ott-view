import type { NextConfig } from "next";
import path from "node:path";
import pkg from "./package.json";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Sent as `appVersion` with every real sign-in.
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  // Hide the round "N" Next.js dev badge. Compile and runtime error overlays still appear.
  devIndicators: false,
  // Pin the project root to this folder so a package-lock.json in a parent folder is never picked up.
  turbopack: { root: path.resolve(__dirname) },
};
export default config;
