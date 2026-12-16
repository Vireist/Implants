// Данные, питание, доступность, правила, хранилище, коды ISO2, режим мастера
export const DATA = {
    implants: {}, list: [], slots: [], slotsById: {}, categories: [], categoriesById: {},
    sources: [], sourcesById: {}, vendors: [], vendorsById: {}, legality: [], legalityById: {},
    tagGroups: [], tags: [], tagsById: {}, presets: [], rules: []
};
export const store = { characters: [], activeUid: null, homebrew: [], localPresets: [], settings: { views: [], gm: false } };
export const pending = { forgeId: null };
const KEY = "isotope.v2";
export const bus = { fn: null };
export function emit() { if (bus.fn) bus.fn(); }

export const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const esc = (v = "") => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
export const fmt = n => new Intl.NumberFormat("ru-RU").format(num(n)) + " ₽";
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));
export const byId = id => document.getElementById(id);
export const unique = a => [...new Set(a)];
export const clone = o => JSON.parse(JSON.stringify(o));
export function download(name, text, mime = "application/json") {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click(); URL.revokeObjectURL(url);
}
export async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok; }
}
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9а-яё]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "implant";

export function mdToHtml(md = "") {
    const lines = esc(md).split(/\r?\n/); let html = "", inList = false;
    const inline = t => t.replace(/\*\*(.*?)\*\*/g, "<strong>$1").replace(/\*(.*?)\*/g, "<em>$1").replace(/`(.*?)`/g, "<code>$1");
    for (const raw of lines) {
        const line = raw.trim();
        if (line.startsWith("- ")) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${inline(line.slice(2))}</li>`; continue; }
        if (inList) { html += "</ul>"; inList = false; }
        if (!line) continue;
        if (/^###\s/.test(line)) html += `<h4>${inline(line.replace(/^###\s/, ""))}</h4>`;
        else if (/^##\s/.test(line)) html += `<h3>${inline(line.replace(/^##\s/, ""))}</h3>`;
        else if (/^#\s/.test(line)) html += `<h2>${inline(line.replace(/^#\s/, ""))}</h2>`;
        else html += `<p>${inline(line)}</p>`;
    }
    if (inList) html += "</ul>";
    return html;
}

/* питание */
export const ENERGY_TYPES = ["none", "battery", "bioelectric", "isotope"];
export const ENERGY_RISKS = ["none", "low", "medium", "high"];
export const ENERGY_NAMES = { none: "Не требуется", battery: "Батарея", bioelectric: "Биоэлектрика (от тела)", isotope: "Изотопная ячейка" };
export const RISK_NAMES = { none: "Нет", low: "Низкий", medium: "Средний", high: "Высокий" };
export const POWER_KINDS = ["battery", "isotope"];
export const POWER_NAMES = { battery: "Батарея", isotope: "Изотопная ячейка" };
export const CELL_SUGGESTIONS = [
    "Чистая заводская ячейка", "Грязная кустарная ячейка", "Трофейная армейская",
    "Рев. 5-Х «Срезанный»", "Рев. 1.0 «Классика», списанная", "Самопал из свинцовых жетонов",
    "Безоблачная, вне реестра", "Контрактная ГРАД-Т", "Орбитальная, «Спектр»"
];
const LEGACY_CELL = { clean: ["Чистая заводская ячейка", "low"], dirty: ["Грязная кустарная ячейка", "high"] };
export const energyName = t => ENERGY_NAMES[t] || t || "—";
export const riskName = r => RISK_NAMES[r] || r || "—";
export const powerName = k => POWER_NAMES[k] || k || "—";
export const isSource = im => Boolean(im?.power?.provides);
export const sourceCapacity = im => Math.max(1, Math.round(num(im?.power?.capacity) || 1));
export const needsPower = im => !isSource(im) && POWER_KINDS.includes(im?.energy?.type);
export const cellLabelOf = (im, spec) => isSource(im)
    ? (String(spec?.cell ?? "").trim() || String(im.power.cell ?? "").trim() || powerName(im.power.provides)) : "";
export const effectiveRisk = (im, spec) => isSource(im) && im.power.provides === "isotope" && ENERGY_RISKS.includes(spec?.cellRisk)
    ? spec.cellRisk : (im?.energy?.risk || "none");
export const defaultSpec = im => isSource(im) && im.power.provides === "isotope"
    ? { cell: String(im.power.cell || "").trim(), cellRisk: im.energy?.risk || "low" } : null;

/* миграция старых форматов */
const LEGACY = {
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
const QUALITY_MAP = { scrap: "scrap", mass: "mass", corporate: "corporate", state: "state", military: "military" };

export function normalizeImplant(im) {
    if (!im.source || !im.vendor || !im.legality) {
        const m = LEGACY[im.id];
        if (m) { im.source = m[0]; im.vendor = m[1]; im.legality = m[2]; im.tags = [...m[3]]; }
        else {
            im.source = im.source || QUALITY_MAP[im.quality] || "mass";
            im.vendor = im.vendor || "other";
            im.legality = im.legality || ((im.tags || []).includes("forbidden") ? "forbidden" : "licensed");
            im.tags = (im.tags || []).filter(t => DATA.tagsById[t]);
        }
    }
    delete im.quality;
    im.tags = im.tags || []; im.slots = im.slots || []; im.extraOccupies = im.extraOccupies || [];
    const e = im.energy || {};
    let type = e.type === "isotope_clean" || e.type === "isotope_dirty" ? "isotope" : e.type;
    let risk = ENERGY_RISKS.includes(e.risk) ? e.risk : "none";
    if (e.type === "isotope_dirty") risk = "high";
    if (e.type === "isotope_clean") risk = "low";
    im.energy = { type: ENERGY_TYPES.includes(type) ? type : "none", risk };

    let pw = im.power && im.power.provides ? { ...im.power } : null;
    if (!pw && im.category === "power" && POWER_KINDS.includes(im.energy.type)) {
        pw = { provides: im.energy.type, capacity: 2, cell: e.cell };
        im.energy = { type: "none", risk };
    }
    if (pw) {
        const kind = POWER_KINDS.includes(pw.provides) ? pw.provides : "battery";
        const legacy = LEGACY_CELL[pw.cell];
        const label = legacy ? legacy[0] : String(pw.cell || "").trim();
        im.power = { provides: kind, capacity: Math.max(1, Math.round(num(pw.capacity) || 1)) };
        if (kind === "isotope" && label) im.power.cell = label;
        if (legacy && !ENERGY_RISKS.includes(e.risk)) im.energy.risk = legacy[1];
        im.energy.type = "none";
    } else delete im.power;

    im.cost = num(im.cost); im.maintenance = num(im.maintenance);
    im.neuralLoad = num(im.neuralLoad); im.capacityBonus = num(im.capacityBonus);
    im.subscription = Boolean(im.subscription);
    return im;
}
export function normalizeEntry(e, im) {
    const o = { slot: e.slot, implant: e.implant, locked: Boolean(e.locked || e.base) };
    if (isSource(im) && im.power.provides === "isotope") {
        const legacy = LEGACY_CELL[e.cell];
        const cell = legacy ? legacy[0] : String(e.cell || "").trim();
        if (cell) o.cell = cell;
        if (ENERGY_RISKS.includes(e.cellRisk)) o.cellRisk = e.cellRisk;
    }
    return o;
}

async function fetchJSON(p) { const r = await fetch(p, { cache: "no-store" }); if (!r.ok) throw new Error("Не загружен " + p); return r.json(); }
async function fetchText(p) { const r = await fetch(p, { cache: "no-store" }); if (!r.ok) throw new Error("Не загружен " + p); return r.text(); }
export function parseMD(text) {
    const m = text.trim().match(/^---\s*(json|yaml|yml)?\s*\n?([\s\S]*?)\s*---\s*([\s\S]*)$/i);
    if (!m) throw new Error("нет frontmatter --- ... ---");
    const parsed = (m[1] || "yaml").toLowerCase() === "json" ? JSON.parse(m[2].trim()) : window.jsyaml.load(m[2].trim());
    parsed.description = (m[3] || "").trim();
    return parsed;
}
const index = arr => Object.fromEntries(arr.map(x => [x.id, x]));

export async function loadData() {
    const [slots, categories, sources, vendors, legality, tagsCfg, availCfg, rulesCfg, manifest] = await Promise.all([
        fetchJSON("config/slots.json"), fetchJSON("config/categories.json"), fetchJSON("config/sources.json"),
        fetchJSON("config/vendors.json"), fetchJSON("config/legality.json"), fetchJSON("config/tags.json"),
        fetchJSON("config/availability.json"), fetchJSON("config/rules.json"), fetchJSON("data/manifest.json")
    ]);
    Object.assign(DATA, {
        slots, categories, sources, vendors, legality,
        tagGroups: tagsCfg.groups || [], tags: tagsCfg.tags || [],
        presets: availCfg.presets || [], rules: rulesCfg.rules || [],
        slotsById: index(slots), categoriesById: index(categories), sourcesById: index(sources),
        vendorsById: index(vendors), legalityById: index(legality), tagsById: index(tagsCfg.tags || [])
    });
    const loaded = await Promise.all((manifest.implants || []).map(async p => {
        try { return normalizeImplant(parseMD(await fetchText(p))); }
        catch (e) { console.warn("Имплант пропущен:", p, e.message); return null; }
    }));
    loaded.filter(Boolean).forEach(im => { DATA.implants[im.id] = im; });
    DATA.list = Object.values(DATA.implants).sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export const allImplants = () => [...DATA.list, ...store.homebrew];
export const getImplant = id => DATA.implants[id] || store.homebrew.find(h => h.id === id) || null;
export const isHomebrew = id => !DATA.implants[id] && store.homebrew.some(h => h.id === id);

export function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { console.warn(e); } }
export function loadStore() {
    try {
        const raw = localStorage.getItem(KEY); if (!raw) return false;
        const s = JSON.parse(raw); if (!s || !Array.isArray(s.characters)) return false;
        Object.assign(store, { characters: s.characters, activeUid: s.activeUid,
            homebrew: (s.homebrew || []).map(h => normalizeImplant({ ...h, homebrew: true })),
            localPresets: s.localPresets || [],
            settings: { views: Array.isArray(s.settings?.views) ? s.settings.views : [], gm: Boolean(s.settings?.gm) } });
        store.characters.forEach(ch => { ch.installed = (ch.installed || []).map(e => normalizeEntry(e, getImplant(e.implant))); });
        return store.characters.length > 0 || store.homebrew.length > 0;
    } catch { return false; }
}
export const activeChar = () => store.characters.find(c => c.uid === store.activeUid) || null;
export function setActive(u) { store.activeUid = u; save(); emit(); }
export const isGM = () => Boolean(store.settings.gm);
export function setGM(v) { store.settings.gm = Boolean(v); save(); emit(); }
export function newChar(fields = {}) {
    return Object.assign({ uid: uid(), name: "Новый персонаж", logic: 0, willpower: 0, budget: 0,
        availability: { presets: [], allow: {}, deny: {} }, installed: [], source: "вручную", updatedAt: Date.now() }, fields);
}
export function deleteCharacter(u) {
    const i = store.characters.findIndex(c => c.uid === u); if (i < 0) return null;
    const [snap] = store.characters.splice(i, 1);
    if (store.activeUid === u) store.activeUid = store.characters[0]?.uid || null;
    save(); emit(); return { snap, index: i };
}
export function restoreCharacter(snap, i) {
    store.characters.splice(Math.min(i, store.characters.length), 0, snap);
    store.activeUid = snap.uid; save(); emit();
}

export function seed() {
    store.characters = [
        newChar({ name: "Степан Крылов", logic: 3, willpower: 2, budget: 250000, source: "пример: клерк Неонового Пояса",
            availability: { presets: ["mid_tier"], allow: {}, deny: {} },
            installed: [{ slot: "skin", implant: "id_chip", locked: true }, { slot: "eye_left", implant: "eye_god_i" }] }),
        newChar({ name: "Гильза (Ржавая Маска)", logic: 2, willpower: 3, budget: 60000, source: "пример: нижний ярус",
            availability: { presets: ["street"], allow: {}, deny: {} },
            installed: [{ slot: "arm_left", implant: "ghost_arm" },
                { slot: "torso_core", implant: "power_isotope_dirty", cell: "Самопал из свинцовых жетонов", cellRisk: "high" }] }),
        newChar({ name: "Обходчик Артём Дёмин", logic: 2, willpower: 3, budget: 180000, source: "пример: оперсостав МВП",
            availability: { presets: ["operative"], allow: {}, deny: {} },
            installed: [{ slot: "skin", implant: "id_chip", locked: true }, { slot: "ears", implant: "ears_audio" },
                { slot: "torso_core", implant: "power_battery" }, { slot: "throat", implant: "throat_voice" }] })
    ];
    store.activeUid = store.characters[0].uid;
    store.homebrew = [
        normalizeImplant({
            id: "hb_iskra", name: "Кустарный ускоритель «Искра»", category: "combat", source: "scrap", vendor: "ripperdoc",
            legality: "gray", cost: 2000, maintenance: 0, subscription: false, slots: ["spine"], extraOccupies: [],
            neuralLoad: 3, capacityBonus: 0, energy: { type: "battery", risk: "medium" }, tags: ["reflex"],
            conflicts: { ids: ["reflex_accelerator"] }, maxInstallations: 1, homebrew: true,
            description: "Самопал за один патрон: спинной шунт из довоенного кабеля.\n\n## Особенности\n- +1 куб к Реакции.\n- На критическом провале — 25% шанс приступа: эпилепсия по прайсу чёрного рынка.\n- Питается от любой установленной батареи; без неё шунт мёртв."
        }),
        normalizeImplant({
            id: "hb_svechka", name: "Кустарная ячейка «Свечка»", category: "power", source: "scrap", vendor: "ripperdoc",
            legality: "gray", cost: 6000, maintenance: 200, subscription: false, slots: ["torso_core", "pelvis"],
            extraOccupies: [], neuralLoad: 0, capacityBonus: 0, energy: { type: "none", risk: "high" },
            power: { provides: "isotope", capacity: 1, cell: "Свечка из свинцовых жетонов" }, tags: [],
            maxInstallations: 3, homebrew: true,
            description: "Свинцовые жетоны, спрессованные в гильзу и залитые компаундом. Питает один прожорливый имплант.\n\n## Особенности\n- Фонит: дозиметры блокпостов видят носителя издалека.\n- Подпись и риск ячейки правятся прямо в сборке — «Свечка» бывает разной."
        })
    ];
    store.localPresets = [{ id: "local_kornevaya", name: "Ваншот «Корневая»",
        desc: "Локальный пресет мастера: дешёвый рынок станции, без боевых клинков.",
        allow: { sources: ["scrap", "mass"], maxCost: 60000 }, deny: { ids: ["arm_blade"] } }];
    save();
}

/* баланс питания */
export function powerBalance(ch) {
    const entries = ch?.installed || [];
    const supply = { battery: 0, isotope: 0 }, demand = { battery: 0, isotope: 0 };
    const sources = [], consumers = [];
    entries.forEach((e, i) => {
        const im = getImplant(e.implant); if (!im) return;
        if (isSource(im)) {
            const kind = im.power.provides, cap = sourceCapacity(im);
            supply[kind] += cap;
            sources.push({ i, entry: e, im, kind, cap, label: cellLabelOf(im, e), risk: effectiveRisk(im, e) });
        } else if (POWER_KINDS.includes(im.energy?.type)) {
            demand[im.energy.type] += 1;
            consumers.push({ i, entry: e, im, kind: im.energy.type });
        }
    });
    const covered = {}, spare = {};
    for (const k of POWER_KINDS) { covered[k] = Math.min(demand[k], supply[k]); spare[k] = supply[k] - demand[k]; }
    const left = { ...covered }, unpowered = [];
    for (const c of consumers) {
        if (left[c.kind] > 0) { left[c.kind]--; continue; }
        unpowered.push(c);
    }
    const deficit = POWER_KINDS.reduce((s, k) => s + Math.max(0, demand[k] - supply[k]), 0);
    return { supply, demand, covered, spare, sources, consumers, unpowered, deficit };
}
export function powerWarnings(ch) {
    const b = powerBalance(ch), out = [];
    for (const k of POWER_KINDS) {
        if (!b.demand[k]) continue;
        if (!b.supply[k]) out.push({ severity: "warning",
            message: `Нет источника питания «${powerName(k)}»: ${b.demand[k]} имплант(ов) обесточены. Поставь источник в свободный слот — установка не блокируется, но железо не работает.` });
        else if (b.demand[k] > b.supply[k]) out.push({ severity: "warning",
            message: `Не хватает ёмкости «${powerName(k)}»: нужно ${b.demand[k]}, установлено ${b.supply[k]}. Добавь ещё источник или сними лишнего потребителя.` });
    }
    return out;
}

/* доступность */
const AXES = ["sources", "vendors", "categories", "slots", "legality", "tags"];
const AXIS_VALS = {
    sources: i => [i.source], vendors: i => [i.vendor], categories: i => [i.category],
    legality: i => [i.legality], slots: i => i.slots || [], tags: i => i.tags || []
};
function mergeSide(target, side, union) {
    if (!side) return;
    for (const axis of AXES) {
        const v = side[axis]; if (!Array.isArray(v) || !v.length) continue;
        target[axis] = union ? unique([...(target[axis] || []), ...v]) : [...v];
    }
    if (Number.isFinite(side.maxCost)) target.maxCost = union ? Math.max(target.maxCost ?? 0, side.maxCost) : side.maxCost;
    if (Array.isArray(side.ids) && side.ids.length) target.ids = union ? unique([...(target.ids || []), ...side.ids]) : [...side.ids];
}
export function resolveAvailability(ch) {
    const allow = {}, deny = {};
    const presets = [...DATA.presets, ...store.localPresets];
    for (const pid of ch?.availability?.presets || []) {
        const p = presets.find(x => x.id === pid); if (!p) continue;
        mergeSide(allow, p.allow, true); mergeSide(deny, p.deny, true);
    }
    const own = ch?.availability || {};
    for (const axis of [...AXES, "ids"]) {
        const v = own.allow?.[axis];
        if (Array.isArray(v) && v.length) allow[axis] = [...v];
    }
    if (Number.isFinite(own.allow?.maxCost)) allow.maxCost = own.allow.maxCost;
    mergeSide(deny, own.deny, true);
    return { allow, deny };
}
export function isAvailable(im, res) {
    const { allow, deny } = res;
    if (deny.ids?.includes(im.id)) return false;
    for (const axis of AXES) if (deny[axis]?.length && deny[axis].some(v => AXIS_VALS[axis](im).includes(v))) return false;
    if (allow.ids?.includes(im.id)) return true;
    const active = AXES.filter(a => allow[a]?.length);
    if (Number.isFinite(allow.maxCost)) active.push("maxCost");
    if (!active.length) return true;
    return active.every(axis => axis === "maxCost" ? im.cost <= allow.maxCost : allow[axis].some(v => AXIS_VALS[axis](im).includes(v)));
}
export function availableCount(ch) {
    const r = resolveAvailability(ch), all = allImplants();
    return { ok: all.filter(i => isAvailable(i, r)).length, total: all.length };
}
export function cleanAvailability(av) {
    const out = { presets: av?.presets || [], allow: {}, deny: {} };
    for (const side of ["allow", "deny"]) {
        for (const [k, v] of Object.entries(av?.[side] || {})) {
            if (Array.isArray(v) && v.length) out[side][k] = [...v];
            if (k === "maxCost" && Number.isFinite(v)) out[side][k] = v;
        }
    }
    return out;
}

/* правила и расчёт */
function compare(value, ops) {
    if (typeof ops !== "object" || ops === null) return value === ops;
    if ("gt" in ops && !(value > ops.gt)) return false;
    if ("gte" in ops && !(value >= ops.gte)) return false;
    if ("lt" in ops && !(value < ops.lt)) return false;
    if ("lte" in ops && !(value <= ops.lte)) return false;
    if ("eq" in ops && value !== ops.eq) return false;
    return true;
}
function matchImp(im, f) {
    if (!f) return true;
    if (f.ids && !f.ids.includes(im.id)) return false;
    if (f.tags && !f.tags.some(t => im.tags?.includes(t))) return false;
    if (f.category && im.category !== f.category) return false;
    if (f.source && im.source !== f.source) return false;
    if (f.vendor && im.vendor !== f.vendor) return false;
    if (f.legality && im.legality !== f.legality) return false;
    if (f.energyType && im.energy?.type !== f.energyType) return false;
    if (f.energyRisk && im.energy?.risk !== f.energyRisk) return false;
    if (f.powerProvides && im.power?.provides !== f.powerProvides) return false;
    if (f.subscription !== undefined && Boolean(im.subscription) !== Boolean(f.subscription)) return false;
    return true;
}
function evalCondition(c, ctx) {
    if (!c) return true;
    if (Array.isArray(c)) return c.every(x => evalCondition(x, ctx));
    if (typeof c !== "object") return false;
    if (c.all && !c.all.every(x => evalCondition(x, ctx))) return false;
    if (c.any && !c.any.some(x => evalCondition(x, ctx))) return false;
    if (c.not && evalCondition(c.not, ctx)) return false;
    if ("installed" in c && !ctx.ids.has(c.installed)) return false;
    if ("notInstalled" in c && ctx.ids.has(c.notInstalled)) return false;
    if ("installedAny" in c && !ctx.implants.some(i => matchImp(i, c.installedAny))) return false;
    if ("installedAll" in c) {
        const f = c.installedAll;
        if (f.ids && !f.ids.every(id => ctx.ids.has(id))) return false;
        if (f.tags && !f.tags.every(t => ctx.tags.has(t))) return false;
        if (f.source && !ctx.implants.some(i => i.source === f.source)) return false;
        if (f.energyRisk && !ctx.implants.some(i => i.energy?.risk === f.energyRisk)) return false;
    }
    if ("count" in c && !compare(ctx.implants.filter(i => matchImp(i, c.count)).length, c.count)) return false;
    if ("calc" in c) for (const [k, op] of Object.entries(c.calc)) if (!compare(ctx.totals[k], op)) return false;
    if ("character" in c) for (const [k, op] of Object.entries(c.character)) if (!compare(num(ctx.char?.[k]), op)) return false;
    if ("slotOccupied" in c && !(ctx.totals.slotUsage[c.slotOccupied] > 0)) return false;
    if ("slotFree" in c && ctx.totals.slotUsage[c.slotFree] > 0) return false;
    return true;
}
export function occupiedSlots(entry) {
    const im = getImplant(entry.implant);
    return im ? unique([entry.slot, ...(im.extraOccupies || [])]) : [];
}
export function slotUsage(entries) {
    const usage = Object.fromEntries(DATA.slots.map(s => [s.id, 0]));
    entries.forEach(e => occupiedSlots(e).forEach(s => { if (usage[s] !== undefined) usage[s]++; }));
    return usage;
}
export function entryImplant(entry) {
    const im = getImplant(entry.implant);
    return im ? { ...im, energy: { ...im.energy, risk: effectiveRisk(im, entry) } } : null;
}
export function computeTotals(ch, entries) {
    const ims = entries.map(entryImplant).filter(Boolean);
    let capacity = 10 + num(ch?.logic) + num(ch?.willpower) + ims.reduce((s, i) => s + num(i.capacityBonus), 0);
    let load = ims.reduce((s, i) => s + num(i.neuralLoad), 0);
    const cost = ims.reduce((s, i) => s + num(i.cost), 0);
    const maintenance = ims.reduce((s, i) => s + num(i.maintenance), 0);
    const budget = num(ch?.budget);
    const mk = () => ({ capacity, load, cost, maintenance, budget, budgetLeft: budget - cost,
        overload: Math.max(0, load - capacity), slotUsage: slotUsage(entries) });
    let totals = mk();
    const ctx = () => ({ implants: ims, ids: new Set(ims.map(i => i.id)), tags: new Set(ims.flatMap(i => i.tags || [])), char: ch, totals });
    for (const r of DATA.rules) if (r.enabled !== false && r.type === "modifier" && evalCondition(r.when, ctx())) {
        load += num(r.effect?.addLoad); capacity += num(r.effect?.addCapacity);
    }
    totals = mk();
    totals.messages = DATA.rules.filter(r => r.enabled !== false && r.type !== "modifier" && evalCondition(r.when, ctx()))
        .map(r => ({ id: r.id, severity: r.severity || "info", message: r.message || "" }));
    return totals;
}
export const attrName = a => ({ logic: "Смекалка", willpower: "Сила воли", budget: "Бюджет" }[a] || a);
export function condText(c) {
    if (typeof c !== "object" || c === null) return "= " + c;
    const p = [];
    if ("gte" in c) p.push("не ниже " + c.gte); if ("gt" in c) p.push("больше " + c.gt);
    if ("lte" in c) p.push("не выше " + c.lte); if ("lt" in c) p.push("меньше " + c.lt); if ("eq" in c) p.push("ровно " + c.eq);
    return p.join(" и ");
}
export function describeRequirements(im) {
    const r = im.requires, lines = []; if (!r) return lines;
    if (r.ids?.length) lines.push("импланты: " + r.ids.map(id => getImplant(id)?.name || id).join(", "));
    if (r.tags?.length) lines.push("теги: " + r.tags.map(t => DATA.tagsById[t]?.name || t).join(", "));
    if (r.freeSlots?.length) lines.push("свободные слоты: " + r.freeSlots.map(s => DATA.slotsById[s]?.name || s).join(", "));
    for (const [a, c] of Object.entries(r.attributes || {})) lines.push(`${attrName(a)} ${condText(c)}`);
    return lines;
}
export function canInstall(slotId, implantId, ch, spec) {
    const reasons = [];
    const slot = DATA.slotsById[slotId], im = getImplant(implantId);
    if (!slot || !im) return { ok: false, reasons: ["Неизвестный слот или имплант."] };
    if (!ch) return { ok: false, reasons: ["Нет активного персонажа."] };
    if (!isAvailable(im, resolveAvailability(ch))) reasons.push("Недоступно на этом этапе кампании.");
    if (!im.slots.includes(slotId)) reasons.push("Имплант нельзя установить в этот слот.");
    const entries = ch.installed || [];
    const usage = slotUsage(entries);
    for (const sid of unique([slotId, ...(im.extraOccupies || [])])) {
        const s = DATA.slotsById[sid];
        if (!s) { reasons.push("Неизвестный слот: " + sid); continue; }
        if ((usage[sid] || 0) >= s.capacity) reasons.push("Не хватает места в слоте: " + s.name + ".");
    }
    if (im.maxInstallations && entries.filter(e => e.implant === implantId).length >= im.maxInstallations)
        reasons.push(`Можно установить не больше ${im.maxInstallations}.`);
    const installed = entries.map(e => getImplant(e.implant)).filter(Boolean);
    const occ = unique([slotId, ...(im.extraOccupies || [])]);
    for (const other of installed) {
        if (other.id === im.id) continue;
        if (im.conflicts?.ids?.includes(other.id) || other.conflicts?.ids?.includes(im.id)) reasons.push("Конфликт с имплантом: " + other.name + ".");
        if (im.conflicts?.tags?.some(t => other.tags?.includes(t)) || other.conflicts?.tags?.some(t => im.tags?.includes(t))) reasons.push("Конфликт по тегу с: " + other.name + ".");
        if (im.conflicts?.slots?.some(s => occ.includes(s)) || other.conflicts?.slots?.some(s => occ.includes(s))) reasons.push("Конфликт по слоту с: " + other.name + ".");
    }
    const req = im.requires;
    if (req) {
        const missingIds = (req.ids || []).filter(id => !entries.some(e => e.implant === id));
        if (missingIds.length) reasons.push("Требуются импланты: " + missingIds.map(id => getImplant(id)?.name || id).join(", ") + ".");
        const tags = new Set(installed.flatMap(i => i.tags || []));
        const missingTags = (req.tags || []).filter(t => !tags.has(t));
        if (missingTags.length) reasons.push("Нужны импланты с тегами: " + missingTags.map(t => DATA.tagsById[t]?.name || t).join(", ") + ".");
        const busy = (req.freeSlots || []).filter(s => usage[s] > 0);
        if (busy.length) reasons.push("Нужны свободные слоты: " + busy.map(s => DATA.slotsById[s]?.name || s).join(", ") + ".");
        for (const [attr, cond] of Object.entries(req.attributes || {}))
            if (!compare(num(ch[attr]), cond)) reasons.push(`Требуется ${attrName(attr)} ${condText(cond)} (сейчас ${num(ch[attr])}).`);
    }
    const t = computeTotals(ch, [...entries, { slot: slotId, implant: implantId, cell: spec?.cell, cellRisk: spec?.cellRisk }]);
    t.messages.filter(m => m.severity === "block").forEach(m => reasons.push(m.message));
    return { ok: !reasons.length, reasons: unique(reasons) };
}
export function install(slotId, implantId, spec) {
    const ch = activeChar(), im = getImplant(implantId);
    const iso = isSource(im) && im.power.provides === "isotope";
    const use = iso ? { cell: String(spec?.cell ?? defaultSpec(im).cell).trim(),
        cellRisk: ENERGY_RISKS.includes(spec?.cellRisk) ? spec.cellRisk : (im.energy?.risk || "low") } : null;
    const check = canInstall(slotId, implantId, ch, use);
    if (!check.ok) return check;
    const entry = { slot: slotId, implant: implantId };
    if (use) { if (use.cell) entry.cell = use.cell; entry.cellRisk = use.cellRisk; }
    ch.installed.push(entry); ch.updatedAt = Date.now();
    save(); emit(); return check;
}
export function setCell(i, spec) {
    const ch = activeChar(), e = ch?.installed[i];
    if (!e || e.locked) return;
    const im = getImplant(e.implant);
    if (!isSource(im) || im.power.provides !== "isotope") return;
    if (spec.cell !== undefined) { const v = String(spec.cell).trim(); if (v) e.cell = v; else delete e.cell; }
    if (ENERGY_RISKS.includes(spec.cellRisk)) e.cellRisk = spec.cellRisk;
    ch.updatedAt = Date.now(); save();
}
export function removeEntry(i) {
    const ch = activeChar(); if (!ch || ch.installed[i]?.locked) return;
    ch.installed.splice(i, 1); ch.updatedAt = Date.now(); save(); emit();
}

/* коды ISO2 */
function b64urlEncode(str) {
    const bytes = new TextEncoder().encode(str); let bin = "";
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const encodeCode = payload => "ISO2." + b64urlEncode(JSON.stringify(payload));
export function decodeCode(text) {
    let s = String(text).trim().replace(/^ISO2\./i, "").replace(/\s+/g, "");
    s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
    const bytes = Uint8Array.from(atob(s), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
}
export const usedHomebrew = ch => store.homebrew.filter(h => (ch?.installed || []).some(e => e.implant === h.id));
export function payloadFor(ch, type = "build") {
    const p = { schema: "isotope-implant-build", version: 2, type,
        character: { name: ch.name, logic: num(ch.logic), willpower: num(ch.willpower), budget: num(ch.budget) },
        availability: cleanAvailability(ch.availability) };
    if (type === "build") { p.installed = ch.installed || []; const hb = usedHomebrew(ch); if (hb.length) p.homebrew = hb; }
    return p;
}
export const charToMD = (ch, type = "character") =>
    "---\n" + window.jsyaml.dump(payloadFor(ch, type), { lineWidth: 110, noRefs: true }) + "---\n";
export function mergeHomebrew(list) {
    let n = 0;
    for (const raw of list || []) {
        const im = normalizeImplant({ ...raw, homebrew: true });
        if (!im.id) continue;
        const i = store.homebrew.findIndex(h => h.id === im.id);
        if (i >= 0) store.homebrew[i] = im; else store.homebrew.push(im);
        n++;
    }
    save(); return n;
}
export function mergePresets(list) {
    let n = 0;
    for (const p of list || []) {
        if (!p.id) continue;
        const i = store.localPresets.findIndex(x => x.id === p.id);
        if (i >= 0) store.localPresets[i] = p; else store.localPresets.push(p);
        n++;
    }
    save(); return n;
}
export function importPayload(p, label = "импорт") {
    if (!p || typeof p !== "object") throw new Error("пустой payload");
    if (p.type === "homebrew" && Array.isArray(p.homebrew)) return { kind: "homebrew", n: mergeHomebrew(p.homebrew) };
    if (p.type === "presets" && Array.isArray(p.presets)) return { kind: "presets", n: mergePresets(p.presets) };
    if (p.character) {
        if (Array.isArray(p.homebrew)) mergeHomebrew(p.homebrew);
        let skipped = 0;
        const installed = (Array.isArray(p.installed) ? p.installed : []).filter(e => {
            const ok = DATA.slotsById[e.slot] && getImplant(e.implant); if (!ok) skipped++; return ok;
        }).map(e => normalizeEntry(e, getImplant(e.implant)));
        const ch = newChar({ name: p.character.name || "Без имени", logic: num(p.character.logic),
            willpower: num(p.character.willpower), budget: num(p.character.budget),
            availability: p.availability || { presets: [], allow: {}, deny: {} }, installed, source: label });
        store.characters.push(ch); store.activeUid = ch.uid; save(); emit();
        return { kind: "character", ch, skipped };
    }
    throw new Error("нет блоков character / homebrew / presets");
}