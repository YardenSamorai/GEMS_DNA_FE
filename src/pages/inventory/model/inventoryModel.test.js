import {
  activeFilterChips,
  applyChipRemoval,
  buildClientOptions,
  buildPairGroups,
  buildShapeOptions,
  emptyFilters,
  filterItems,
  filtersForAccess,
  itemImages,
  itemsForMode,
  locationAccessOf,
  normalizeCatalogJewelry,
  normalizeStone,
  parseMeasurements,
  sortItems,
  whereaboutsOf,
} from "./inventoryModel";
import { buildUrlParams, convertPriceUnits, hasInventoryParams, parseUrlState } from "./inventoryUrl";
import { parseSmartSearch } from "../helpers/constants";
import { buildSkuIndex, parseSkuQuery } from "../../../utils/skuQuery";

const stone = (over) =>
  normalizeStone(
    {
      sku: "T1",
      shape: "CU",
      category: "Emerald",
      weightCt: 2,
      priceTotal: 10000,
      pricePerCt: 5000,
      measurements: "8.10-7.20-4.00",
      lab: "GRS",
      treatment: "Minor",
      location: "New York",
      groupingType: "Single",
      ...over,
    },
    0
  );

const NO_SKU = { terms: [], unknown: [] };
const ctx = (over = {}) => ({
  mode: "gemstones",
  filters: emptyFilters(),
  skuQuery: NO_SKU,
  smartSearch: "",
  parsedSearch: parseSmartSearch(""),
  priceMode: "neto",
  stoneTags: {},
  ...over,
});

describe("normalizeStone", () => {
  it("drops N/A labs and origins and coerces numbers", () => {
    const s = normalizeStone({ sku: "A", lab: "n/a", origin: "N/A", weightCt: "1.5", ratio: "" }, 3);
    expect(s.id).toBe(3);
    expect(s.lab).toBeNull();
    expect(s.origin).toBeNull();
    expect(s.weightCt).toBe(1.5);
    expect(s.ratio).toBeNull();
  });
});

describe("parseMeasurements", () => {
  it("reads length and width", () => {
    expect(parseMeasurements("11.92-7.85-5.60")).toEqual({ length: 11.92, width: 7.85, depth: 5.6 });
    expect(parseMeasurements("")).toEqual({ length: null, width: null, depth: null });
  });
});

describe("itemsForMode", () => {
  it("splits diamonds from gemstones", () => {
    const d = stone({ sku: "D1", category: "Diamond" });
    const e = stone({ sku: "E1" });
    expect(itemsForMode("diamonds", [d, e], []).map((s) => s.sku)).toEqual(["D1"]);
    expect(itemsForMode("gemstones", [d, e], []).map((s) => s.sku)).toEqual(["E1"]);
  });
});

