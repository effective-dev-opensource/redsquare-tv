import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  globalIgnores([
    ".next/**", "out/**", "node_modules/**", "coverage/**",
    "test-results/**", "public/**", "next-env.d.ts",
  ]),
  {
    files: ["src/**/*.{ts,tsx,js,jsx,mjs}", "tests/**/*.ts", "scripts/**/*.mjs"],
    extends: [...nextVitals, ...nextTypeScript],
  },
]);
