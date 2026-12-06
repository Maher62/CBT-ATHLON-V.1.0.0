import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef4ff",
          100: "#dae5ff",
          500: "#2f6bff",
          600: "#1f55e6",
          700: "#1943b8",
          900: "#132a6b",
        },
      },
    },
  },
  plugins: [],
};

export default config;
