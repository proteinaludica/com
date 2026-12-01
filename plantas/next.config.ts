import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A app deixou de ter login: links antigos para /entrar vão para o início.
  async redirects() {
    return [{ source: "/entrar", destination: "/", permanent: false }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
