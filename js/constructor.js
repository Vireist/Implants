// Конструктор: схема тела, слоты, панель питания, расчёт, предупреждения
import { DATA, store, activeChar, byId, esc, fmt, num, computeTotals, canInstall, install, removeEntry, setCell,
    occupiedSlots, getImplant, allImplants, isAvailable, resolveAvailability, availableCount, describeRequirements,
    payloadFor, encodeCode, decodeCode, importPayload, parseMD, download, copyText, usedHomebrew, emit, clone, save,
    powerBalance, powerWarnings, isSource, needsPower, sourceCapacity, effectiveRisk, defaultSpec,
    riskName, powerName, isGM, POWER_KINDS } from "./core.js";
import { sourceChip, vendorChip, legalityChip, hbChip, cellChip, powerChip, powerStatusChip, tagChips, statsRow,
    toast, openDrawer, cellFields, riskNote } from "./ui.js";

let sel = null, mounted = false;
const cellPick = {};
const pickFor = im => (cellPick[im.id] = cellPick[im.id] || defaultSpec(im) || {});

export const Constructor = {
    mount() {
        if (mounted) return; mounted = true;
        DATA.slots.forEach(s => {
            const el = document.getElementById(s.svg);
            if (el) el.addEventListener("click", () => { sel = s.id; Constructor.update(); });
        });
        byId("export-file").onclick = () => {
            const ch = activeChar(); if (!ch) return toast("Нет активного персонажа", { kind: "error" });
            download(ch.name.replace(/\s+/g, "_") + "-build.json", JSON.stringify(payloadFor(ch, "build"), null, 2));
            toast("Сборка скачана", { kind: "ok" });
        };
        byId("export-code").onclick = async () => {
            const ch = activeChar(); if (!ch) return toast("Нет активного персонажа", { kind: "error" });
            const code = encodeCode(payloadFor(ch, "build"));
            byId("import-code").value = code; await copyText(code);
            toast("Код ISO2 скопирован", { kind: "ok" });
        };
        byId("import-code-btn").onclick = () => {
            try {
                const r = importPayload(decodeCode(byId("import-code").value), "код ISO2");
                reportImport(r); byId("import-code").value = "";
            } catch (e) { toast("Ошибка кода: " + e.message, { kind: "error" }); }
        };
        byId("import-file").onchange = async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try { reportImport(importPayload(f.name.endsWith(".md") ? parseMD(await f.text()) : JSON.parse(await f.text()), f.name)); }
            catch (err) { toast("Ошибка файла: " + err.message, { kind: "error" }); }
            e.target.value = "";
        };
    },
    update() {
        const ch = activeChar();
        const totals = ch ? computeTotals(ch, ch.installed) : null;
        renderChar(ch); renderBody(totals); renderSlotButtons(totals);
        renderBanner(ch); renderPower(ch); renderTotals(ch, totals); renderSlotPanel(ch, totals); renderWarnings(ch, totals);
    }
};

function reportImport(r) {
    if (r.kind === "character") {
        toast(`Персонаж «${r.ch.name}» импортирован` + (r.skipped ? ` · пропущено записей: ${r.skipped}` : ""), { kind: "ok" });
        sel = null; emit();
    } else if (r.kind === "homebrew") { toast(`Домашних имплантов: ${r.n}`, { kind: "ok" }); emit(); }
    else if (r.kind === "presets") { toast(`Пресетов импортировано: ${r.n}`, { kind: "ok" }); emit(); }
}

