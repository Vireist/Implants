#!/usr/bin/env node
// node tools/migrate.mjs — переводит implants/*.md на source/vendor/legality и чистит теги
import { readFileSync, writeFileSync, readdirSync, renameSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const yaml = require("../vendor/js-yaml.min.js");
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIR = join(ROOT, "implants");

const TABLE = {
    eye_god_i: ["mass", "raggs_tek", "licensed", ["eye_god", "litera", "backup", "vision", "smoothing"]],
    reflex_accelerator: ["mass", "raggs_tek", "licensed", ["reflex"]],
    emotional_damper: ["mass", "raggs_tek", "licensed", ["damper"]],
    neuro_link: ["corporate", "info_potok", "licensed", ["net"]],
    memory_module: ["mass", "raggs_tek", "licensed", ["memory"]],
    synth_heart: ["corporate", "agro_gen", "licensed", ["endurance"]],
    filter_lungs: ["mass", "agro_gen", "licensed", ["filter"]],
    adrenal_injector: ["mass", "agro_gen", "licensed", ["stim"]],
    ghost_arm: ["scrap", "ripperdoc", "gray", ["prosthetic"]],
    arm_reinforced: ["mass", "ural_kinetics", "licensed", ["prosthetic", "strength", "industrial"]],
    arm_blade: ["scrap", "ripperdoc", "forbidden", ["prosthetic", "weapon", "blade"]],
    leg_anchor: ["corporate", "ural_kinetics", "licensed", ["prosthetic", "magnet"]],
    torso_plates: ["mass", "ural_kinetics", "licensed", ["subdermal"]],
    torso_skeleton: ["corporate", "ural_kinetics", "licensed", ["endurance"]],
    id_chip: ["mass", "gos_cifra", "licensed", ["id", "geo", "mandatory", "subdermal"]],
    cosmetic_glow: ["mass", "agro_gen", "licensed", ["glow", "subculture", "subdermal"]],
    spine_exo: ["corporate", "ural_kinetics", "licensed", ["exo", "strength", "industrial"]],
    ears_audio: ["mass", "info_potok", "licensed", ["audio", "radio"]],
    throat_voice: ["mass", "info_potok", "licensed", ["voice", "crypto"]],
    teeth_tungsten: ["scrap", "ripperdoc", "gray", ["weapon"]],
    power_isotope_dirty: ["scrap", "ripperdoc", "gray", []],
    skin_chameleon: ["corporate", "agro_gen", "licensed", ["stealth", "subdermal"]],
    barrier_chelate: ["mass", "agro_gen", "licensed", ["filter", "antirad"]]
};

let migrated = 0, skipped = 0;
for (const file of readdirSync(DIR).filter(f => f.endsWith(".md"))) {
    const path = join(DIR, file);
    const text = readFileSync(path, "utf8");
    const m = text.trim().match(/^---\s*(json|yaml|yml)?\s*\n?([\s\S]*?)\s*---\s*([\s\S]*)$/i);
    if (!m) { console.warn("SKIP (нет frontmatter):", file); skipped++; continue; }
    const im = yaml.load(m[2]);
    const desc = (m[3] || "").trim();
    if (im.source && im.vendor && im.legality) { console.log("уже новый формат:", file); skipped++; continue; }
    const t = TABLE[im.id];
    if (!t) { console.warn("НЕТ В ТАБЛИЦЕ:", im.id, "— правь вручную"); skipped++; continue; }
    delete im.quality;
    im.source = t[0]; im.vendor = t[1]; im.legality = t[2]; im.tags = t[3];
    const order = ["id", "name", "category", "source", "vendor", "legality", "cost", "maintenance", "subscription",
        "slots", "extraOccupies", "neuralLoad", "capacityBonus", "energy", "tags", "conflicts", "requires", "maxInstallations"];
    const ordered = {};
    for (const k of order) if (im[k] !== undefined) ordered[k] = im[k];
    for (const k of Object.keys(im)) if (!(k in ordered)) ordered[k] = im[k];
    let target = path;
    if (basename(file, ".md") !== im.id) {
        target = join(DIR, im.id + ".md");
        if (existsSync(target)) { console.warn("конфликт имени:", target); skipped++; continue; }
        renameSync(path, target);
        console.log("переименован:", file, "->", im.id + ".md");
    }
    writeFileSync(target, "---\n" + yaml.dump(ordered, { lineWidth: 110, noRefs: true }) + "---\n\n" + desc + "\n");
    migrated++;
    console.log("мигрирован:", im.id);
}
console.log(`\nГотово: ${migrated} мигрировано, ${skipped} пропущено. Дальше: node tools/build.mjs`);