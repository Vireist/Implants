#!/usr/bin/env node
// node tools/fix-energy.mjs — питание -> isotope + свободная подпись ячейки + риск. Идемпотентно.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const yaml = require("../vendor/js-yaml.min.js");
const DIR = join(fileURLToPath(new URL("..", import.meta.url)), "implants");
const RISKS = ["none", "low", "medium", "high"];
const LEGACY = { clean: ["Чистая заводская ячейка", "low"], dirty: ["Грязная кустарная ячейка", "high"] };

let fixed = 0;
for (const file of readdirSync(DIR).filter(f => f.endsWith(".md"))) {
    const path = join(DIR, file);
    const text = readFileSync(path, "utf8");
    const m = text.trim().match(/^---\s*(json|yaml|yml)?\s*\n?([\s\S]*?)\s*---\s*([\s\S]*)$/i);
    if (!m) { console.warn("SKIP:", file); continue; }
    const im = yaml.load(m[2]);
    const desc = (m[3] || "").trim();
    const e = im.energy || {};
    let next = null;
    if (e.type === "isotope_clean" || e.type === "isotope_dirty") {
        const [cell, risk] = e.type === "isotope_dirty" ? LEGACY.dirty : LEGACY.clean;
        next = { type: "isotope", risk, cell };
    } else if (e.type === "isotope") {
        const legacy = LEGACY[e.cell];
        const cell = legacy ? legacy[0] : String(e.cell || "").trim();
        const risk = RISKS.includes(e.risk) ? e.risk : (legacy ? legacy[1] : "low");
        next = { type: "isotope", risk };
        if (cell) next.cell = cell;
        if (JSON.stringify(next) === JSON.stringify(e)) continue;
    } else continue;
    im.energy = next;
    writeFileSync(path, "---\n" + yaml.dump(im, { lineWidth: 110, noRefs: true }) + "---\n\n" + desc + "\n");
    console.log("energy:", im.id, "->", JSON.stringify(next));
    fixed++;
}
console.log(`Готово: ${fixed} файлов обновлено. Дальше: node tools/build.mjs`);