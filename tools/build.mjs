#!/usr/bin/env node
// implants/*.md + config/* -> data/*, schema/*, llms.txt. Запуск: node tools/build.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const yaml = require("../vendor/js-yaml.min.js");
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const readJSON = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const writeJSON = (p, v) => writeFileSync(join(ROOT, p), JSON.stringify(v, null, 2) + "\n");

const errors = [], warnings = [];
const err = (f, m) => errors.push(`${f}: ${m}`);
const warn = (f, m) => warnings.push(`${f}: ${m}`);

const categories = readJSON("config/categories.json");
const slots = readJSON("config/slots.json");
const sources = readJSON("config/sources.json");
const vendors = readJSON("config/vendors.json");
const legality = readJSON("config/legality.json");
const tagsReg = readJSON("config/tags.json");
const presets = readJSON("config/availability.json").presets || [];
const rules = readJSON("config/rules.json").rules || [];

const sets = {
    categories: new Set(categories.map((x) => x.id)),
    slots: new Set(slots.map((x) => x.id)),
    sources: new Set(sources.map((x) => x.id)),
    vendors: new Set(vendors.map((x) => x.id)),
    legality: new Set(legality.map((x) => x.id)),
    tags: new Set(tagsReg.tags.map((x) => x.id)),
};
const ENERGY_TYPES = ["none", "battery", "bioelectric", "isotope"];
const POWER_KINDS = ["battery", "isotope"];
const ENERGY_RISKS = ["none", "low", "medium", "high"];
const ATTRS = ["logic", "willpower", "budget"];
const AXES = { sources: sets.sources, vendors: sets.vendors, categories: sets.categories,
    slots: sets.slots, legality: sets.legality, tags: sets.tags };

function parseMD(text) {
    const m = text.trim().match(/^---\s*(json|yaml|yml)?\s*\n?([\s\S]*?)\s*---\s*([\s\S]*)$/i);
    if (!m) throw new Error("нет frontmatter --- ... ---");
    const parsed = (m[1] || "yaml").toLowerCase() === "json" ? JSON.parse(m[2]) : yaml.load(m[2]);
    parsed.description = (m[3] || "").trim();
    return parsed;
}

