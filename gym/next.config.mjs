export default {
  output: "standalone",
  devIndicators: false,
  experimental: { cpus: 2 },
  async redirects() {
    return [{ source: "/listing", destination: "/account", permanent: false }];
  },
};
