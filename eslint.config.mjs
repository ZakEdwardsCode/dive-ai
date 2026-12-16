import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".open-next/**",
    "freebuff-sites-build/**",
    ".wrangler/**",
    "freebuff.open-next.config.ts",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // Dive intentionally mutates Three.js materials and shared clock refs inside
    // animation frames, and syncs a few state mirrors from effects. The React
    // Compiler lint rules flag those established patterns as errors.
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
    },
  },
]);
