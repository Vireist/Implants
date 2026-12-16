// Персонажи (раздел мастера): CRUD, редактор доступности, локальные пресеты, коды и файлы
import { DATA, store, byId, esc, fmt, num, newChar, setActive, deleteCharacter, restoreCharacter,
    availableCount, allImplants, isAvailable, resolveAvailability, cleanAvailability, payloadFor, charToMD,
    encodeCode, decodeCode, importPayload, parseMD, mergePresets, download, copyText, save, emit, clone, slugify } from "./core.js";
import { chipMulti, idPicker, toast, groupedInput } from "./ui.js";

const AXES = [
    ["sources", () => DATA.sources], ["vendors", () => DATA.vendors], ["categories", () => DATA.categories],
    ["slots", () => DATA.slots], ["legality", () => DATA.legality], ["tags", () => DATA.tags]
];
let editUid = null, ed = null, mounted = false, editorFor = null;

export const Characters = {
    mount() {
        if (mounted) return; mounted = true;
        byId("char-new").onclick = () => {
            const ch = newChar(); store.characters.push(ch); store.activeUid = ch.uid; save();
            editUid = ch.uid; ed = clone(ch); emit();
        };
        byId("char-file").onchange = async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try { report(importPayload(f.name.endsWith(".md") ? parseMD(await f.text()) : JSON.parse(await f.text()), f.name)); }
            catch (err) { toast("Ошибка файла: " + err.message, { kind: "error" }); }
            e.target.value = "";
        };
        byId("char-code-btn").onclick = () => {
            try { report(importPayload(decodeCode(byId("char-code").value), "код ISO2")); byId("char-code").value = ""; }
            catch (e) { toast("Ошибка кода: " + e.message, { kind: "error" }); }
        };
        byId("lp-export").onclick = () => { download("availability-presets.json", JSON.stringify({ schema: "isotope-implant-build", version: 2, type: "presets", presets: store.localPresets }, null, 2)); };
        byId("lp-code").onclick = async () => { await copyText(encodeCode({ schema: "isotope-implant-build", version: 2, type: "presets", presets: store.localPresets })); toast("Код пресетов скопирован", { kind: "ok" }); };
        byId("lp-import").onchange = async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try { const p = JSON.parse(await f.text()); toast("Пресетов: " + mergePresets(p.presets || []), { kind: "ok" }); emit(); }
            catch (err) { toast("Ошибка: " + err.message, { kind: "error" }); }
            e.target.value = "";
        };
        const eu = sessionStorage.getItem("iz.edit");
        if (eu) {
            sessionStorage.removeItem("iz.edit");
            const c = store.characters.find(x => x.uid === eu);
            if (c) { editUid = eu; ed = clone(c); }
        }
    },
    update() {
        renderGrid();
        if (editUid !== editorFor) renderEditor();
        else if (ed) renderPreview();
        renderPresets();
    }
};

