/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // unpdf ships a pdf.js build that must not be bundled for the edge runtime.
  serverExternalPackages: ['unpdf', 'mammoth'],
  experimental: { serverComponentsExternalPackages: ['unpdf', 'mammoth'] },
};
export default nextConfig;