const files = readdirSync(join(ROOT, "implants")).filter((f) => f.endsWith(".md")).sort();
const implants = [];
for (const file of files) {
    const f = `implants/${file}`;
    let im;
    try { im = parseMD(readFileSync(join(ROOT, f), "utf8")); }
    catch (e) { err(f, e.message); continue; }

    for (const k of ["id", "name", "category", "source", "vendor", "legality", "cost", "slots", "neuralLoad", "energy", "tags"])
        if (im[k] === undefined) err(f, `нет обязательного поля ${k}`);
    if (im.id !== basename(file, ".md")) err(f, `id "${im.id}" не совпадает с именем файла`);
    if ("quality" in im) err(f, "устаревшее поле quality: используй source + vendor");

    for (const [field, set] of [["category", sets.categories], ["source", sets.sources],
        ["vendor", sets.vendors], ["legality", sets.legality]])
        if (im[field] !== undefined && !set.has(im[field])) err(f, `неизвестный ${field}: ${im[field]}`);

    for (const k of ["cost", "maintenance", "neuralLoad", "capacityBonus"])
        if (im[k] !== undefined && (!Number.isInteger(im[k]) || im[k] < 0)) err(f, `${k}: целое ≥ 0`);
    if (im.maxInstallations !== undefined && (!Number.isInteger(im.maxInstallations) || im.maxInstallations < 1))
        err(f, "maxInstallations: целое ≥ 1");
    if (im.subscription !== undefined && typeof im.subscription !== "boolean") err(f, "subscription: boolean");

    if (!Array.isArray(im.slots) || !im.slots.length) err(f, "slots: непустой массив");
    else im.slots.forEach((s) => { if (!sets.slots.has(s)) err(f, `неизвестный слот ${s}`); });
    (im.extraOccupies || []).forEach((s) => { if (!sets.slots.has(s)) err(f, `extraOccupies: слот ${s}`); });

    if (im.energy?.type === "isotope_clean" || im.energy?.type === "isotope_dirty") {
        const dirty = im.energy.type === "isotope_dirty";
        im.energy = { type: "isotope", risk: dirty ? "high" : "low", cell: dirty ? "Грязная кустарная ячейка" : "Чистая заводская ячейка" };
        warn(f, "energy: устаревший тип приведён к isotope (запусти tools/fix-energy.mjs)");
    }
    if (im.energy?.type === "isotope") {
        const legacy = { clean: ["Чистая заводская ячейка", "low"], dirty: ["Грязная кустарная ячейка", "high"] }[im.energy.cell];
        if (legacy) { im.energy.cell = legacy[0]; if (!ENERGY_RISKS.includes(im.energy.risk)) im.energy.risk = legacy[1]; }
        if (im.energy.cell !== undefined && typeof im.energy.cell !== "string") err(f, "energy.cell: строка-подпись ячейки");
        if (im.energy.cell !== undefined) im.energy.cell = im.energy.cell.trim();
        if (!im.energy.cell) delete im.energy.cell;
        if (!ENERGY_RISKS.includes(im.energy.risk)) im.energy.risk = "low";
    }
    if (im.energy?.type === "isotope_clean" || im.energy?.type === "isotope_dirty") {
        const dirty = im.energy.type === "isotope_dirty";
        im.energy = { type: im.category === "power" ? "none" : "isotope", risk: dirty ? "high" : "low" };
        if (im.category === "power") im.power = Object.assign({ provides: "isotope", capacity: 2 }, im.power || {});
        warn(f, "energy: устаревший тип приведён к модели источник/потребитель (запусти tools/fix-power.mjs)");
    }
    if (im.category === "power" && !im.power?.provides && POWER_KINDS.includes(im.energy?.type)) {
        im.power = { provides: im.energy.type, capacity: 2 };
        im.energy = { type: "none", risk: im.energy.risk || "low" };
        warn(f, "power: источник определён по категории, добавь поле power явно");
    }
    if (im.power?.provides) {
        if (!POWER_KINDS.includes(im.power.provides)) err(f, "power.provides: battery или isotope");
        const cap = Math.round(Number(im.power.capacity));
        if (!Number.isInteger(cap) || cap < 1) err(f, "power.capacity: целое ≥ 1");
        im.power.capacity = cap;
        if (im.power.cell !== undefined) {
            if (typeof im.power.cell !== "string") err(f, "power.cell: строка-подпись ячейки");
            else { im.power.cell = im.power.cell.trim(); if (!im.power.cell) delete im.power.cell; }
        }
        if (im.power.provides !== "isotope") delete im.power.cell;
        if (im.energy?.type !== "none") { im.energy.type = "none"; warn(f, "источник не может требовать питания — energy.type = none"); }
    }
    if (!im.energy || !ENERGY_TYPES.includes(im.energy.type) || !ENERGY_RISKS.includes(im.energy.risk))
        err(f, "energy: неизвестные type/risk");
    if (!Array.isArray(im.tags)) err(f, "tags: массив");
    else im.tags.forEach((t) => { if (!sets.tags.has(t)) err(f, `тег вне реестра: ${t}`); });

    for (const grp of ["conflicts", "requires"]) {
        const g = im[grp] || {};
        (g.tags || []).forEach((t) => { if (!sets.tags.has(t)) err(f, `${grp}.tags: тег ${t}`); });
        [...(g.slots || []), ...(g.freeSlots || [])].forEach((s) => { if (!sets.slots.has(s)) err(f, `${grp}: слот ${s}`); });
        Object.keys(g.attributes || {}).forEach((a) => { if (!ATTRS.includes(a)) err(f, `${grp}.attributes: ${a}`); });
    }
    if (!im.description) warn(f, "пустое описание");
    implants.push(im);
}

const implantIds = new Set();
for (const im of implants) {
    if (implantIds.has(im.id)) err(im.id, "дубликат id");
    implantIds.add(im.id);
}
for (const im of implants)
    for (const grp of ["conflicts", "requires"])
        (im[grp]?.ids || []).forEach((id) => { if (!implantIds.has(id)) err(im.id, `${grp}.ids: неизвестный имплант ${id}`); });

const presetIds = new Set();
for (const p of presets) {
    const f = `availability:${p.id}`;
    if (presetIds.has(p.id)) err(f, "дубликат пресета");
    presetIds.add(p.id);
    for (const side of ["allow", "deny"])
        for (const [axis, val] of Object.entries(p[side] || {})) {
            if (axis === "ids") val.forEach((i) => { if (!implantIds.has(i)) err(f, `${side}.ids: ${i}`); });
            else if (axis === "maxCost") { if (!Number.isInteger(val) || val < 0) err(f, "maxCost: целое ≥ 0"); }
            else if (AXES[axis]) val.forEach((v) => { if (!AXES[axis].has(v)) err(f, `${side}.${axis}: ${v}`); });
            else err(f, `неизвестная ось ${axis}`);
        }
}

