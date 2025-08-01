/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse'],
  },
  // Image optimization for document previews
  images: {
    domains: [],
  },
}

module.exports = nextConfig