/**
 * Sert la version optimisée du site (après `npm run build`), sans Docker.
 *
 * Avec `output: "standalone"`, Next.js produit un serveur autonome dans
 * .next/standalone, mais n'y copie pas les fichiers statiques : on les copie
 * ici, puis on démarre ce serveur (bien plus rapide que `npm run dev`).
 *
 * Port : variable PORT (3000 par défaut).
 */

import { cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone");
const server = join(standalone, "server.js");

if (!existsSync(server)) {
  console.error("Version optimisée introuvable : lance d'abord « npm run build ».");
  process.exit(1);
}

cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), { recursive: true });
if (existsSync(join(root, "public"))) {
  cpSync(join(root, "public"), join(standalone, "public"), { recursive: true });
}

process.env.PORT ??= "3000";
process.env.HOSTNAME ??= "0.0.0.0";
console.log(`Orea : site optimisé sur http://localhost:${process.env.PORT}`);
await import(pathToFileURL(server).href);
