/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        base: {
          950: "#08090c",
          900: "#0d0f14",
          850: "#12141b",
          800: "#181b24",
          700: "#242833",
          600: "#333947",
          500: "#4b5262",
        },
        accent: {
          400: "#8b8bfa",
          500: "#6c63f7",
          600: "#584fe0",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Inter", "ui-sans-serif", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 40px rgba(108, 99, 247, 0.25)",
      },
    },
  },
  plugins: [],
};
