import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3-multiple-ciphers"],
  devIndicators: false,
};

export default nextConfig;
