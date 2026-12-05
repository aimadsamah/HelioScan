import type { Config } from "tailwindcss";
export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { navy: "#0B1220", ink: "#0F172A", panel: "#162235", sci: "#2563EB", cyan: "#06B6D4", mist: "#F8FAFC", dim: "#94A3B8" } } },
} satisfies Config;
