import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // start.bat opens this address; without the entry the development page never becomes interactive.
  allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
