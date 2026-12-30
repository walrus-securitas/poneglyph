import type { NextConfig } from "next";

/* Poneglyph ships as a fully static site — every route prerenders, there are
   no API routes, server actions, dynamic segments or middleware. So we export
   to plain HTML and serve it from Cloudflare's edge: no server runtime, no
   cold starts, nothing to keep warm.

   `next start` does not apply to an exported build. Use `npm run dev` for
   local work, or serve ./out statically (`npm run preview`). */

/* demo/start.mjs sets this. The pages then read the approvals of the demo, not
   the real ones, and the development badge does not cover the menu. */
const demo: NextConfig = process.env.DEMO_APPROVALS
  ? { devIndicators: false, turbopack: { resolveAlias: { "@/lib/rule-watch/approved-rules.json": process.env.DEMO_APPROVALS } } }
  : {};

const nextConfig: NextConfig = {
  ...demo,
  output: "export",
  images: {
    /* the Cloudflare edge serves the mark as a plain asset; there is no
       Next image optimiser in an exported build */
    unoptimized: true,
  },
  /* emit /dashboard/index.html rather than /dashboard.html so the routes
     resolve identically on the edge and in local static preview */
  trailingSlash: true,
};

export default nextConfig;
