import type { NextConfig } from "next";

function resolveApiUrl(): string | null {
  const raw = process.env.API_URL?.trim();

  if (!raw) {
    return "http://localhost:8080";
  }

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(raw);
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : `${isLocal ? "http" : "https"}://${raw}`;

  try {
    const url = new URL(withProtocol);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    const path = url.pathname.replace(/\/+$/, "");

    return `${url.origin}${path}`;
  } catch {
    return null;
  }
}

const apiUrl = resolveApiUrl();

const nextConfig: NextConfig = {
  transpilePackages: ["auth"],
  async rewrites() {
    if (!apiUrl) {
      console.warn(
        "API_URL is not a valid absolute URL. Skipping API proxy rewrites. Set API_URL to an origin such as https://api.example.com.",
      );
      return [];
    }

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
