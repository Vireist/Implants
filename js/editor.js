// Мастерская (раздел мастера): редактор имплантов, строгая валидация, домашняя библиотека
import { DATA, store, byId, esc, num, allImplants, getImplant, normalizeImplant, mergeHomebrew, parseMD,
    download, copyText, encodeCode, save, emit, clone, pending, mdToHtml,
    ENERGY_TYPES, ENERGY_RISKS, POWER_KINDS, energyName, riskName, powerName, isSource } from "./core.js";
import { implantCard, chipMulti, idPicker, toast, groupedInput, ensureCellList } from "./ui.js";

const blank = () => ({ id: "", name: "", category: "neural", source: "mass", vendor: "other", legality: "licensed",
    cost: 0, maintenance: 0, subscription: false, slots: [], extraOccupies: [], neuralLoad: 0, capacityBonus: 0,
    energy: { type: "none", risk: "none" }, tags: [], conflicts: { ids: [], tags: [], slots: [] },
    requires: { ids: [], tags: [], freeSlots: [], attributes: {} }, maxInstallations: 1, description: "" });
let draft = blank(), editingHb = null, mounted = false, libQuery = "";

const opts = (arr, cur) => arr.map(x => `<option value="${esc(x.id ?? x)}" ${(x.id ?? x) === cur ? "selected" : ""}>${esc(x.name ?? x)}</option>`).join("");
const field = (label, inner, wide = false) => `<div class="form-field ${wide ? "wide" : ""}"><label>${label}</label>${inner}</div>`;

export const Editor = {
    mount() {
        if (mounted) return; mounted = true;
        ensureCellList();
        byId("forge-new").onclick = () => { draft = blank(); editingHb = null; renderForm(); };
        byId("forge-load").onchange = e => { if (e.target.value) loadById(e.target.value); };
        byId("forge-import").onchange = async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try {
                const raw = f.name.endsWith(".md") ? parseMD(await f.text()) : JSON.parse(await f.text());
                draft = Object.assign(blank(), clone(raw)); editingHb = raw.homebrew ? raw.id : null;
                draft.conflicts = Object.assign({ ids: [], tags: [], slots: [] }, draft.conflicts);
                draft.requires = Object.assign({ ids: [], tags: [], freeSlots: [], attributes: {} }, draft.requires);
                const n = normalizeImplant(clone(draft)); draft.energy = n.energy;
                if (n.power) draft.power = n.power; else delete draft.power;
                renderForm(); toast("Импортировано: " + (draft.name || draft.id), { kind: "ok" });
            } catch (err) { toast("Ошибка импорта: " + err.message, { kind: "error" }); }
            e.target.value = "";
        };
        byId("forge-save-hb").onclick = () => {
            const v = validate(); if (v.errors.length || v.hbErrors.length) return toast("Сначала исправь ошибки", { kind: "error" });
            mergeHomebrew([cleanDraft()]); editingHb = draft.id;
            toast("«" + draft.name + "» в домашней библиотеке", { kind: "ok" }); emit();
        };
        byId("forge-export-md").onclick = () => {
            const v = validate(); if (v.errors.length) return toast("Сначала исправь ошибки", { kind: "error" });
            const d = cleanDraft();
            download(d.id + ".md", "---\n" + window.jsyaml.dump(d, { lineWidth: 110, noRefs: true }) + "---\n\n" + draft.description + "\n", "text/markdown");
            toast(".md скачан — закоммить в implants/", { kind: "ok" });
        };
        byId("forge-copy-json").onclick = async () => { await copyText(JSON.stringify(cleanDraft(), null, 2)); toast("JSON скопирован", { kind: "ok" }); };
        byId("lib-search").oninput = e => { libQuery = e.target.value.toLowerCase(); renderLib(); };
        byId("lib-pack-export").onclick = () => { download("homebrew-pack.json", JSON.stringify({ schema: "isotope-implant-build", version: 2, type: "homebrew", homebrew: store.homebrew }, null, 2)); };
        byId("lib-pack-code").onclick = async () => { await copyText(encodeCode({ schema: "isotope-implant-build", version: 2, type: "homebrew", homebrew: store.homebrew })); toast("Код пака скопирован", { kind: "ok" }); };
        byId("lib-pack-import").onchange = async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try {
                const p = JSON.parse(await f.text());
                const n = mergeHomebrew(p.homebrew || (Array.isArray(p) ? p : []));
                toast("Импортировано домашних: " + n, { kind: "ok" }); emit();
            } catch (err) { toast("Ошибка пака: " + err.message, { kind: "error" }); }
            e.target.value = "";
        };
        renderForm();
    },
    update() {
        if (pending.forgeId) { const id = pending.forgeId; pending.forgeId = null; loadById(id); }
        refreshLoadSelect(); renderSide(); renderLib();
    }
};

