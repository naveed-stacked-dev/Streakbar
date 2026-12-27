export default {
  output: "standalone",
  devIndicators: false,
  experimental: { cpus: 2 },
  async redirects() {
    return [{ source: "/plans", destination: "/workouts", permanent: true }];
  },
};
