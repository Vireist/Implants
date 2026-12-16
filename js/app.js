// Точка входа: страница по маркеру, шапка, режим мастера, шлюз на конструкторе
import { loadData, loadStore, seed, store, activeChar, setActive, save, bus, byId, esc, availableCount,
    newChar, importPayload, parseMD, decodeCode, pending, isGM, setGM } from "./core.js";
import { closeDrawer, toast } from "./ui.js";

const PAGES = [
    { mark: "body-svg", mod: "./constructor.js", key: "Constructor" },
    { mark: "catalog-grid", mod: "./catalog.js", key: "Catalog" },
    { mark: "forge-form", mod: "./editor.js", key: "Editor" },
    { mark: "chars-grid", mod: "./characters.js", key: "Characters" }
];
const GM_PAGES = ["editor.html", "characters.html"];
const pageName = () => location.pathname.split("/").pop() || "index.html";
let view = null;

function header() {
    const gm = isGM();
    document.querySelectorAll("[data-gm]").forEach(el => { el.hidden = !gm; });
    const strip = byId("gm-strip"); if (strip) strip.hidden = !gm;
    const gmBtn = byId("hdr-gm");
    if (gmBtn) { gmBtn.textContent = gm ? "⚙ СКРЫТЬ" : "⚙ МАСТЕРУ"; gmBtn.classList.toggle("on", gm); }
    const sel = byId("hdr-char");
    if (sel) sel.innerHTML = store.characters.length
        ? store.characters.map(c => `<option value="${esc(c.uid)}" ${c.uid === store.activeUid ? "selected" : ""}>${esc(c.name)}</option>`).join("")
        : `<option value="">нет персонажей</option>`;
    const ch = activeChar();
    const av = byId("hdr-avail");
    if (av) { const c = ch ? availableCount(ch) : null; av.textContent = c ? `ДОСТУПНО ${c.ok}/${c.total}` : "НЕТ ПЕРСОНАЖА"; }
    const cur = pageName();
    document.querySelectorAll(".top-bar nav a, .gm-strip a").forEach(a => a.classList.toggle("active", a.getAttribute("href") === cur));
}
function gate() {
    const g = byId("char-gate"), m = byId("main-content");
    if (!g || !m) return;
    const ch = activeChar();
    g.hidden = Boolean(ch); m.hidden = !ch;
    const cancel = byId("gate-cancel"); if (cancel) cancel.hidden = !ch;
}
function render() { header(); gate(); if (view) view.update(); }
function gateErr(msg) {
    const b = byId("gate-error"); if (!b) return;
    b.hidden = !msg; b.textContent = msg ? "ОШИБКА ЧТЕНИЯ: " + msg : "";
}
async function gateFile(f) {
    try {
        const p = f.name.endsWith(".md") ? parseMD(await f.text()) : JSON.parse(await f.text());
        const r = importPayload(p, f.name);
        gateErr(""); render();
        if (r.kind !== "character") toast("Импортировано: " + r.n, { kind: "ok" });
    } catch (e) { gateErr(e.message); }
}

async function boot() {
    try { await loadData(); }
    catch (e) {
        const m = document.querySelector("main");
        if (m) m.innerHTML = `<pre class="fatal">ОШИБКА ЗАГРУЗКИ ДАННЫХ: ${esc(e.message)}\n\nПроверь config/sources.json, vendors.json, legality.json, tags.json, availability.json и rules.json.</pre>`;
        return;
    }
    loadStore();
    // прямая ссылка на мастерский раздел = осознанный вход, режим включается сам
    if (GM_PAGES.includes(pageName()) && !isGM()) { store.settings.gm = true; save(); }
    bus.fn = render;

    const sel = byId("hdr-char");
    if (sel) sel.onchange = e => { if (e.target.value) setActive(e.target.value); };
    const gmBtn = byId("hdr-gm");
    if (gmBtn) gmBtn.onclick = () => {
        const next = !isGM();
        setGM(next);
        if (!next && GM_PAGES.includes(pageName())) location.href = "index.html";
        else if (next) toast("Раздел мастера открыт: мастерская и персонажи", { kind: "info" });
    };
    const gmExit = byId("gm-exit");
    if (gmExit) gmExit.onclick = () => {
        setGM(false);
        if (GM_PAGES.includes(pageName())) location.href = "index.html";
    };

    const page = PAGES.find(p => byId(p.mark));
    if (page) { const m = await import(page.mod); view = m[page.key]; view.mount(); }

    const gf = byId("gate-file");
    if (gf) {
        gf.onchange = async e => { const f = e.target.files?.[0]; if (f) await gateFile(f); e.target.value = ""; };
        byId("gate-demo").onclick = () => { seed(); render(); };
        const manual = byId("gate-manual");
        if (manual) manual.onclick = () => {
            const ch = newChar(); store.characters.push(ch); store.activeUid = ch.uid; save();
            sessionStorage.setItem("iz.edit", ch.uid);
            location.href = "characters.html";
        };
        byId("gate-code-btn").onclick = () => {
            try {
                const r = importPayload(decodeCode(byId("gate-code").value), "код ISO2");
                byId("gate-code").value = ""; gateErr(""); render();
                if (r.kind !== "character") toast("Импортировано: " + r.n, { kind: "ok" });
            } catch (e) { gateErr(e.message); }
        };
        byId("gate-cancel").onclick = () => { if (activeChar()) render(); };
        const dz = byId("gate-dropzone");
        if (dz) {
            dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("dragover"); });
            dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
            dz.addEventListener("drop", async e => {
                e.preventDefault(); dz.classList.remove("dragover");
                const f = e.dataTransfer?.files?.[0]; if (f) await gateFile(f);
            });
        }
    }
    const back = byId("drawer-backdrop");
    if (back) back.onclick = closeDrawer;
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
    render();
}
boot();