function loadById(id) {
    const im = getImplant(id); if (!im) return;
    draft = Object.assign(blank(), clone(im)); delete draft.homebrew;
    draft.conflicts = Object.assign({ ids: [], tags: [], slots: [] }, draft.conflicts);
    draft.requires = Object.assign({ ids: [], tags: [], freeSlots: [], attributes: {} }, draft.requires);
    const n = normalizeImplant(clone(im)); draft.energy = n.energy;
    if (n.power) draft.power = n.power; else delete draft.power;
    editingHb = im.homebrew ? im.id : null;
    renderForm();
}
function cleanDraft() {
    const d = clone(draft); delete d.homebrew;
    if (d.power?.provides) {
        d.power = { provides: d.power.provides, capacity: Math.max(1, Math.round(num(d.power.capacity) || 1)) };
        if (d.power.provides === "isotope") { const c = String(draft.power.cell || "").trim(); if (c) d.power.cell = c; }
        d.energy.type = "none";
    } else delete d.power;
    for (const k of ["conflicts", "requires"]) {
        for (const [ak, av] of Object.entries(d[k])) if ((Array.isArray(av) && !av.length) || (ak === "attributes" && !Object.keys(av).length)) delete d[k][ak];
        if (!Object.keys(d[k]).length) delete d[k];
    }
    if (!d.extraOccupies.length) delete d.extraOccupies;
    return d;
}
function validate() {
    const errors = [], warnings = [], hbErrors = [];
    const d = draft;
    if (!/^[a-z0-9_]+$/.test(d.id)) errors.push("id: только a-z, 0-9, _ (латиница)");
    if (DATA.implants[d.id]) hbErrors.push("id занят каталогом репозитория — для домашних нужен свой id");
    if (store.homebrew.some(h => h.id === d.id && h.id !== editingHb)) hbErrors.push("id занят другим домашним имплантом");
    if (!d.name.trim()) errors.push("нет названия");
    if (!DATA.categoriesById[d.category]) errors.push("неизвестная категория");
    if (!DATA.sourcesById[d.source]) errors.push("неизвестный source");
    if (!DATA.vendorsById[d.vendor]) errors.push("неизвестный vendor");
    if (!DATA.legalityById[d.legality]) errors.push("неизвестная legality");
    if (!d.slots.length) errors.push("нужен хотя бы один слот");
    d.slots.concat(d.extraOccupies).forEach(s => { if (!DATA.slotsById[s]) errors.push("неизвестный слот: " + s); });
    for (const k of ["cost", "maintenance", "neuralLoad", "capacityBonus"])
        if (!Number.isInteger(d[k]) || d[k] < 0) errors.push(k + ": целое ≥ 0");
    if (!Number.isInteger(d.maxInstallations) || d.maxInstallations < 1) errors.push("maxInstallations: целое ≥ 1");
    if (!ENERGY_TYPES.includes(d.energy.type)) errors.push("energy.type: неизвестный тип питания");
    if (!ENERGY_RISKS.includes(d.energy.risk)) errors.push("energy.risk: неизвестный риск");
    if (d.power?.provides) {
        if (!POWER_KINDS.includes(d.power.provides)) errors.push("power.provides: battery или isotope");
        const cap = Math.round(num(d.power.capacity));
        if (!Number.isInteger(cap) || cap < 1) errors.push("power.capacity: целое ≥ 1");
        if (d.power.cell !== undefined && typeof d.power.cell !== "string") errors.push("power.cell: строка-подпись ячейки");
        if (d.category !== "power") warnings.push("источник питания обычно лежит в категории «Питание и батареи»");
        if (d.energy.type !== "none") warnings.push("источник сам не должен требовать питания — energy.type приводится к none");
    } else if (d.category === "power") warnings.push("категория «Питание и батареи», но изделие не отдаёт питание — включи роль «Источник»");
    d.tags.forEach(t => { if (!DATA.tagsById[t]) errors.push("тег вне реестра: " + t); });
    for (const grp of ["conflicts", "requires"])
        (d[grp].ids || []).forEach(id => { if (!getImplant(id)) errors.push(grp + ": неизвестный имплант " + id); });
    if (!d.description.trim()) warnings.push("пустое описание — игроки не поймут, зачем это ставить");
    if (!d.tags.length) warnings.push("нет тегов: 1–3 тега функции + конструкция/серия, если применимо");
    return { errors, warnings, hbErrors };
}
function refreshLoadSelect() {
    byId("forge-load").innerHTML = `<option value="">Загрузить существующий…</option>` +
        allImplants().map(i => `<option value="${esc(i.id)}" ${i.id === draft.id ? "selected" : ""}>${esc(i.name)}${i.homebrew ? " · домашний" : ""}${isSource(i) ? " · источник" : ""}</option>`).join("");
}

