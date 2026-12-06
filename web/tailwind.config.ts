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
        display: ["var(--font-outfit)", "system-ui", "sans-serif"],
        sans: ["var(--font-geist)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        obsidian: {
          canvas: "#000000",
          surface: "#09090B",
          elevated: "#0D0D0F",
          input: "#0A0A0A",
          border: "#1F1F22",
          borderHover: "#2E2E33",
        },
        solar: {
          amber: "#FF6B00",
          warm: "#FF9500",
          gold: "#FFB84D",
          core: "#FFF3C4",
          unlit: "#261205",
          crimson: "#FF2E54",
          emerald: "#00E599",
        },
      },
      animation: {
        "border-shimmer": "borderShimmer 5s linear infinite",
        "text-shimmer": "textShimmer 2.4s linear infinite",
      },
      keyframes: {
        borderShimmer: {
          "0%": { "--border-angle": "0deg" },
          "100%": { "--border-angle": "360deg" },
        },
        textShimmer: {
          "0%": { backgroundPosition: "200% 50%" },
          "100%": { backgroundPosition: "-200% 50%" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
