import type { NextConfig } from "next";

function resolveApiUrl(): string {
  const raw = process.env.API_URL?.trim();

  if (!raw) {
    return "http://localhost:8080";
  }

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(raw);
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : `${isLocal ? "http" : "https"}://${raw}`;

  let url: URL;

  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error(
      `Invalid API_URL "${raw}". Set API_URL to an absolute URL such as https://api.example.com.`,
    );
  }

  const path = url.pathname.replace(/\/+$/, "");

  return `${url.origin}${path}`;
}

const apiUrl = resolveApiUrl();

const nextConfig: NextConfig = {
  transpilePackages: ["auth"],
  async rewrites() {
    return [
      {
        source: "/api/auth/:path*",
        destination: `${apiUrl}/api/auth/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${apiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