(function walk(node, f) {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, f));
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
        if (k === "tags" && Array.isArray(v)) v.forEach((t) => { if (!sets.tags.has(t)) err(f, `тег ${t}`); });
        else if (k === "ids" && Array.isArray(v)) v.forEach((i) => { if (!implantIds.has(i)) err(f, `имплант ${i}`); });
        else if ((k === "installed" || k === "notInstalled") && typeof v === "string") { if (!implantIds.has(v)) err(f, `имплант ${v}`); }
        else if (k === "source" && typeof v === "string") { if (!sets.sources.has(v)) err(f, `source ${v}`); }
        else if (k === "legality" && typeof v === "string") { if (!sets.legality.has(v)) err(f, `legality ${v}`); }
        else if (k === "energyType" && !ENERGY_TYPES.includes(v)) err(f, `energyType ${v}`);
        else if (k === "quality") err(f, "устаревшее поле quality в правилах");
        else walk(v, f);
    }
})(rules, "config/rules.json");

if (errors.length) {
    console.error(`ОШИБКИ (${errors.length}):\n` + errors.join("\n"));
    process.exit(1);
}
warnings.forEach((w) => console.warn("WARN " + w));

const label = (arr, id) => arr.find((x) => x.id === id)?.name || id;
const enriched = implants.map((im) => ({ ...im, labels: {
        category: label(categories, im.category), source: label(sources, im.source),
        vendor: label(vendors, im.vendor), legality: label(legality, im.legality),
        tags: (im.tags || []).map((t) => label(tagsReg.tags, t)),
    } }));

mkdirSync(join(ROOT, "data"), { recursive: true });
mkdirSync(join(ROOT, "schema"), { recursive: true });
writeJSON("data/manifest.json", { implants: files.map((f) => `implants/${f}`) });
writeJSON("data/implants.json", {
    schema: "isotope-implants", version: 2, generatedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || null,
    registries: { categories, slots, sources, vendors, legality, tags: tagsReg, availabilityPresets: presets },
    implants: enriched,
});
writeFileSync(join(ROOT, "data/implants.jsonl"), enriched.map((i) => JSON.stringify(i)).join("\n") + "\n");

const en = s => [...s];
const tagEnum = { enum: en(sets.tags) };
const slotEnum = { enum: en(sets.slots) };
const idList = { type: "array", items: { type: "string" } };
const tagList = { type: "array", items: tagEnum };
const slotList = { type: "array", items: slotEnum };
const condition = { type: "object", additionalProperties: false, minProperties: 1,
    properties: { gt: { type: "number" }, gte: { type: "number" }, lt: { type: "number" },
        lte: { type: "number" }, eq: { type: "number" } } };
const axis = (extra = {}) => ({ type: "object", additionalProperties: false, properties: {
        sources: { type: "array", items: { enum: en(sets.sources) } },
        vendors: { type: "array", items: { enum: en(sets.vendors) } },
        categories: { type: "array", items: { enum: en(sets.categories) } },
        slots: slotList,
        legality: { type: "array", items: { enum: en(sets.legality) } },
        tags: tagList, ids: idList, ...extra } });