describe("filterItems", () => {
  const a = stone({ sku: "A", weightCt: 1, measurements: "6-5-3", lab: "GIA", location: "Hong Kong" });
  const b = stone({ sku: "B", weightCt: 3, measurements: "10-8-5", lab: "GRS" });
  const items = [a, b];

  it("applies carat ranges", () => {
    const f = { ...emptyFilters(), minCarat: "2" };
    expect(filterItems(items, ctx({ filters: f })).map((s) => s.sku)).toEqual(["B"]);
  });

  it("applies length from measurements", () => {
    const f = { ...emptyFilters(), maxLength: "7" };
    expect(filterItems(items, ctx({ filters: f })).map((s) => s.sku)).toEqual(["A"]);
  });

  it("matches labs case-insensitively", () => {
    const f = { ...emptyFilters(), lab: ["gia"] };
    expect(filterItems(items, ctx({ filters: f })).map((s) => s.sku)).toEqual(["A"]);
  });

  it("matches exact SKUs from a pasted list", () => {
    const skuQuery = parseSkuQuery("b", buildSkuIndex(items.map((s) => s.sku)));
    expect(filterItems(items, ctx({ skuQuery })).map((s) => s.sku)).toEqual(["B"]);
  });

  it("treats 'Empty' grouping as no grouping", () => {
    const c = stone({ sku: "C", groupingType: "" });
    const f = { ...emptyFilters(), groupingType: ["Empty"] };
    expect(filterItems([a, c], ctx({ filters: f })).map((s) => s.sku)).toEqual(["C"]);
  });

  it("filters by client tag", () => {
    const f = { ...emptyFilters(), tag: ["VIP"] };
    const tags = { B: [{ id: 1, name: "VIP" }] };
    expect(filterItems(items, ctx({ filters: f, stoneTags: tags })).map((s) => s.sku)).toEqual(["B"]);
  });

  it("uses smart search terms", () => {
    const parsed = parseSmartSearch("3ct");
    expect(filterItems(items, ctx({ smartSearch: "3ct", parsedSearch: parsed })).map((s) => s.sku)).toEqual(["B"]);
  });

  it("filters by the client holding the stone on memo", () => {
    const m1 = stone({ sku: "M1", exactLocation: "Acme  Jewels", onMemo: true });
    const m2 = stone({ sku: "M2", exactLocation: "Other Store", onMemo: true });
    const house = stone({ sku: "H1", exactLocation: "Acme Jewels", onMemo: false });
    const f = { ...emptyFilters(), client: ["Acme Jewels"] };
    expect(filterItems([m1, m2, house], ctx({ filters: f })).map((s) => s.sku)).toEqual(["M1"]);
  });

  it("filters jewelry by the client holding the piece on memo", () => {
    const piece = (sku, location, onMemo) =>
      normalizeCatalogJewelry({ model_number: sku, jewelry_type: "Ring", exact_location: location, on_memo: onMemo }, 0);
    const out = piece("R1", "Itamar Alpert - JN", true);
    const home = piece("R2", "Jewelry New York - JN", false);
    const f = { ...emptyFilters(), client: ["Itamar Alpert - JN"] };
    expect(filterItems([out, home], ctx({ mode: "jewelry", filters: f })).map((j) => j.sku)).toEqual(["R1"]);
    expect(buildClientOptions([out, home])).toEqual([{ name: "Itamar Alpert - JN", count: 1, carats: 0 }]);
  });
});

describe("stone whereabouts", () => {
  const barakMemo = stone({ sku: "M", exactLocation: "Acme Jewels", branch: "New York", onMemo: true });
  const appMemo = stone({ sku: "A", exactLocation: "Eshed - NY", branch: "New York", appMemo: { id: 7, number: "M-7", company: "Beta Co" } });
  const held = stone({ sku: "H", exactLocation: "Eshed - NY", branch: "New York", onHold: true, holder: "Ohad" });
  const home = stone({ sku: "S", exactLocation: "Eshed - NY", branch: "New York" });

  it("says where each stone is, most precise place first", () => {
    expect(whereaboutsOf(barakMemo)).toEqual({ status: "memo", place: "Acme Jewels" });
    expect(whereaboutsOf(appMemo)).toEqual({ status: "memo", place: "Beta Co" });
    expect(whereaboutsOf(held)).toEqual({ status: "hold", place: "Ohad" });
    expect(whereaboutsOf(home)).toEqual({ status: "house", place: "Eshed - NY" });
  });

  it("falls back to the branch, or nothing, when places are withheld", () => {
    expect(whereaboutsOf(stone({ sku: "1", branch: "Israel", onMemo: true }))).toEqual({ status: "memo", place: "Israel" });
    expect(whereaboutsOf(stone({ sku: "2", onHold: true }))).toEqual({ status: "hold", place: "" });
    expect(whereaboutsOf(stone({ sku: "3" }))).toEqual({ status: "house", place: "" });
  });

  it("filters by status and by the app memo's client", () => {
    const all = [barakMemo, appMemo, held, home];
    const by = (f) => filterItems(all, ctx({ filters: { ...emptyFilters(), ...f } })).map((s) => s.sku);
    expect(by({ where: ["memo"] })).toEqual(["M", "A"]);
    expect(by({ where: ["hold", "house"] })).toEqual(["H", "S"]);
    expect(by({ client: ["Beta Co"] })).toEqual(["A"]);
  });

  it("maps each team setting to what it reveals", () => {
    expect(locationAccessOf("full")).toEqual({ status: true, branch: true, holder: true, exact: true });
    expect(locationAccessOf("memo_branch")).toEqual({ status: true, branch: true, holder: true, exact: false });
    expect(locationAccessOf("branch_only")).toEqual({ status: true, branch: true, holder: false, exact: false });
    expect(locationAccessOf("status_only")).toEqual({ status: true, branch: false, holder: false, exact: false });
    expect(locationAccessOf("hidden")).toEqual({ status: false, branch: false, holder: false, exact: false });
  });

  it("sets aside filters on detail the viewer can't see", () => {
    const f = { ...emptyFilters(), where: ["memo"], location: ["Israel"], client: ["Acme"], box: "B12" };
    expect(filtersForAccess(f, locationAccessOf("full"))).toBe(f);
    expect(filtersForAccess(f, locationAccessOf("branch_only"))).toMatchObject({ where: ["memo"], location: ["Israel"], client: [], box: "" });
    expect(filtersForAccess(f, locationAccessOf("hidden"))).toMatchObject({ where: [], location: [], client: [], box: "" });
  });
});

