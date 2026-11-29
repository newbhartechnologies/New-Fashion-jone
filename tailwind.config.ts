import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#FAF5FF",
          100: "#F3E8FF",
          200: "#E9D5FF",
          300: "#D8B4FE",
          400: "#A78BFA",
          500: "#8B5CF6",
          600: "#7029E8", // Primary Purple
          700: "#5B1CC9",
          800: "#3E138A",
          900: "#21133D", // Dark Purple
          950: "#130A24",
        },
        surface: {
          bg: "#F8F7FC",
          card: "#FFFFFF",
          muted: "#F1EFF7",
        },
        success: "#22C55E",
        danger: "#EF4444",
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(112, 41, 232, 0.08)",
        elevated: "0 10px 30px -5px rgba(33, 19, 61, 0.12)",
        glow: "0 0 25px rgba(112, 41, 232, 0.25)",
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "'Segoe UI'",
          "Roboto",
          "Oxygen",
          "Ubuntu",
          "Cantarell",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
export default config;
