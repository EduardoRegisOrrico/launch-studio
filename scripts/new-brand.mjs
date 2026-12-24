#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { ROOT as root } from "./lib/studio.mjs";

const [, , rawSlug, displayNameArg, primaryHex = "#6366f1", mode = "dark"] =
  process.argv;

if (!rawSlug) {
  console.error(
    'Usage: pnpm new:brand <project-slug> "<Display Name>" [#primaryHex] [light|dark]',
  );
  process.exit(1);
}

if (!/^#[0-9a-f]{6}$/i.test(primaryHex)) {
  console.error(`The color must look like #6366f1, got "${primaryHex}".`);
  process.exit(1);
}

const slug = rawSlug.toLowerCase().replace(/[^a-z0-9-]/g, "-");
// Code names cannot start with a digit ("37things").
const camel = slug.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase()).replace(/^(?=\d)/, "_");
const displayName =
  displayNameArg ??
  slug
    .split("-")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");

const brandFile = path.join(root, "src", "brands", `${slug}.ts`);
const assetsDir = path.join(root, "public", "brands", slug);

if (fs.existsSync(brandFile)) {
  console.error(`Brand already exists: ${brandFile}`);
  process.exit(1);
}

fs.mkdirSync(assetsDir, { recursive: true });
const isDark = mode !== "light";

const content = `import { FONTS } from "../kit/fonts";
import type { BrandTokens } from "../kit/types";

export const ${camel}Brand: BrandTokens = {
  id: "${slug}",
  name: ${JSON.stringify(displayName)},
  url: "${slug}.com",
  mode: "${isDark ? "dark" : "light"}",
  // Drop a logo in public/brands/${slug}/logo.png and uncomment:
  // logoPath: "brands/${slug}/logo.png",
  // Logo with the name written out (outros use it; aspectRatio = width / height):
  // wordmark: { path: "brands/${slug}/wordmark.png", aspectRatio: 5 },
  colors: {
    primary: "${primaryHex}",
    primaryAccent: "${primaryHex}",
    secondary: "${isDark ? "#1e293b" : "#334155"}",
    background: "${isDark ? "#090b10" : "#ffffff"}",
    surface: "${isDark ? "#111520" : "#ffffff"}",
    surfaceSubtle: "${isDark ? "#171c2b" : "#f8fafc"}",
    textPrimary: "${isDark ? "#f8fafc" : "#111827"}",
    textSecondary: "${isDark ? "#94a3b8" : "#6b7280"}",
    border: "${isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(15, 23, 42, 0.08)"}",
    success: "#22c55e",
    warning: "#f59e0b",
    danger: "#ef4444",
  },
  fonts: {
    display: FONTS.spaceGrotesk,
    body: FONTS.inter,
    mono: FONTS.mono,
  },
};
`;

fs.writeFileSync(brandFile, content, "utf8");
console.log(`Created brand preset: ${brandFile}`);
console.log(`Brand assets folder:  ${assetsDir}`);