describe("buildClientOptions", () => {
  it("counts stones and carats per memo client, busiest first, ignoring in-house stones", () => {
    const rows = buildClientOptions([
      stone({ sku: "1", weightCt: 1.5, exactLocation: "Beta", onMemo: true }),
      stone({ sku: "2", weightCt: 2, exactLocation: "Alpha", onMemo: true }),
      stone({ sku: "3", weightCt: 0.25, exactLocation: " Alpha ", onMemo: true }),
      stone({ sku: "4", weightCt: 9, exactLocation: "Eshed Diam Inc - NY", onMemo: false }),
      stone({ sku: "5", weightCt: 1, exactLocation: "", onMemo: false }),
    ]);
    expect(rows).toEqual([
      { name: "Alpha", count: 2, carats: 2.25 },
      { name: "Beta", count: 1, carats: 1.5 },
    ]);
  });

  it("is empty when the server withheld exact locations", () => {
    expect(buildClientOptions([stone({ sku: "1", exactLocation: null, onMemo: true })])).toEqual([]);
  });
});

describe("sortItems", () => {
  it("puts selected first, then emerald cuts with photos on the default sort", () => {
    const x = stone({ sku: "X", shape: "CU", imageUrl: null });
    const y = stone({ sku: "Y", shape: "EM", imageUrl: null });
    const z = stone({ sku: "Z", shape: "CU", imageUrl: "z.jpg" });
    x.id = "x";
    y.id = "y";
    z.id = "z";
    const out = sortItems([x, y, z], { field: "sku", direction: "asc" }, new Set(["x"]));
    expect(out.map((s) => s.sku)).toEqual(["X", "Y", "Z"]);
  });

  it("sorts numbers by value", () => {
    const light = stone({ sku: "L", weightCt: 1 });
    const heavy = stone({ sku: "H", weightCt: 5 });
    light.id = 1;
    heavy.id = 2;
    expect(sortItems([light, heavy], { field: "weightCt", direction: "desc" }, new Set()).map((s) => s.sku)).toEqual(["H", "L"]);
  });
});

describe("buildPairGroups", () => {
  it("joins partners and keeps a missing partner as null", () => {
    const a = stone({ sku: "P1", pairSku: "P2" });
    const b = stone({ sku: "P2", pairSku: "P1" });
    const c = stone({ sku: "P3", pairSku: "P9" });
    const groups = buildPairGroups([a, b, c], [a, b, c]);
    expect(groups).toHaveLength(2);
    expect(groups[0].stoneB.sku).toBe("P2");
    expect(groups[1].stoneB).toBeNull();
  });
});

describe("buildShapeOptions", () => {
  it("separates main shapes from the rest", () => {
    const opts = buildShapeOptions([stone({ shape: "CU" }), stone({ shape: "TPR" })]);
    expect(opts.main).toContain("Cushion");
    expect(opts.more).toContain("TPR");
  });
});

