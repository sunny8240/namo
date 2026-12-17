import ts from "typescript-eslint";
export default [
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["**/node_modules/**", "**/android/**"],
    languageOptions: { parser: ts.parser },
    rules: {
      "no-unreachable": "error",
      "no-debugger": "error",
      "no-duplicate-case": "error",
      "no-constant-condition": "error",
    },
  },
];
