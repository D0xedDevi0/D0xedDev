import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        base: {
          blue: "#0052FF", // Coinbase/Base brand blue
          "blue-dark": "#0041CC",
          "blue-light": "#3374FF",
          "blue-electric": "#00D4FF", // Cyan electric accent for readable neon UI
          "blue-neon": "#00E5FF", // Smooth cyan mid-tone
        },
        devio: {
          primary: "#0052FF",
          secondary: "#00D4FF",
          accent: "#FF3B57",
          electric: "#00D4FF",
        },
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-base": "linear-gradient(135deg, #0052FF 0%, #00D4FF 100%)",
        "gradient-electric":
          "linear-gradient(135deg, #67E8F9 0%, #00D4FF 50%, #0052FF 100%)",
        "gradient-ue5":
          "linear-gradient(135deg, #000000 0%, #00001a 40%, #000033 70%, #000066 100%)",
        "gradient-hero":
          "radial-gradient(ellipse at top, #000033 0%, #000011 50%, #000000 100%)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "slide-up": "slideUp 0.5s ease-out",
        float: "float 6s ease-in-out infinite",
        scan: "scan 8s linear infinite",
        "glow-pulse": "glowPulse 3s ease-in-out infinite",
        "grid-scroll": "gridScroll 20s linear infinite",
        "text-shimmer": "textShimmer 3s ease-in-out infinite",
        flicker: "flicker 4s linear infinite",
      },
      keyframes: {
        slideUp: {
          "0%": { transform: "translateY(20px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },
        glowPulse: {
          "0%, 100%": {
            boxShadow:
              "0 0 20px rgba(0, 212, 255, 0.36), 0 0 40px rgba(0, 82, 255, 0.2)",
          },
          "50%": {
            boxShadow:
              "0 0 40px rgba(0, 212, 255, 0.72), 0 0 80px rgba(0, 82, 255, 0.36)",
          },
        },
        gridScroll: {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "60px 60px" },
        },
        textShimmer: {
          "0%, 100%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
        },
        flicker: {
          "0%, 95%, 100%": { opacity: "1" },
          "96%": { opacity: "0.8" },
          "97%": { opacity: "1" },
          "98%": { opacity: "0.6" },
          "99%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
