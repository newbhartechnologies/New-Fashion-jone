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
          50: "#F1F6FD",
          100: "#DDEAFB",
          200: "#BBD6F7",
          300: "#8DB9F0",
          400: "#6398D8",
          500: "#427BBF",
          600: "#2D61A5",
          700: "#254E86",
          800: "#213F6B",
          900: "#1E3153",
          950: "#15243E",
        },
        lavender: "#E9E8F8",
        peach: {
          DEFAULT: "#F5B69E",
          light: "#FCE8E0",
        },
        surface: {
          bg: "#E9E8F8",
          card: "#FFFFFF",
          muted: "#F3F2FA",
        },
        success: "#22C55E",
        danger: "#EF4444",
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(45, 97, 165, 0.08)",
        elevated: "0 10px 30px -5px rgba(30, 49, 83, 0.12)",
        glow: "0 0 25px rgba(45, 97, 165, 0.25)",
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
