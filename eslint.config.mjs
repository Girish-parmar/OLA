import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// Layers (DECISIONS section 3): UI > hook > service > data access. No layer skips another,
// and a module may only import another module's services.
const crossModule = {
  regex: "^@/features/[^/]+/(?!services(/|$))",
  message: "Use the other module's service. Inside your own module use a relative path.",
};
const upAndOut = { regex: "^\\.\\./\\.\\./", message: "Do not reach outside the module with ../../ paths." };
const database = { regex: "^(@supabase/|@/lib/supabase)", message: "Only services may talk to the database." };
const services = { regex: "(^|/)services(/|$)", message: "Components use hooks, not services." };
const featureInternals = {
  regex: "^@/features/[^/]+/(?!(components|services)(/|$))",
  message: "Routes use a module's components, or its services on the server.",
};
const restrict = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });

const config = [
  { ignores: [".next/", "test-results/", "node_modules/", "supabase/.temp/", "src/lib/database.types.ts", "next-env.d.ts"] },
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  // Logs go through one place in the functions, so secrets cannot be printed by accident.
  { files: ["src/**", "supabase/functions/**"], ignores: ["supabase/functions/_shared/supabase-ports.ts"], rules: { "no-console": "error" } },
  // User text must never be put into a page as HTML.
  { files: ["src/**"], rules: { "react/no-danger": "error" } },
  { files: ["src/features/**"], rules: restrict(crossModule, upAndOut) },
  { files: ["src/features/*/components/**"], rules: restrict(crossModule, upAndOut, database, services) },
  { files: ["src/features/*/hooks/**"], rules: restrict(crossModule, upAndOut, database) },
  { files: ["src/app/**"], rules: restrict(featureInternals, database) },
];

export default config;
