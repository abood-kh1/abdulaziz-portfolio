/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true, outputFileTracingIncludes: { "/api/chat": ["./lib/assistant/index.json"] },
};
export default nextConfig;
