import { readFileSync } from "node:fs";
import { build } from "esbuild";

// Workspace packages ship TypeScript source, so they are bundled in.
// Everything from npm stays external and is resolved from node_modules.
const { dependencies } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const external = Object.keys(dependencies)
  .filter((name) => !name.startsWith("@careerpilot/"))
  .flatMap((name) => [name, `${name}/*`]);

await build({
  entryPoints: { server: "src/server.ts", seed: "src/seed/index.ts" },
  outdir: "dist",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  external,
});