function report(r) {
    if (r.kind === "character") toast(`«${r.ch.name}» импортирован` + (r.skipped ? ` · пропущено: ${r.skipped}` : ""), { kind: "ok" });
    else toast(`Импортировано: ${r.n}`, { kind: "ok" });
    emit();
}
function renderGrid() {
    const grid = byId("chars-grid");
    if (!store.characters.length) { grid.innerHTML = `<div class="panel">Персонажей нет — создай первого.</div>`; return; }
    grid.innerHTML = store.characters.map(ch => {
        const c = availableCount(ch);
        const presets = (ch.availability?.presets || []).map(id => [...DATA.presets, ...store.localPresets].find(x => x.id === id)?.name || id);
        return `<div class="char-card ${ch.uid === store.activeUid ? "active" : ""}">
      <h3>${esc(ch.name)} ${ch.uid === store.activeUid ? '<span class="chip leg-licensed">активен</span>' : ""}</h3>
      <div class="meta">${esc(ch.source || "")}</div>
      <div class="char-stats"><span>Смек <b>${num(ch.logic)}</b></span><span>Воля <b>${num(ch.willpower)}</b></span><span>Бюджет <b>${fmt(ch.budget)}</b></span></div>
      <div class="card-tags">${presets.map(p => `<span class="chip chip-tag">${esc(p)}</span>`).join("") || '<span class="chip">без ограничений</span>'}
        <span class="chip chip-dim">доступно ${c.ok}/${c.total}</span><span class="chip chip-dim">установлено ${ch.installed.length}</span></div>
      <div class="actions">
        ${ch.uid !== store.activeUid ? `<button class="action" data-act="${ch.uid}">Активировать</button>` : ""}
        <button class="action action-ghost" data-edit="${ch.uid}">Править</button>
        <button class="action action-ghost" data-code="${ch.uid}">Код</button>
        <button class="action action-ghost" data-md="${ch.uid}">.md</button>
        <button class="action action-ghost" data-dup="${ch.uid}">Дубль</button>
        <button class="action action-danger" data-del="${ch.uid}">✕</button>
      </div></div>`;
    }).join("");
    grid.querySelectorAll("[data-act]").forEach(b => b.onclick = () => setActive(b.dataset.act));
    grid.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
        editUid = b.dataset.edit; ed = clone(store.characters.find(c => c.uid === editUid));
        renderEditor(); byId("char-editor").scrollIntoView({ behavior: "smooth" });
    });
    grid.querySelectorAll("[data-code]").forEach(b => b.onclick = async () => {
        const ch = store.characters.find(c => c.uid === b.dataset.code);
        await copyText(encodeCode(payloadFor(ch, "build"))); toast("Код сборки скопирован", { kind: "ok" });
    });
    grid.querySelectorAll("[data-md]").forEach(b => b.onclick = () => {
        const ch = store.characters.find(c => c.uid === b.dataset.md);
        download(slugify(ch.name) + ".md", charToMD(ch, "character"), "text/markdown");
    });
    grid.querySelectorAll("[data-dup]").forEach(b => b.onclick = () => {
        const ch = store.characters.find(c => c.uid === b.dataset.dup);
        const copy = clone(ch); copy.uid = crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now(); copy.name += " (копия)"; copy.source = "дубликат";
        store.characters.push(copy); save(); emit();
    });
    grid.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
        const r = deleteCharacter(b.dataset.del); if (!r) return;
        if (editUid === r.snap.uid) { editUid = null; ed = null; }
        toast(`«${r.snap.name}» удалён`, { undo: () => restoreCharacter(r.snap, r.index) });
    });
}
function renderEditor() {
    const box = byId("char-editor");
    if (!editUid || !ed) { box.hidden = true; editorFor = null; return; }
    editorFor = editUid;
    box.hidden = false;
    ed.availability = ed.availability || { presets: [], allow: {}, deny: {} };
    ed.availability.presets = ed.availability.presets || [];
    ed.availability.allow = ed.availability.allow || {}; ed.availability.deny = ed.availability.deny || {};
    box.innerHTML = `<h2>Правка · ${esc(ed.name)}</h2>
    <div class="form-grid">
      <div class="form-field wide"><label>Имя</label><input id="ed-name" type="text" value="${esc(ed.name)}"/></div>
      <div class="form-field"><label>Смекалка</label><input id="ed-logic" type="number" min="0" value="${num(ed.logic)}"/></div>
      <div class="form-field"><label>Сила воли</label><input id="ed-will" type="number" min="0" value="${num(ed.willpower)}"/></div>
      <div class="form-field"><label>Бюджет, ₽</label><input id="ed-budget" class="num-grouped" type="text" inputmode="numeric" autocomplete="off"/></div>
    </div>
    <div class="form-section"><h3>Пресеты доступности</h3><div class="chip-multi" id="ed-presets"></div></div>
    <div class="form-section"><h3>Разрешить · И между осями, ИЛИ внутри</h3>
      ${AXES.map(([a]) => `<label>${axisName(a)}</label><div class="chip-multi" id="ed-allow-${a}"></div>`).join("")}
      <div class="form-grid" style="margin-top:8px"><div class="form-field"><label>Цена за штуку ≤ ₽ (0 = без лимита)</label>
        <input id="ed-maxcost" class="num-grouped" type="text" inputmode="numeric" autocomplete="off"/></div></div>
      <label>Точечные исключения поверх фильтров</label><div id="ed-allow-ids"></div>
    </div>
    <div class="form-section"><h3>Запретить · сильнее любых разрешений</h3>
      ${AXES.map(([a]) => `<label>${axisName(a)}</label><div class="chip-multi" id="ed-deny-${a}"></div>`).join("")}
      <label>Запрещённые id</label><div id="ed-deny-ids"></div>
    </div>
    <div class="avail-preview" id="ed-preview"></div>
    <div class="actions">
      <button class="action" id="ed-save">Сохранить</button>
      <button class="action action-ghost" id="ed-cancel">Отмена</button>
      <button class="action action-ghost" id="ed-aspreset">Сохранить как локальный пресет</button>
    </div>`;
    const refresh = () => renderPreview();
    [["ed-name", "name", false], ["ed-logic", "logic", true], ["ed-will", "willpower", true]]
        .forEach(([id, key, isNum]) => byId(id).oninput = e => { ed[key] = isNum ? num(e.target.value) : e.target.value; refresh(); });
    groupedInput(byId("ed-budget"), num(ed.budget), v => { ed.budget = v; refresh(); });
    groupedInput(byId("ed-maxcost"), Number.isFinite(ed.availability.allow.maxCost) ? ed.availability.allow.maxCost : 0, v => {
        if (v > 0) ed.availability.allow.maxCost = v; else delete ed.availability.allow.maxCost;
        refresh();
    });
    const presetItems = [
        ...DATA.presets.map(p => ({ id: p.id, name: p.name, desc: p.desc, group: "repo" })),
        ...store.localPresets.map(p => ({ id: p.id, name: p.name, desc: p.desc, group: "local" }))
    ];
    chipMulti(byId("ed-presets"), presetItems, ed.availability.presets, refresh,
        [{ id: "repo", name: "Пресеты репозитория" }, { id: "local", name: "Локальные пресеты мастера" }]);
    for (const [axis, get] of AXES) {
        for (const side of ["allow", "deny"]) {
            ed.availability[side][axis] = ed.availability[side][axis] || [];
            chipMulti(byId(`ed-${side}-${axis}`), get().map(x => ({ id: x.id, name: x.name, desc: x.desc })), ed.availability[side][axis], refresh);
        }
    }
    ed.availability.allow.ids = ed.availability.allow.ids || [];
    ed.availability.deny.ids = ed.availability.deny.ids || [];
    idPicker(byId("ed-allow-ids"), ed.availability.allow.ids, refresh);
    idPicker(byId("ed-deny-ids"), ed.availability.deny.ids, refresh);
    byId("ed-save").onclick = () => {
        const ch = store.characters.find(c => c.uid === editUid); if (!ch) return;
        Object.assign(ch, { name: ed.name.trim() || "Без имени", logic: num(ed.logic), willpower: num(ed.willpower),
            budget: num(ed.budget), availability: cleanAvailability(ed.availability), updatedAt: Date.now() });
        save(); toast("Персонаж сохранён", { kind: "ok" }); editUid = null; ed = null; emit();
    };
    byId("ed-cancel").onclick = () => { editUid = null; ed = null; renderEditor(); };
    byId("ed-aspreset").onclick = () => {
        const name = prompt("Название локального пресета:"); if (!name) return;
        store.localPresets.push({ id: "local_" + slugify(name), name, desc: "Создан из доступности «" + ed.name + "»",
            allow: cleanAvailability(ed.availability).allow, deny: cleanAvailability(ed.availability).deny });
        save(); toast("Пресет «" + name + "» сохранён локально", { kind: "ok" }); emit();
    };
    renderPreview();
}
function renderPreview() {
    const tmp = { ...ed, availability: cleanAvailability(ed.availability) };
    const res = resolveAvailability(tmp), all = allImplants();
    const ok = all.filter(i => isAvailable(i, res));
    byId("ed-preview").innerHTML = `<span class="big">${ok.length}</span> <span class="meta">из ${all.length} имплантов доступно</span>
    <details><summary>Показать список</summary><div class="card-tags">${ok.slice(0, 60).map(i => `<span class="chip chip-tag">${esc(i.name)}</span>`).join("")}${ok.length > 60 ? `<span class="chip">…ещё ${ok.length - 60}</span>` : ""}</div></details>`;
}
function renderPresets() {
    const box = byId("lp-list");
    box.innerHTML = `<div class="lib-item"><div><span class="name">Репозиторий</span>
    <div class="card-tags">${DATA.presets.map(p => `<span class="chip" title="${esc(p.desc || "")}">${esc(p.name)}</span>`).join("")}</div></div></div>` +
        (store.localPresets.length ? store.localPresets.map((p, i) => `<div class="lib-item">
      <div><span class="name">${esc(p.name)}</span> <span class="meta">${esc(p.desc || "")}</span></div>
      <button class="action action-danger" data-lp-del="${i}">Удалить</button></div>`).join("")
            : `<p class="meta">Локальных пресетов нет — собери доступность в редакторе персонажа и нажми «Сохранить как локальный пресет».</p>`);
    box.querySelectorAll("[data-lp-del]").forEach(b => b.onclick = () => {
        const i = Number(b.dataset.lpDel); const [snap] = store.localPresets.splice(i, 1); save(); emit();
        toast("Пресет удалён", { undo: () => { store.localPresets.splice(i, 0, snap); save(); emit(); } });
    });
}
const axisName = a => ({ sources: "Источники", vendors: "Вендоры", categories: "Категории", slots: "Части тела", legality: "Легальность", tags: "Теги" }[a] || a);