function renderForm() {
    const d = draft, root = byId("forge-form");
    const src = Boolean(d.power?.provides);
    const iso = src && d.power.provides === "isotope";
    root.innerHTML = `
  <div class="form-section"><h3>Паспорт</h3><div class="form-grid">
    ${field("id (латиница)", `<input data-f="id" type="text" value="${esc(d.id)}" placeholder="power_battery"/>`)}
    ${field("Название", `<input data-f="name" type="text" value="${esc(d.name)}" placeholder="Аккумулятор «Ручей»"/>`)}
    ${field("Категория", `<select data-f="category">${opts(DATA.categories, d.category)}</select>`)}
    ${field("Источник (канал доступа)", `<select data-f="source">${opts(DATA.sources, d.source)}</select>`)}
    ${field("Вендор / канал сбыта", `<select data-f="vendor">${opts(DATA.vendors, d.vendor)}</select>`)}
    ${field("Легальность", `<select data-f="legality">${opts(DATA.legality, d.legality)}</select>`)}
  </div></div>
  <div class="form-section"><h3>Экономика</h3><div class="form-grid">
    ${field("Цена, ₽", `<input data-money="cost" class="num-grouped" type="text" inputmode="numeric" autocomplete="off"/>`)}
    ${field("Сервис/мес, ₽", `<input data-money="maintenance" class="num-grouped" type="text" inputmode="numeric" autocomplete="off"/>`)}
    ${field("Лимит установок", `<input data-f="maxInstallations" type="number" min="1" value="${d.maxInstallations}"/>`)}
    ${field("Подписка", `<label class="check-line"><input data-f="subscription" type="checkbox" ${d.subscription ? "checked" : ""}/><span>требуется активная подписка</span></label>`)}
  </div></div>
  <div class="form-section"><h3>Монтаж</h3>
    <label>Слоты установки</label><div class="chip-multi" id="f-slots"></div>
    <label>Дополнительно занимает</label><div class="chip-multi" id="f-extra"></div>
    <div class="form-grid" style="margin-top:8px">
      ${field("Нейронагрузка", `<input data-f="neuralLoad" type="number" min="0" value="${d.neuralLoad}"/>`)}
      ${field("Бонус нейроёмкости", `<input data-f="capacityBonus" type="number" value="${d.capacityBonus}"/>`)}
    </div></div>
  <div class="form-section"><h3>Питание</h3><div class="form-grid">
    ${field("Роль изделия", `<select data-role>${opts([{ id: "consumer", name: "Потребитель" }, { id: "source", name: "Источник питания" }], src ? "source" : "consumer")}</select>`)}
    ${src ? field("Что отдаёт", `<select data-f="power.provides">${opts(POWER_KINDS.map(k => ({ id: k, name: powerName(k) })), d.power.provides)}</select>`)
        : field("Требует питания", `<select data-f="energy.type">${opts(ENERGY_TYPES.map(t => ({ id: t, name: energyName(t) })), d.energy.type)}</select>`)}
    ${src ? field("Ёмкость (потребителей)", `<input data-f="power.capacity" type="number" min="1" value="${Math.max(1, Math.round(num(d.power.capacity) || 1))}"/>`) : ""}
    ${field(src ? "Риск источника" : "Риск изделия", `<select data-f="energy.risk">${opts(ENERGY_RISKS.map(r => ({ id: r, name: riskName(r) })), d.energy.risk)}</select>`)}
    ${iso ? field("Подпись ячейки по умолчанию (любая)", `<input data-f="power.cell" type="text" list="cell-suggestions" autocomplete="off" value="${esc(d.power.cell || "")}" placeholder="пусто = игрок назовёт сам"/>`, true) : ""}
  </div>
  ${src ? `<p class="hint">Источник — сам имплант: ставится в слот и питает до N потребителей. Сам ничего не требует. Подпись и риск изотопной ячейки игрок правит под свою сборку.</p>`
        : `<p class="hint">Потребитель можно поставить без источника: сайт выдаст предупреждение «без питания», но установку не заблокирует. Биоэлектрика питается от тела и внешнего источника не требует.</p>`}</div>
  <div class="form-section"><h3>Теги · 1–3 функции + конструкция + серия</h3><div class="chip-multi" id="f-tags"></div></div>
  <div class="form-section"><h3>Конфликты</h3>
    <label>С имплантами</label><div id="f-conf-ids"></div>
    <label>По тегам</label><div class="chip-multi" id="f-conf-tags"></div>
  </div>
  <div class="form-section"><h3>Требования</h3>
    <label>Импланты</label><div id="f-req-ids"></div>
    <label>Теги установленных</label><div class="chip-multi" id="f-req-tags"></div>
    <label>Свободные слоты</label><div class="chip-multi" id="f-req-slots"></div>
    <div class="form-grid" style="margin-top:8px">
      ${field("Смекалка ≥", `<input data-attr="logic" type="number" min="0" value="${d.requires.attributes.logic?.gte ?? ""}" placeholder="—"/>`)}
      ${field("Сила воли ≥", `<input data-attr="willpower" type="number" min="0" value="${d.requires.attributes.willpower?.gte ?? ""}" placeholder="—"/>`)}
    </div></div>
  <div class="form-section"><h3>Описание (markdown)</h3>
    <textarea data-f="description" rows="7" placeholder="Флейвор, ## Особенности, списки - …">${esc(d.description)}</textarea></div>`;

    const roleSel = root.querySelector("[data-role]");
    roleSel.onchange = () => {
        if (roleSel.value === "source") {
            d.power = { provides: "battery", capacity: 2 };
            d.energy.type = "none";
            if (d.category !== "power") d.category = "power";
        } else { delete d.power; }
        renderForm();
    };
    root.querySelectorAll("[data-f]").forEach(inp => {
        const handler = () => {
            const path = inp.dataset.f, parts = path.split(".");
            let o = d; for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
            o[parts.at(-1)] = inp.type === "checkbox" ? inp.checked : inp.type === "number" ? num(inp.value) : inp.value;
            if (path === "power.provides") {
                if (d.power.provides !== "isotope") delete d.power.cell;
                renderForm(); return;
            }
            renderSide();
        };
        inp.addEventListener("input", handler); inp.addEventListener("change", handler);
    });
    root.querySelectorAll("[data-money]").forEach(inp =>
        groupedInput(inp, num(d[inp.dataset.money]), v => { d[inp.dataset.money] = v; renderSide(); }));
    root.querySelectorAll("[data-attr]").forEach(inp => inp.addEventListener("input", () => {
        const v = inp.value.trim();
        if (v === "") delete d.requires.attributes[inp.dataset.attr];
        else d.requires.attributes[inp.dataset.attr] = { gte: num(v) };
        renderSide();
    }));
    const slotItems = DATA.slots.map(s => ({ id: s.id, name: s.name }));
    chipMulti(byId("f-slots"), slotItems, d.slots, renderSide);
    chipMulti(byId("f-extra"), slotItems, d.extraOccupies, renderSide);
    chipMulti(byId("f-tags"), DATA.tags, d.tags, renderSide, DATA.tagGroups);
    chipMulti(byId("f-conf-tags"), DATA.tags, d.conflicts.tags, renderSide, DATA.tagGroups);
    chipMulti(byId("f-req-tags"), DATA.tags, d.requires.tags, renderSide, DATA.tagGroups);
    chipMulti(byId("f-req-slots"), slotItems, d.requires.freeSlots, renderSide);
    idPicker(byId("f-conf-ids"), d.conflicts.ids, renderSide);
    idPicker(byId("f-req-ids"), d.requires.ids, renderSide);
    refreshLoadSelect();
    renderSide();
}
function renderSide() {
    const preview = normalizeImplant(clone(draft));
    const spec = isSource(preview) && preview.power.provides === "isotope"
        ? { cell: preview.power.cell, cellRisk: preview.energy.risk } : undefined;
    byId("forge-preview").innerHTML = implantCard(preview, spec) +
        (draft.description ? `<div class="description" style="margin-top:10px">${mdToHtml(draft.description)}</div>` : "");
    const v = validate();
    byId("forge-validation").innerHTML =
        v.errors.map(e => `<div class="val-item val-err">✗ ${esc(e)}</div>`).join("") +
        v.hbErrors.map(e => `<div class="val-item val-warn">⚠ ${esc(e)}</div>`).join("") +
        v.warnings.map(e => `<div class="val-item val-warn">⚠ ${esc(e)}</div>`).join("") +
        (!v.errors.length && !v.hbErrors.length ? `<div class="val-item val-ok">✓ Готово к экспорту и домашней библиотеке</div>` : "");
    byId("forge-save-hb").disabled = v.errors.length > 0 || v.hbErrors.length > 0;
    byId("forge-export-md").disabled = v.errors.length > 0;
}
function renderLib() {
    const list = store.homebrew.filter(h => !libQuery || (h.name + h.id).toLowerCase().includes(libQuery));
    byId("lib-list").innerHTML = list.length ? list.map(h => `<div class="lib-item">
    <div><span class="name">${esc(h.name)}</span> <span class="meta">${esc(h.id)} · ${esc(DATA.sourcesById[h.source]?.name || h.source)} · ${esc(h.vendor)}${isSource(h) ? " · источник " + esc(powerName(h.power.provides)) : ""}</span></div>
    <div class="actions" style="margin:0">
      <button class="action action-ghost" data-lib-edit="${esc(h.id)}">Править</button>
      <button class="action action-ghost" data-lib-md="${esc(h.id)}">.md</button>
      <button class="action action-danger" data-lib-del="${esc(h.id)}">Удалить</button>
    </div></div>`).join("") : `<p class="meta">Домашних имплантов пока нет. Создай первый выше — он сразу появится в конструкторе.</p>`;
    byId("lib-list").querySelectorAll("[data-lib-edit]").forEach(b => b.onclick = () => { loadById(b.dataset.libEdit); window.scrollTo({ top: 0, behavior: "smooth" }); });
    byId("lib-list").querySelectorAll("[data-lib-md]").forEach(b => b.onclick = () => {
        const h = getImplant(b.dataset.libMd); const d = clone(h); delete d.homebrew;
        download(h.id + ".md", "---\n" + window.jsyaml.dump(d, { lineWidth: 110, noRefs: true }) + "---\n\n" + h.description + "\n", "text/markdown");
    });
    byId("lib-list").querySelectorAll("[data-lib-del]").forEach(b => b.onclick = () => {
        const i = store.homebrew.findIndex(h => h.id === b.dataset.libDel);
        const [snap] = store.homebrew.splice(i, 1); save(); emit();
        toast("«" + snap.name + "» удалён", { undo: () => { store.homebrew.splice(i, 0, snap); save(); emit(); } });
    });
}