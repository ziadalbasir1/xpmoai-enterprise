/** @type {import('next').NextConfig} */
// XPMO AI — build 2026-06-04
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // Hostinger's shared build container exposes many CPUs but has a strict
  // process/thread quota. Limit page-data generation to avoid exhausting it.
  experimental: {
    cpus: 2,
  },
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist', '@napi-rs/canvas'],
  images: {
    unoptimized: true,
  },
}

module.exports = nextConfig
