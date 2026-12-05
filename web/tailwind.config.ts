import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        clinical: {
          canvas: "#F8FAFC",
          surface: "#FFFFFF",
          ink: "#0F172A",
          muted: "#475569",
          border: "#E2E8F0",
          telemetry: "#0284C7",
          crimson: "#DC2626",
          nominal: "#16A34A",
          amber: "#D97706",
        },
      },
    },
  },
  plugins: [],
};

export default config;
