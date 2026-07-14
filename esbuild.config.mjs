import esbuild from "esbuild";
import process from "process";
import fs from "fs";

const prod = process.argv[2] === "production";
// Distributable output: the attachment-buttons/ folder can be copied into
// any vault's .obsidian/plugins/ as-is. Deploying to a vault (including
// test-vault/) is a separate copy step, not part of the build.
const outdir = "attachment-buttons";

fs.mkdirSync(outdir, { recursive: true });
fs.copyFileSync("manifest.json", `${outdir}/manifest.json`);
fs.copyFileSync("styles.css", `${outdir}/styles.css`);

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
  ],
  format: "cjs",
  target: "es2018",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: `${outdir}/main.js`,
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
