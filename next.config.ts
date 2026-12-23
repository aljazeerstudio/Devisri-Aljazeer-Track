import type { NextConfig } from 'next';
const config: NextConfig = {
  turbopack: { root: process.cwd() },
  experimental: { authInterrupts: true },
};
export default config;
