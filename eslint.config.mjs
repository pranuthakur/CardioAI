import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "**/.pytest_cache/**",
    "**/.pytest-tmp-*/**",
    "**/__pycache__/**",
    "ml/**",
    "ml_service/**",
    "tmp/**",
    "test-results/**",
    "documentation/**",
    "android/**",
    "android-shell/vendor/**",
    "android-shell/assets/**",
  ]),
]);

export default eslintConfig;