function renderChar(ch) {
    const p = byId("character-panel");
    if (!p) return;
    if (!ch) {
        p.innerHTML = `<h2>Персонаж</h2><p class="meta">Персонажей нет. Загрузи файл персонажа или код ISO2 на экране идентификации.</p>
      ${isGM() ? `<div class="actions"><a class="action" href="characters.html">＋ Создать персонажа</a></div>` : ""}`;
        return;
    }
    p.innerHTML = `<h2>Персонаж</h2>
    <div class="hud-readout">
      <div class="readout-row"><span>Имя</span><b>${esc(ch.name)}</b></div>
      <div class="readout-row"><span>Смекалка</span><b>${num(ch.logic)}</b></div>
      <div class="readout-row"><span>Сила воли</span><b>${num(ch.willpower)}</b></div>
      <div class="readout-row"><span>Бюджет</span><b>${fmt(ch.budget)}</b></div>
      <div class="readout-row"><span>Источник</span><b>${esc(ch.source || "файл")}</b></div>
    </div>
    <div class="actions">
      ${isGM() ? `<a class="action action-ghost" href="characters.html">Править / доступность</a>` : ""}
      <button class="action action-danger" id="reset-build">Сбросить сборку</button></div>
    <p class="hint">Сборка сохраняется автоматически.</p>`;
    byId("reset-build").onclick = () => {
        const snap = clone(ch.installed);
        ch.installed = ch.installed.filter(e => e.locked);
        ch.updatedAt = Date.now(); save(); emit();
        toast("Сборка сброшена (базовые импланты сохранены)", { undo: () => { ch.installed = snap; save(); emit(); } });
    };
}

