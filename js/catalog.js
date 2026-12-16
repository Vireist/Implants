// Каталог: фильтры по всем осям, контекст игры, сохранённые виды, drawer
import { DATA, store, byId, esc, fmt, allImplants, isAvailable, resolveAvailability, activeChar, save } from "./core.js";
import { implantCard, openDrawer, toast } from "./ui.js";

const F = { q: "", category: "", source: "", vendor: "", legality: "", slot: "", tag: "", maxPrice: 0, sort: "name", context: false, hb: true };
let mounted = false, maxCost = 500000;

function fillSelect(id, items, all) {
    byId(id).innerHTML = `<option value="">${all}</option>` + items.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
}
export const Catalog = {
    mount() {
        if (mounted) return; mounted = true;
        maxCost = Math.ceil(Math.max(...allImplants().map(i => i.cost), 100000) / 50000) * 50000;
        F.maxPrice = maxCost;
        const price = byId("cat-price"); price.max = maxCost; price.value = maxCost;
        fillSelect("cat-category", DATA.categories, "Все категории");
        fillSelect("cat-source", DATA.sources, "Все источники");
        fillSelect("cat-vendor", DATA.vendors, "Все вендоры");
        fillSelect("cat-legality", DATA.legality, "Любая легальность");
        fillSelect("cat-slot", DATA.slots, "Все слоты");
        fillSelect("cat-tag", DATA.tags, "Все теги");
        const bind = (id, key, ev = "change") => byId(id).addEventListener(ev, e => {
            F[key] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
            if (key === "maxPrice") F.maxPrice = Number(e.target.value);
            Catalog.update();
        });
        bind("cat-search", "q", "input"); bind("cat-category", "category"); bind("cat-source", "source");
        bind("cat-vendor", "vendor"); bind("cat-legality", "legality"); bind("cat-slot", "slot");
        bind("cat-tag", "tag"); bind("cat-sort", "sort"); bind("cat-price", "maxPrice", "input");
        bind("cat-context", "context"); bind("cat-hb", "hb");
        byId("cat-clear").onclick = () => {
            Object.assign(F, { q: "", category: "", source: "", vendor: "", legality: "", slot: "", tag: "", maxPrice: maxCost, sort: "name", context: false, hb: true });
            syncInputs(); Catalog.update();
        };
        byId("cat-view-save").onclick = () => {
            const name = prompt("Название сохранённого вида:"); if (!name) return;
            store.settings.views.push({ name, f: { ...F } }); save(); renderViews();
            toast("Вид «" + name + "» сохранён", { kind: "ok" });
        };
        byId("cat-views").onchange = e => {
            const v = store.settings.views[Number(e.target.value)]; if (!v) return;
            Object.assign(F, v.f); syncInputs(); Catalog.update(); toast("Вид «" + v.name + "» применён");
        };
        byId("cat-view-del").onclick = () => {
            const raw = byId("cat-views").value;
            if (raw === "") return;
            const i = Number(raw);
            const v = store.settings.views[i]; if (!v) return;
            store.settings.views.splice(i, 1); save(); renderViews();
            toast("Вид удалён", { undo: () => { store.settings.views.splice(i, 0, v); save(); renderViews(); } });
        };
        byId("catalog-grid").addEventListener("click", e => {
            const card = e.target.closest("[data-open]"); if (card) openDrawer(card.dataset.open);
        });
        renderViews(); syncInputs();
    },
    update() {
        const m = Math.ceil(Math.max(...allImplants().map(i => i.cost), 100000) / 50000) * 50000;
        if (m !== maxCost) {
            const atTop = F.maxPrice >= maxCost;
            maxCost = m; byId("cat-price").max = m;
            if (atTop) { F.maxPrice = m; byId("cat-price").value = m; }
        }
        byId("cat-price-out").textContent = F.maxPrice >= maxCost ? "без лимита" : fmt(F.maxPrice);
        const ch = activeChar();
        let list = allImplants().filter(i => F.hb || !i.homebrew);
        if (F.context && ch) { const res = resolveAvailability(ch); list = list.filter(i => isAvailable(i, res)); }
        const q = F.q.toLowerCase().trim();
        list = list.filter(i =>
            (!F.category || i.category === F.category) && (!F.source || i.source === F.source) &&
            (!F.vendor || i.vendor === F.vendor) && (!F.legality || i.legality === F.legality) &&
            (!F.slot || i.slots.includes(F.slot)) && (!F.tag || i.tags.includes(F.tag)) &&
            (F.maxPrice >= maxCost || i.cost <= F.maxPrice) &&
            (!q || [i.name, i.id, i.description, ...(i.tags || [])].join(" ").toLowerCase().includes(q)));
        const sorters = { name: (a, b) => a.name.localeCompare(b.name, "ru"), "price-asc": (a, b) => a.cost - b.cost,
            "price-desc": (a, b) => b.cost - a.cost, "load-desc": (a, b) => b.neuralLoad - a.neuralLoad };
        list.sort(sorters[F.sort] || sorters.name);
        byId("cat-count").textContent = `${list.length} шт${F.context ? " · контекст: " + (ch?.name || "нет персонажа") : " · общий список"}`;
        byId("catalog-grid").innerHTML = list.length ? list.map(im => implantCard(im)).join("")
            : `<div class="panel">Ничего не найдено. Смягчи фильтры или выключи контекст игры.</div>`;
    }
};
function syncInputs() {
    byId("cat-search").value = F.q; byId("cat-category").value = F.category; byId("cat-source").value = F.source;
    byId("cat-vendor").value = F.vendor; byId("cat-legality").value = F.legality; byId("cat-slot").value = F.slot;
    byId("cat-tag").value = F.tag; byId("cat-sort").value = F.sort; byId("cat-price").value = F.maxPrice;
    byId("cat-context").checked = F.context; byId("cat-hb").checked = F.hb;
}
function renderViews() {
    byId("cat-views").innerHTML = `<option value="">Сохранённые виды…</option>` +
        store.settings.views.map((v, i) => `<option value="${i}">${esc(v.name)}</option>`).join("");
}