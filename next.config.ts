import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

const directives = [
  "default-src 'self'",
  // Next.js injecte des scripts d'hydratation en ligne ; passer à un nonce avant un pilote (docs/SECURITE.md).
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];
const csp = [...directives, "frame-ancestors 'self'" /* aperçu du chat dans la console */].join("; ");
// Chat ouvert par le bouton collé sur le site d'une entreprise (/c/<slug>/widget.js) : affichable dans n'importe quel site.
const embedCsp = [...directives, "frame-ancestors *"].join("; ");
const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
];

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "pg"],
  outputFileTracingIncludes: { "/**": ["./supabase/migrations/*.sql"] },
  poweredByHeader: false,
  // Machine à mémoire limitée (Codespaces, petit serveur) : compilation plus économe. SKIP_BUILD_TYPECHECK laisse la vérification des types aux contrôles GitHub.
  experimental: { webpackMemoryOptimizations: true },
  typescript: { ignoreBuildErrors: process.env.SKIP_BUILD_TYPECHECK === "true" },
  // Bootstrap 5.3 s'appuie sur des tournures de Sass dépréciées : on ne les répète pas à chaque compilation.
  sassOptions: { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "if-function"] },
  agentRules: false,
  outputFileTracingRoot: process.cwd(),
  async headers() {
    return [
      {
        source: "/(.*)",
        missing: [{ type: "query", key: "integre" }],
        headers: [{ key: "Content-Security-Policy", value: csp }, { key: "X-Frame-Options", value: "SAMEORIGIN" }, ...common],
      },
      {
        source: "/c/:slug",
        has: [{ type: "query", key: "integre", value: "1" }],
        headers: [{ key: "Content-Security-Policy", value: embedCsp }, ...common],
      },
    ];
  },
};

export default config;
