// Общие компоненты: чипы питания, карточки, drawer, редактор ячейки, тосты
import { DATA, store, esc, fmt, num, getImplant, allImplants, isHomebrew, activeChar, canInstall, install,
    describeRequirements, mdToHtml, byId, pending, energyName, riskName, powerName, isSource, needsPower,
    sourceCapacity, cellLabelOf, effectiveRisk, defaultSpec, powerBalance, isGM, ENERGY_RISKS, CELL_SUGGESTIONS } from "./core.js";

export const RISK_NOTE = {
    none: "Не фонит: изотопного следа нет, дозиметры молчат.",
    low: "Слабый фон: бытовые дозиметры не видят, антирады не нужны.",
    medium: "Заметный фон: рамки на кордоне пищат, антирады желательны.",
    high: "Сильный фон: дозиметры блокпостов видят носителя, нужны антирады или защитный модуль."
};
export const riskNote = r => RISK_NOTE[r] || RISK_NOTE.low;

export const sourceChip = im => `<span class="chip src-${esc(im.source)}">${esc(DATA.sourcesById[im.source]?.name || im.source)}</span>`;
export const vendorChip = im => `<span class="chip chip-vendor">${esc(DATA.vendorsById[im.vendor]?.name || im.vendor)}</span>`;
export const legalityChip = im => `<span class="chip leg-${esc(im.legality)}">${esc(DATA.legalityById[im.legality]?.name || im.legality)}</span>`;
export const hbChip = im => isHomebrew(im.id) ? `<span class="chip chip-hb">домашний</span>` : "";
export const cellChip = (im, spec) => isSource(im) && im.power.provides === "isotope"
    ? `<span class="chip chip-cell-${esc(effectiveRisk(im, spec))}">${esc(cellLabelOf(im, spec))}</span>` : "";
export const powerChip = im => isSource(im)
    ? `<span class="chip chip-source">Источник: ${esc(powerName(im.power.provides))} ×${sourceCapacity(im)}</span>`
    : needsPower(im) ? `<span class="chip chip-need">Требует: ${esc(powerName(im.energy.type))}</span>`
        : im?.energy?.type === "bioelectric" ? `<span class="chip chip-dim">Питание от тела</span>` : "";
export const tagChips = (im, max = 99) => (im.tags || []).slice(0, max)
    .map(t => `<span class="chip chip-tag" title="${esc(DATA.tagsById[t]?.desc || "")}">${esc(DATA.tagsById[t]?.name || t)}</span>`).join("");
export const riskClass = r => r === "high" ? "risk-high" : r === "medium" ? "risk-medium" : r && r !== "none" ? "risk-low" : "";

export function statsRow(im, spec) {
    const bonus = num(im.capacityBonus), risk = effectiveRisk(im, spec);
    return `<div class="card-stats">
    <div class="stat"><span>Нагрузка</span><b>${num(im.neuralLoad)}</b></div>
    <div class="stat"><span>Бонус НЕ</span><b>${bonus > 0 ? "+" + bonus : bonus}</b></div>
    <div class="stat"><span>Сервис/мес</span><b>${fmt(im.maintenance)}</b></div>
    <div class="stat ${riskClass(risk)}"><span>Риск</span><b>${esc(riskName(risk))}</b></div>
  </div>`;
}

export function ensureCellList() {
    if (byId("cell-suggestions")) return;
    const dl = document.createElement("datalist");
    dl.id = "cell-suggestions";
    dl.innerHTML = CELL_SUGGESTIONS.map(s => `<option value="${esc(s)}"></option>`).join("");
    document.body.appendChild(dl);
}
export function cellFields(im, spec, attrs = "") {
    ensureCellList();
    const label = String(spec?.cell ?? defaultSpec(im)?.cell ?? "");
    const risk = effectiveRisk(im, spec);
    return `<div class="cell-edit">
    <input class="cell-text" type="text" list="cell-suggestions" autocomplete="off" ${attrs}
      placeholder="Ячейка любая: чистая, грязная, трофейная, Рев. 5-Х…" value="${esc(label)}"/>
    <select class="cell-risk" ${attrs}>${ENERGY_RISKS.map(r => `<option value="${r}" ${r === risk ? "selected" : ""}>Риск: ${esc(riskName(r))}</option>`).join("")}</select>
  </div>`;
}
export function powerStatusChip(im, ch) {
    if (!needsPower(im)) return "";
    const b = powerBalance(ch), k = im.energy.type;
    return b.spare[k] > 0
        ? `<span class="chip chip-cell-low">питается · запас ${b.spare[k]}</span>`
        : `<span class="chip chip-cell-high">нет питания</span>`;
}

