// Збірка застосунку в один HTML: node app/build.mjs [вихідний_файл]
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.resolve(process.argv[2] || path.join(here, "..", "..", "subit-tmg", "subit-tmg-viz-v0.5.html"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tmg-build-")), js = path.join(tmp, "app.js");
execFileSync("npx", ["--yes", "esbuild@0.24.2", path.join(here, "main.mjs"), "--bundle", "--minify", "--format=iife", "--target=es2020", `--outfile=${js}`], { stdio: "inherit" });
const code = fs.readFileSync(js, "utf8").replace(/<\/script/gi, "<\\/script");
const html = fs.readFileSync(path.join(here, "template.html"), "utf8").replace("/*__APP__*/", () => code);
fs.writeFileSync(out, html);
console.log(`OK ${out} (${(html.length / 1024).toFixed(1)} КБ)`);