describe("active filter chips", () => {
  it("creates one chip per value and removes exactly that value", () => {
    const f = { ...emptyFilters(), lab: ["GIA", "GRS"], minCarat: "2", maxCarat: "4" };
    const chips = activeFilterChips(f, { mode: "gemstones", smartSearch: "oval" });
    expect(chips.map((c) => c.label)).toEqual(["“oval”", "GIA", "GRS", "2–4 ct"]);
    const next = applyChipRemoval(f, chips[1].remove);
    expect(next.lab).toEqual(["GRS"]);
    const noRange = applyChipRemoval(f, chips[3].remove);
    expect(noRange.minCarat).toBe("");
    expect(noRange.maxCarat).toBe("");
  });
});

describe("URL state", () => {
  it("round-trips filters, sort and page", () => {
    const filters = {
      ...emptyFilters("T9616"),
      shape: ["Cushion", "Oval"],
      lab: ["GRS"],
      client: ["Acme & Sons"],
      minCarat: "2.5",
      maxPrice: "50000",
      box: "12",
    };
    const params = buildUrlParams({
      mode: "gemstones",
      filters,
      smartSearch: "vivid",
      sort: { field: "priceTotal", direction: "desc" },
      page: 3,
      jewelrySource: "all",
      priceMode: "neto",
    });
    const back = parseUrlState(new URLSearchParams(params.toString()));
    expect(back.mode).toBe("gemstones");
    expect(back.filters).toEqual(filters);
    expect(back.smartSearch).toBe("vivid");
    expect(back.sort).toEqual({ field: "priceTotal", direction: "desc" });
    expect(back.page).toBe(3);
    expect(back.priceUnit).toBe("neto");
  });

  it("omits defaults so a plain view has a short URL", () => {
    const params = buildUrlParams({
      mode: "diamonds",
      filters: emptyFilters(),
      smartSearch: "",
      sort: { field: "sku", direction: "asc" },
      page: 1,
      jewelrySource: "all",
      priceMode: "neto",
    });
    expect(params.toString()).toBe("mode=diamonds");
  });

  it("keeps legacy ?search= links working", () => {
    const state = parseUrlState(new URLSearchParams("search=T9616"));
    expect(state.mode).toBeNull();
    expect(state.filters.sku).toBe("T9616");
    expect(hasInventoryParams(new URLSearchParams("search=T9616"))).toBe(true);
    expect(hasInventoryParams(new URLSearchParams("utm=x"))).toBe(false);
  });

  it("ignores junk values", () => {
    const state = parseUrlState(new URLSearchParams("mode=rubies&ct=abc~3&page=-4&sort=x;y.desc"));
    expect(state.mode).toBeNull();
    expect(state.filters.minCarat).toBe("");
    expect(state.filters.maxCarat).toBe("3");
    expect(state.page).toBe(1);
    expect(state.sort).toEqual({ field: "sku", direction: "asc" });
  });

  it("converts Bruto price thresholds for a Neto viewer", () => {
    const f = { ...emptyFilters(), minPrice: "20000", maxPricePerCt: "9000" };
    const out = convertPriceUnits(f, "bruto", "neto");
    expect(out.minPrice).toBe("10000");
    expect(out.maxPricePerCt).toBe("4500");
  });
});

describe("itemImages", () => {
  it("lists a stone's main photo then its gallery, without repeats or folder-only links", () => {
    const s = stone({
      imageUrl: "https://x/a.jpg",
      additionalPictures: "https://x/a.jpg; https://x/b.jpg;;https://x/StoneImages/;https://x/c.jpg",
    });
    expect(itemImages(s)).toEqual(["https://x/a.jpg", "https://x/b.jpg", "https://x/c.jpg"]);
  });

  it("uses a jewelry piece's picture list", () => {
    expect(itemImages({ category: "Jewelry", imageUrl: "https://x/a.jpg", allImages: ["https://x/a.jpg", "https://x/b.jpg"] }))
      .toEqual(["https://x/a.jpg", "https://x/b.jpg"]);
    expect(itemImages({ category: "Jewelry", imageUrl: null, allImages: [] })).toEqual([]);
  });
});