export function implantCard(im, spec) {
    const slots = (im.slots || []).map(s => DATA.slotsById[s]?.name || s).join(", ") || "—";
    const extra = (im.extraOccupies || []).map(s => DATA.slotsById[s]?.name || s).join(", ");
    const req = describeRequirements(im);
    const rows = [
        ["Слоты", slots],
        extra ? ["Доп. занимает", extra] : null,
        isSource(im) ? ["Отдаёт питание", `${powerName(im.power.provides)} · до ${sourceCapacity(im)} потребителей`] : null,
        needsPower(im) ? ["Требует питания", powerName(im.energy.type)] : null,
        im.energy?.type === "bioelectric" ? ["Питание", "от тела носителя"] : null,
        im.subscription ? ["Подписка", "требуется"] : null,
        im.maxInstallations ? ["Лимит", im.maxInstallations] : null,
        req.length ? ["Требования", req.join("; ")] : null
    ].filter(Boolean);
    return `<article class="catalog-card" data-open="${esc(im.id)}">
    <div class="card-head">
      <div class="card-title"><span class="name">${esc(im.name)}</span>
        <div class="card-sub">${esc(DATA.categoriesById[im.category]?.name || im.category)}</div></div>
      <div class="card-cost">${fmt(im.cost)}</div>
    </div>
    <div class="card-tags">${sourceChip(im)}${vendorChip(im)}${legalityChip(im)}${hbChip(im)}${powerChip(im)}</div>
    ${statsRow(im, spec)}
    <div class="card-rows">${rows.map(([l, v]) => `<div class="card-row"><span>${esc(l)}</span><span>${esc(String(v))}</span></div>`).join("")}</div>
    <div class="card-tags">${tagChips(im)}</div>
  </article>`;
}

let drawerId = null, drawerSpec = null;

