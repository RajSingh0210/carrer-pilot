import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const repoRoot = path.resolve(process.cwd(), "../..");
const rootEnv = path.join(repoRoot, ".env");
// Existing variables win. NODE_ENV belongs to Next, so the file must not set it.
const nodeEnv = process.env.NODE_ENV;
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if (nodeEnv) Object.assign(process.env, { NODE_ENV: nodeEnv });

const apiUrl = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  output: "standalone",
  // The end-to-end tests build into a folder of their own.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  poweredByHeader: false,
  devIndicators: { position: "bottom-right" },
  transpilePackages: ["@careerpilot/validation", "@careerpilot/shared-types"],
  // The browser only ever talks to this origin, so the session cookie stays first-party.
  rewrites: async () => [{ source: "/api/v1/:path*", destination: `${apiUrl}/api/v1/:path*` }],
  // AI calls can take longer than the 30-second default.
  experimental: { proxyTimeout: 150_000 },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
