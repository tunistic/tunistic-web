import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import svelteParser from "svelte-eslint-parser";
import tseslint from "typescript-eslint";

// Type-aware rules need a TypeScript program. This repository is Javascript and Svelte,
// so they are scoped to the files the program can actually type: TypeScript sources and
// Svelte components (whose scripts are type checked as part of the component). Plain .mjs
// scripts use the non-type-aware preset.
const typedFiles = ["**/*.ts", "**/*.tsx", "**/*.svelte"];

export default tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**", ".netlify/**", "package-lock.json"],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: typedFiles,
  })),

  ...svelte.configs["flat/recommended"],
  ...svelte.configs["flat/prettier"],

  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".svelte"],
      },
    },
  },

  {
    files: ["**/*.svelte"],
    languageOptions: {
      parser: svelteParser,
      parserOptions: {
        parser: tseslint.parser,
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".svelte"],
      },
    },
  },
);