export function openDrawer(id, keepState = false) {
    const im = getImplant(id); if (!im) return;
    const d = byId("drawer"), back = byId("drawer-backdrop");
    const scroll = keepState ? d.scrollTop : 0;
    if (!keepState || drawerId !== id) { drawerId = id; drawerSpec = defaultSpec(im) || {}; }
    const ch = activeChar();
    const iso = isSource(im) && im.power.provides === "isotope";
    const slotBtns = (im.slots || []).map(s => {
        const c = ch ? canInstall(s, im.id, ch, drawerSpec) : { ok: false, reasons: ["Нет активного персонажа."] };
        return `<button class="action" data-dinstall="${esc(s)}" ${c.ok ? "" : "disabled"} title="${esc(c.reasons.join("\n"))}">→ ${esc(DATA.slotsById[s]?.name || s)}</button>`;
    }).join("");
    const powerBlock = isSource(im) ? `
      <h3 style="margin-top:14px">Источник питания</h3>
      <p class="cell-note">Отдаёт «${esc(powerName(im.power.provides))}» максимум ${sourceCapacity(im)} потребителям. Сам ничего не требует.</p>
      ${iso ? cellFields(im, drawerSpec, "data-dcell") + `<p class="cell-note" data-dnote>${esc(riskNote(effectiveRisk(im, drawerSpec)))}</p>
      <p class="hint">Ячейка — такой же имплант. Какая именно — решаешь ты: подпись и риск правятся здесь и в сборке.</p>` : ""}`
        : needsPower(im) ? `
      <h3 style="margin-top:14px">Питание</h3>
      <p class="cell-note">Требует установленный источник «${esc(powerName(im.energy.type))}». Без него имплант ставится, но не работает — будет предупреждение.</p>
      <div class="card-tags">${powerStatusChip(im, ch)}</div>` : "";
    d.innerHTML = `
    <button class="action action-ghost drawer-close" data-dclose>✕ Закрыть</button>
    <h2>${esc(im.name)}</h2>
    <div class="card-tags">${sourceChip(im)}${vendorChip(im)}${legalityChip(im)}${hbChip(im)}${powerChip(im)}
      <span class="chip">${esc(DATA.categoriesById[im.category]?.name || im.category)}</span>
      ${iso ? `<span data-dcellchip>${cellChip(im, drawerSpec)}</span>` : ""}</div>
    <div class="card-cost" style="font-size:20px;margin:10px 0">${fmt(im.cost)}</div>
    <div data-dstats>${statsRow(im, drawerSpec)}</div>
    <div class="card-tags">${tagChips(im)}</div>
    ${describeRequirements(im).length ? `<div class="requirements-block"><div class="requirements-title">Требования</div>${describeRequirements(im).map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
    <div class="description">${mdToHtml(im.description || "")}</div>
    ${powerBlock}
    <h3 style="margin-top:14px">Установить${ch ? " · " + esc(ch.name) : ""}</h3>
    <div class="actions">${slotBtns || '<span class="meta">нет слотов</span>'}</div>
    ${isGM() ? `<div class="actions"><button class="action action-ghost" data-dforge="${esc(im.id)}">Открыть в мастерской</button></div>` : ""}`;
    const patch = () => {
        d.querySelector("[data-dstats]").innerHTML = statsRow(im, drawerSpec);
        const chip = d.querySelector("[data-dcellchip]"); if (chip) chip.innerHTML = cellChip(im, drawerSpec);
        const note = d.querySelector("[data-dnote]"); if (note) note.textContent = riskNote(effectiveRisk(im, drawerSpec));
        d.querySelectorAll("[data-dinstall]").forEach(b => {
            const c = ch ? canInstall(b.dataset.dinstall, im.id, ch, drawerSpec) : { ok: false, reasons: ["Нет активного персонажа."] };
            b.disabled = !c.ok; b.title = c.reasons.join("\n");
        });
    };
    const text = d.querySelector(".cell-text[data-dcell]"), risk = d.querySelector(".cell-risk[data-dcell]");
    if (text) text.addEventListener("input", () => { drawerSpec.cell = text.value; patch(); });
    if (risk) risk.addEventListener("change", () => { drawerSpec.cellRisk = risk.value; patch(); });
    d.querySelector("[data-dclose]").onclick = closeDrawer;
    d.querySelectorAll("[data-dinstall]").forEach(b => b.onclick = () => {
        const r = install(b.dataset.dinstall, im.id, drawerSpec);
        if (!r.ok) toast(r.reasons[0], { kind: "error" }); else { toast(im.name + " установлен", { kind: "ok" }); openDrawer(id, true); }
    });
    const forgeBtn = d.querySelector("[data-dforge]");
    if (forgeBtn) forgeBtn.onclick = () => { pending.forgeId = im.id; closeDrawer(); location.href = "editor.html"; };
    back.hidden = false; d.classList.add("open"); d.scrollTop = scroll;
}
export function closeDrawer() { byId("drawer").classList.remove("open"); byId("drawer-backdrop").hidden = true; drawerId = null; }

export function toast(msg, { kind = "info", undo = null, timeout = 6000 } = {}) {
    const box = byId("toasts"), el = document.createElement("div");
    el.className = "toast toast-" + kind;
    el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? `<button class="toast-undo">Вернуть</button>` : "");
    if (undo) el.querySelector(".toast-undo").onclick = () => { undo(); el.remove(); };
    box.appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 320); }, timeout);
}

export function chipMulti(el, items, selected, onChange, groups = null) {
    let html = "", lastG = null;
    for (const it of items) {
        if (groups && it.group !== lastG) {
            lastG = it.group;
            html += `<div class="chip-group-label">${esc(groups.find(g => g.id === it.group)?.name || it.group || "")}</div>`;
        }
        html += `<button type="button" class="toggle-chip ${selected.includes(it.id) ? "on" : ""}" data-id="${esc(it.id)}" title="${esc(it.desc || "")}">${esc(it.name)}</button>`;
    }
    el.innerHTML = html || '<span class="meta">пусто</span>';
    el.querySelectorAll(".toggle-chip").forEach(b => b.onclick = () => {
        const i = selected.indexOf(b.dataset.id);
        if (i >= 0) selected.splice(i, 1); else selected.push(b.dataset.id);
        b.classList.toggle("on"); onChange && onChange();
    });
}

export function idPicker(el, selected, onChange) {
    el.innerHTML = `<div class="idpick-selected"></div><input class="idpick-search" type="text" placeholder="Поиск импланта…"/><div class="idpick-list"></div>`;
    const sel = el.querySelector(".idpick-selected"), inp = el.querySelector(".idpick-search"), list = el.querySelector(".idpick-list");
    const drawSel = () => {
        sel.innerHTML = selected.map(id => `<span class="chip chip-id">${esc(getImplant(id)?.name || id)}<button type="button" data-rm="${esc(id)}">×</button></span>`).join("") || '<span class="meta">пусто</span>';
        sel.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
            selected.splice(selected.indexOf(b.dataset.rm), 1); drawSel(); drawList(); onChange && onChange();
        });
    };
    const drawList = () => {
        const q = inp.value.toLowerCase().trim();
        const items = allImplants().filter(i => !selected.includes(i.id) && (!q || i.name.toLowerCase().includes(q) || i.id.includes(q))).slice(0, 8);
        list.innerHTML = items.map(i => `<button type="button" class="idpick-item" data-add="${esc(i.id)}">${esc(i.name)} <span class="meta">${esc(i.id)}</span></button>`).join("");
        list.querySelectorAll("[data-add]").forEach(b => b.onclick = () => {
            selected.push(b.dataset.add); inp.value = ""; drawSel(); drawList(); onChange && onChange();
        });
    };
    inp.oninput = drawList; drawSel(); drawList();
}

export function groupedInput(inp, initial, onChange) {
    const draw = digits => { inp.value = digits ? Number(digits).toLocaleString("ru-RU") : ""; };
    draw(String(initial ?? 0).replace(/\D/g, ""));
    inp.addEventListener("input", () => {
        const caret = inp.selectionStart ?? inp.value.length;
        const digitsBefore = inp.value.slice(0, caret).replace(/\D/g, "").length;
        const digits = inp.value.replace(/\D/g, "").slice(0, 12);
        draw(digits);
        let pos = 0, seen = 0;
        while (pos < inp.value.length && seen < digitsBefore) { if (/\d/.test(inp.value[pos])) seen++; pos++; }
        inp.setSelectionRange(pos, pos);
        onChange(digits ? Number(digits) : 0);
    });
}