function renderBody(totals) {
    DATA.slots.forEach(s => {
        const el = document.getElementById(s.svg); if (!el) return;
        el.classList.toggle("occupied", (totals?.slotUsage[s.id] || 0) > 0);
        el.classList.toggle("selected", s.id === sel);
    });
}
function renderSlotButtons(totals) {
    const box = byId("slot-buttons"); box.innerHTML = "";
    DATA.slots.forEach(s => {
        const b = document.createElement("button");
        b.className = "slot-button" + (s.id === sel ? " active" : "");
        b.textContent = `${s.name}: ${totals?.slotUsage[s.id] || 0}/${s.capacity}`;
        b.onclick = () => { sel = s.id; Constructor.update(); };
        box.appendChild(b);
    });
}
function renderBanner(ch) {
    const p = byId("avail-banner");
    if (!ch) { p.innerHTML = `<h2>Доступность</h2><p class="meta">Нет персонажа — нет контекста игры.</p>`; return; }
    const c = availableCount(ch);
    const presets = (ch.availability?.presets || []).map(id => [...DATA.presets, ...store.localPresets].find(x => x.id === id)?.name || id);
    p.innerHTML = `<h2>Доступность этапа</h2>
    <div class="hud-readout"><div class="readout-row"><span>Доступно имплантов</span><b style="color:var(--iz-teal)">${c.ok} / ${c.total}</b></div>
    <div class="readout-row"><span>Пресеты</span><b>${presets.length ? esc(presets.join(", ")) : "без ограничений"}</b></div></div>
    <p class="hint">Недоступные импланты скрыты. Установленные вне этапа остаются с предупреждением.${isGM() ? ` <a href="characters.html">Настроить →</a>` : ""}</p>`;
}
function renderPower(ch) {
    const p = byId("power-panel"); if (!p) return;
    if (!ch) { p.innerHTML = `<h2>Питание</h2><p class="meta">Нет персонажа.</p>`; return; }
    const b = powerBalance(ch);
    const rows = POWER_KINDS.map(k => {
        const need = b.demand[k], cap = b.supply[k];
        if (!need && !cap) return "";
        const pct = need ? Math.min(100, Math.round(Math.min(need, cap) / need * 100)) : 0;
        const short = need > cap;
        return `<div class="power-block">
      <div class="readout-row"><span>${esc(powerName(k))}</span>
        <b class="${short ? "danger" : ""}">нужно ${need} · ёмкость ${cap}</b></div>
      <div class="bar" title="Покрыто потребителей"><div class="bar-fill ${short ? "over" : ""}" style="width:${pct}%"></div></div>
      ${b.sources.filter(s => s.kind === k).map(s => `<div class="power-src">
        <span class="name">${esc(s.im.name)}</span>
        <span class="chip chip-dim">×${s.cap}</span>
        ${s.kind === "isotope" ? cellChip(s.im, s.entry) : ""}
        <span class="chip chip-dim">риск ${esc(riskName(s.risk))}</span></div>`).join("")}
      ${b.unpowered.filter(u => u.kind === k).map(u => `<div class="power-miss">⚠ «${esc(u.im.name)}» без питания</div>`).join("")}
    </div>`;
    }).join("");
    p.innerHTML = `<h2>Питание</h2>` + (rows || `<p class="meta">Ничего не требует внешнего питания: биоэлектрика и пассивное железо.</p>`) +
        `<p class="hint">Батарея и изотопная ячейка — такие же импланты (категория «Питание и батареи»). Источник не обязателен для установки: без него потребитель просто обесточен.</p>`;
}
function renderTotals(ch, t) {
    const p = byId("totals-panel");
    if (!ch) { p.innerHTML = `<h2>Расчёт</h2><p class="meta">—</p>`; return; }
    const pct = t.capacity > 0 ? Math.min(100, Math.round(t.load / t.capacity * 100)) : 100;
    const limited = t.budget > 0;
    p.innerHTML = `<h2>Расчёт</h2>
    <div class="hud-readout">
      <div class="readout-row"><span>Нейроёмкость</span><b>${t.capacity}</b></div>
      <div class="readout-row"><span>Нагрузка</span><b>${t.load}</b></div>
      <div class="bar"><div class="bar-fill ${t.overload > 0 ? "over" : ""}" style="width:${pct}%"></div></div>
      <div class="readout-row"><span>Перегруз</span><b class="${t.overload > 0 ? "danger" : ""}">${t.overload}</b></div>
      <div class="readout-row"><span>Стоимость</span><b>${fmt(t.cost)}</b></div>
      <div class="readout-row"><span>Остаток</span><b class="${limited && t.budgetLeft < 0 ? "danger" : ""}">${limited ? fmt(t.budgetLeft) : "—"}</b></div>
      <div class="readout-row"><span>Обслуживание</span><b>${fmt(t.maintenance)}/мес</b></div>
      <div class="readout-row"><span>Имплантов</span><b>${ch.installed.length}</b></div>
    </div>`;
}
function renderSlotPanel(ch, totals) {
    const p = byId("slot-panel");
    if (!sel) { p.innerHTML = `<h2>Слот</h2><p class="meta">Кликни по части тела или кнопке слота.</p>`; return; }
    const slot = DATA.slotsById[sel], used = totals?.slotUsage[sel] || 0;
    const entries = (ch?.installed || []).map((e, i) => ({ e, i })).filter(({ e }) => occupiedSlots(e).includes(sel));
    const pips = Array.from({ length: slot.capacity }, (_, i) => `<span class="pip ${i < used ? "pip-on" : ""}"></span>`).join("");
    let html = `<div class="slot-head"><h2>${esc(slot.name)}</h2>
    <div><span class="meta">Занято</span><span class="pips">${pips}</span><b>${used}/${slot.capacity}</b></div></div>
    <h3>Установлено</h3>`;
    if (!entries.length) html += `<p class="meta empty-note">Слот свободен.</p>`;
    else html += entries.map(({ e, i }) => {
        const im = getImplant(e.implant);
        const iso = isSource(im) && im.power.provides === "isotope";
        const occ = occupiedSlots(e).map(s => `<span class="chip">${esc(DATA.slotsById[s]?.name || s)}</span>`).join("");
        return `<div class="installed-item" data-item="${i}"><div class="installed-head">
      <div class="installed-title"><span class="name">${esc(im?.name || e.implant)}</span> ${im ? hbChip(im) : ""}</div>
      ${e.locked ? `<span class="chip badge-locked">🔒 базовый</span>` : `<button class="action action-danger" data-remove="${i}">Удалить</button>`}
    </div><div class="card-tags">${occ}${im ? `<span class="chip chip-dim">нагрузка ${num(im.neuralLoad)}</span>` : ""}
      ${im ? powerChip(im) : ""}${im ? `<span class="chip chip-dim" data-irisk>риск ${esc(riskName(effectiveRisk(im, e)))}</span>` : ""}
      ${iso ? `<span data-ichip>${cellChip(im, e)}</span>` : ""}
      ${needsPower(im) ? `<span data-ipwr>${powerStatusChip(im, ch)}</span>` : ""}</div>
    ${iso && !e.locked ? cellFields(im, e, `data-index="${i}"`) : ""}
    ${iso && !e.locked ? `<p class="cell-note" data-inote>${esc(riskNote(effectiveRisk(im, e)))}</p>` : ""}
    ${iso && e.locked ? `<p class="cell-note">Ячейка базового импланта зафиксирована мастером.</p>` : ""}
    </div>`;
    }).join("");
    html += `<h3>Доступные импланты</h3>`;
    if (!ch) html += `<p class="meta">Нужен активный персонаж.</p>`;
    else {
        const res = resolveAvailability(ch);
        const forSlot = allImplants().filter(i => i.slots.includes(sel));
        const visible = forSlot.filter(i => isAvailable(i, res));
        const hidden = forSlot.length - visible.length;
        if (!visible.length) html += `<p class="meta empty-note">Для этого слота нет доступных имплантов на текущем этапе.</p>`;
        html += visible.map(im => {
            const iso = isSource(im) && im.power.provides === "isotope";
            const spec = iso ? pickFor(im) : undefined;
            const check = canInstall(sel, im.id, ch, spec);
            const req = describeRequirements(im);
            const left = totals.budgetLeft - num(im.cost);
            return `<div class="implant-option ${check.ok ? "" : "disabled"}" data-card="${esc(im.id)}">
        <div class="card-head"><div class="card-title">
          <span class="name" data-open="${esc(im.id)}" style="cursor:pointer">${esc(im.name)}</span>
          <div class="card-sub">${esc(DATA.categoriesById[im.category]?.name || im.category)}</div></div>
          <div class="card-cost">${fmt(im.cost)}</div></div>
        <div class="card-tags">${sourceChip(im)}${vendorChip(im)}${legalityChip(im)}${hbChip(im)}${powerChip(im)}
          <span data-cpwr>${powerStatusChip(im, ch)}</span></div>
        <div data-stats>${statsRow(im, spec)}</div>
        ${iso ? `${cellFields(im, spec, `data-pick="${esc(im.id)}"`)}<p class="cell-note" data-note>${esc(riskNote(effectiveRisk(im, spec)))}</p>` : ""}
        ${isSource(im) ? `<p class="cell-note">Источник: отдаёт «${esc(powerName(im.power.provides))}» до ${sourceCapacity(im)} потребителям.</p>` : ""}
        ${needsPower(im) ? `<p class="cell-note">Требует источник «${esc(powerName(im.energy.type))}». Без него ставится, но обесточен — только предупреждение.</p>` : ""}
        ${req.length ? `<div class="requirements-block ${check.ok ? "" : "requirements-unmet"}" data-req><div class="requirements-title">Требования</div>${req.map(l => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
        <div class="block-reason" data-blockreason>${check.ok ? "" : check.reasons.map(r => `<div>⚠ ${esc(r)}</div>`).join("")}</div>
        <div class="option-footer"><div class="card-tags">${tagChips(im, 4)}
          ${totals.budget > 0 ? `<span class="chip ${left < 0 ? "chip-danger" : "chip-dim"}">остаток: ${fmt(left)}</span>` : ""}</div>
          <button class="action" data-install="${esc(im.id)}" ${check.ok ? "" : "disabled"} title="${esc(check.reasons.join("\n"))}">Установить</button></div>
      </div>`;
        }).join("");
        if (hidden > 0) html += `<p class="hint">＋ скрыто доступностью этапа: ${hidden}</p>`;
    }
    p.innerHTML = html;

    const refreshSide = () => {
        const t = computeTotals(ch, ch.installed);
        renderTotals(ch, t); renderWarnings(ch, t); renderPower(ch);
        p.querySelectorAll("[data-ipwr]").forEach(box => {
            const item = box.closest("[data-item]"); const e = ch.installed[Number(item.dataset.item)];
            const im = e ? getImplant(e.implant) : null; if (im) box.innerHTML = powerStatusChip(im, ch);
        });
        p.querySelectorAll("[data-cpwr]").forEach(box => {
            const im = getImplant(box.closest("[data-card]").dataset.card); if (im) box.innerHTML = powerStatusChip(im, ch);
        });
    };
    p.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => removeEntry(Number(b.dataset.remove)));
    p.querySelectorAll(".installed-item").forEach(item => {
        const i = Number(item.dataset.item), e = ch?.installed[i], im = e ? getImplant(e.implant) : null;
        if (!isSource(im) || im.power.provides !== "isotope") return;
        const patch = () => {
            const chip = item.querySelector("[data-ichip]"); if (chip) chip.innerHTML = cellChip(im, e);
            const rc = item.querySelector("[data-irisk]"); if (rc) rc.textContent = "риск " + riskName(effectiveRisk(im, e));
            const nt = item.querySelector("[data-inote]"); if (nt) nt.textContent = riskNote(effectiveRisk(im, e));
            refreshSide();
        };
        const text = item.querySelector(`.cell-text[data-index="${i}"]`), risk = item.querySelector(`.cell-risk[data-index="${i}"]`);
        if (text) text.addEventListener("input", () => { setCell(i, { cell: text.value }); patch(); });
        if (risk) risk.addEventListener("change", () => { setCell(i, { cellRisk: risk.value }); patch(); });
    });
    p.querySelectorAll("[data-card]").forEach(card => {
        const im = getImplant(card.dataset.card);
        if (!isSource(im) || im.power.provides !== "isotope") return;
        const spec = pickFor(im);
        const patch = () => {
            const check = canInstall(sel, im.id, ch, spec);
            card.querySelector("[data-stats]").innerHTML = statsRow(im, spec);
            const btn = card.querySelector("[data-install]");
            btn.disabled = !check.ok; btn.title = check.reasons.join("\n");
            card.querySelector("[data-blockreason]").innerHTML = check.ok ? "" : check.reasons.map(r => `<div>⚠ ${esc(r)}</div>`).join("");
            const rq = card.querySelector("[data-req]"); if (rq) rq.classList.toggle("requirements-unmet", !check.ok);
            const note = card.querySelector("[data-note]"); if (note) note.textContent = riskNote(effectiveRisk(im, spec));
            card.classList.toggle("disabled", !check.ok);
        };
        const text = card.querySelector(`.cell-text[data-pick="${im.id}"]`), risk = card.querySelector(`.cell-risk[data-pick="${im.id}"]`);
        if (text) text.addEventListener("input", () => { spec.cell = text.value; patch(); });
        if (risk) risk.addEventListener("change", () => { spec.cellRisk = risk.value; patch(); });
    });
    p.querySelectorAll("[data-install]").forEach(b => b.onclick = () => {
        const im = getImplant(b.dataset.install);
        const iso = isSource(im) && im.power.provides === "isotope";
        const r = install(sel, b.dataset.install, iso ? pickFor(im) : null);
        if (!r.ok) toast(r.reasons[0], { kind: "error" });
        else if (needsPower(im) && powerBalance(ch).spare[im.energy.type] < 0)
            toast(`«${im.name}» установлен, но без питания — поставь источник`, { kind: "info" });
    });
    p.querySelectorAll("[data-open]").forEach(el => el.onclick = () => openDrawer(el.dataset.open));
}
function renderWarnings(ch, totals) {
    const p = byId("warnings-panel");
    const msgs = [...(totals?.messages || [])];
    if (ch) {
        msgs.push(...powerWarnings(ch));
        const res = resolveAvailability(ch);
        ch.installed.forEach(e => {
            const im = getImplant(e.implant);
            if (im && !isAvailable(im, res)) msgs.push({ severity: "warning", message: `«${im.name}» установлен вне текущей доступности этапа.` });
        });
        if (usedHomebrew(ch).length) msgs.push({ severity: "info", message: "В сборке есть домашние импланты: они поедут внутри кода ISO2 и файлов сборки." });
    }
    p.innerHTML = `<h2>Предупреждения</h2>` + (msgs.length
        ? msgs.map(m => `<div class="warning-item ${esc(m.severity)}">${esc(m.message)}</div>`).join("")
        : `<p class="meta">Нет активных предупреждений.</p>`);
}