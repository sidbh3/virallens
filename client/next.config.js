/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Same-origin API proxy. The frontend (Vercel) and backend (Render) are
    // on different origins, so the auth cookie is a third-party cookie and
    // browsers with third-party cookies blocked reject it: login returns 200
    // but /auth/me then 401s and the dashboard hangs on "Loading...".
    // Proxying /api through the Vercel origin makes the cookie first-party,
    // so login works in every browser. API_ORIGIN is set in Vercel
    // (production + preview); local dev falls back to localhost:4000.
    const apiOrigin = process.env.API_ORIGIN || "http://localhost:4000";
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};
module.exports = nextConfig;