writeJSON("schema/implant.schema.json", {
    $schema: "https://json-schema.org/draft/2020-12/schema", title: "Isotope Implant",
    type: "object", additionalProperties: false,
    required: ["id", "name", "category", "source", "vendor", "legality", "cost", "slots", "neuralLoad", "energy", "tags"],
    properties: {
        id: { type: "string", pattern: "^[a-z0-9_]+$" }, name: { type: "string" },
        category: { enum: en(sets.categories) }, source: { enum: en(sets.sources) },
        vendor: { enum: en(sets.vendors) }, legality: { enum: en(sets.legality) },
        cost: { type: "integer", minimum: 0 }, maintenance: { type: "integer", minimum: 0 },
        subscription: { type: "boolean" },
        slots: { type: "array", minItems: 1, items: slotEnum },
        extraOccupies: slotList,
        neuralLoad: { type: "integer", minimum: 0 },
        capacityBonus: { type: "integer" },
        energy: { type: "object", additionalProperties: false, required: ["type", "risk"],
            description: "Что изделие требует: none — ничего, battery/isotope — внешний источник-имплант, bioelectric — тело носителя",
            properties: { type: { enum: ENERGY_TYPES }, risk: { enum: ENERGY_RISKS } } },
        power: { type: "object", additionalProperties: false, required: ["provides", "capacity"],
            description: "Только у источников питания: батарея или изотопная ячейка как отдельный имплант",
            properties: { provides: { enum: POWER_KINDS }, capacity: { type: "integer", minimum: 1 },
                cell: { type: "string", description: "Произвольная подпись изотопной ячейки; правится игроком в сборке" } },
            if: { properties: { provides: { const: "battery" } }, required: ["provides"] },
            then: { not: { required: ["cell"] } } },
        tags: tagList,
        maxInstallations: { type: "integer", minimum: 1 },
        conflicts: { type: "object", additionalProperties: false,
            properties: { ids: idList, tags: tagList, slots: slotList } },
        requires: { type: "object", additionalProperties: false,
            properties: { ids: idList, tags: tagList, freeSlots: slotList,
                attributes: { type: "object", additionalProperties: false,
                    properties: Object.fromEntries(ATTRS.map(a => [a, condition])) } } },
        description: { type: "string" },
        labels: { type: "object" },
        homebrew: { type: "boolean", description: "Локальный имплант мастера, не из репозитория" }
    },
    allOf: [{
        if: { required: ["power"] },
        then: { properties: { energy: { properties: { type: { const: "none" } } } } }
    }]
});

writeJSON("schema/character.schema.json", {
    $schema: "https://json-schema.org/draft/2020-12/schema", title: "Isotope Character / Build",
    type: "object", additionalProperties: false, required: ["character"],
    properties: {
        schema: { type: "string" }, version: { type: "integer" },
        type: { enum: ["build", "character", "homebrew", "presets"] },
        character: { type: "object", additionalProperties: false, required: ["name"], properties: {
                name: { type: "string", minLength: 1 }, logic: { type: "integer", minimum: 0 },
                willpower: { type: "integer", minimum: 0 }, budget: { type: "integer", minimum: 0 } } },
        availability: { type: "object", additionalProperties: false, properties: {
                presets: { type: "array", items: { type: "string" } },
                allow: axis({ maxCost: { type: "integer", minimum: 0 } }), deny: axis() } },
        installed: { type: "array", items: { type: "object", additionalProperties: false,
                required: ["slot", "implant"], properties: {
                    slot: slotEnum, implant: { type: "string" }, locked: { type: "boolean" },
                    cell: { type: "string", description: "Подпись изотопной ячейки в этой установке" },
                    cellRisk: { enum: ENERGY_RISKS } } } },
        homebrew: { type: "array", items: { $ref: "implant.schema.json" } },
        presets: { type: "array", items: { type: "object", additionalProperties: false,
                required: ["id", "name"], properties: {
                    id: { type: "string" }, name: { type: "string" }, desc: { type: "string" },
                    allow: axis({ maxCost: { type: "integer", minimum: 0 } }), deny: axis() } } }
    }
});

const RAW = "https://raw.githubusercontent.com/Vireist/Implants/main";
writeFileSync(join(ROOT, "llms.txt"),
    `# Изотопный Ярус — импланты (машиночитаемые данные)
Сеттинг: киберпанк, Россия, 2054. Источник истины: implants/*.md (YAML frontmatter).
Полный дамп (импланты + все реестры + пресеты): ${RAW}/data/implants.json
Построчно (JSONL): ${RAW}/data/implants.jsonl
JSON Schema: ${RAW}/schema/implant.schema.json и ${RAW}/schema/character.schema.json
Ключевые поля: source (канал доступа: scrap|mass|corporate|state|military|orbital),
vendor (производитель или канал сбыта), legality (licensed|gray|forbidden),
power{provides,capacity,cell} — только у источников питания: батарея или изотопная ячейка
ставится как отдельный имплант и кормит до capacity потребителей; источник не обязателен,
без него потребитель обесточен (предупреждение, не блокировка).
cost/maintenance в рублях, neuralLoad/capacityBonus, energy{type,risk},
tags — только смысловые, значения из реестра registries.tags.
Доступность для персонажа: schema/character.schema.json, семантика — И между осями,
ИЛИ внутри списков, deny сильнее allow, allow.ids — исключения поверх фильтров.
Имплантов: ${enriched.length}. Файлы data/ и schema/ генерируются GitHub Action, руками не править.
`);
console.log(`OK: ${enriched.length} имплантов, ${presets.length} пресетов, ${warnings.length} предупреждений`);