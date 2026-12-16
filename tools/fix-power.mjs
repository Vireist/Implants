#!/usr/bin/env node
// node tools/fix-power.mjs — приводит питание к модели «источник = имплант». Идемпотентно.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const yaml = require("../vendor/js-yaml.min.js");
const DIR = join(fileURLToPath(new URL("..", import.meta.url)), "implants");
const RISKS = ["none", "low", "medium", "high"];
const KINDS = ["battery", "isotope"];
const LEGACY = { clean: ["Чистая заводская ячейка", "low"], dirty: ["Грязная кустарная ячейка", "high"] };

let fixed = 0;
for (const file of readdirSync(DIR).filter(f => f.endsWith(".md"))) {
    const path = join(DIR, file);
    const text = readFileSync(path, "utf8");
    const m = text.trim().match(/^---\s*(json|yaml|yml)?\s*\n?([\s\S]*?)\s*---\s*([\s\S]*)$/i);
    if (!m) { console.warn("SKIP:", file); continue; }
    const im = yaml.load(m[2]);
    const desc = (m[3] || "").trim();
    const before = JSON.stringify({ energy: im.energy, power: im.power });
    const e = im.energy || {};
    let type = e.type === "isotope_clean" || e.type === "isotope_dirty" ? "isotope" : (e.type || "none");
    let risk = RISKS.includes(e.risk) ? e.risk : (e.type === "isotope_dirty" ? "high" : e.type === "isotope_clean" ? "low" : "none");

    let pw = im.power?.provides ? { ...im.power } : null;
    if (!pw && im.category === "power" && KINDS.includes(type)) { pw = { provides: type, capacity: 2, cell: e.cell }; }
    if (pw) {
        const kind = KINDS.includes(pw.provides) ? pw.provides : "battery";
        const legacy = LEGACY[pw.cell];
        const cell = legacy ? legacy[0] : String(pw.cell || "").trim();
        im.power = { provides: kind, capacity: Math.max(1, Math.round(Number(pw.capacity) || 1)) };
        if (kind === "isotope" && cell) im.power.cell = cell;
        if (legacy && !RISKS.includes(e.risk)) risk = legacy[1];
        im.energy = { type: "none", risk };
    } else {
        delete im.power;
        im.energy = { type: KINDS.includes(type) || type === "bioelectric" ? type : "none", risk };
    }
    if (JSON.stringify({ energy: im.energy, power: im.power }) === before) continue;
    writeFileSync(path, "---\n" + yaml.dump(im, { lineWidth: 110, noRefs: true }) + "---\n\n" + desc + "\n");
    console.log("power:", im.id, "->", JSON.stringify({ energy: im.energy, power: im.power }));
    fixed++;
}
console.log(`Готово: ${fixed} файлов обновлено. Дальше: node tools/build.mjs`);