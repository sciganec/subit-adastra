// Збірка застосунку в один HTML: node app/build.mjs [вихідний_файл]
import { execFileSync } from "node:child_process";
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
const here = path.dirname(new URL(import.meta.url).pathname);
const artifact = process.argv.includes("--artifact");
const outArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
const out = path.resolve(outArg || path.join(here, "..", "..", "subit-tmg", "subit-tmg-viz-v0.5.html"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tmg-build-")), js = path.join(tmp, "app.js");
execFileSync("npx", ["--yes", "esbuild@0.24.2", path.join(here, "main.mjs"), "--bundle", "--minify", "--format=iife", "--target=es2020", `--define:__ARTIFACT__=${artifact}`, `--outfile=${js}`], { stdio: "inherit" });
const code = fs.readFileSync(js, "utf8").replace(/<\/script/gi, "<\\/script");
let html = fs.readFileSync(path.join(here, "template.html"), "utf8").replace("/*__APP__*/", () => code);
if (artifact) {
  // Вікно артефакту саме додає <!doctype>, <head>, <body>: лишаємо вміст, назву, мета й стилі.
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1].replace(";padding-top:var(--safe-t)", "").replace(/<meta[^>]*>/g, "");
  const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
  const gutter = "header,.bar,#panel,#banner{padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}";
  html = `<title>SUBIT-TMG</title>
<meta name="claude:search" content="Інтерактивна візуалізація музичної геометрії: 24 тризвуки на торі 64×64, перетворення PLR (Tonnetz), подвійна метрика, 44 тропи Гауера. Можна обертати тор, вибирати акорди, відтворювати траєкторії у різних строях. Темна тема, схожа на наукову візуалізацію.">
<meta name="claude:viewport-fit-sides" content="cover">
<style>${css}\n${gutter}</style>
${body}`;
}
fs.writeFileSync(out, html);
console.log(`OK ${out} (${(html.length / 1024).toFixed(1)} КБ)`);
