import { parseCsv, stringifyCsv } from "./csv.js";
import { LocalProvider, RemoteProvider } from "./storage.js";

const VERSION = "v1";
const STATUS_SEQUENCE = ["To Do", "In Progress", "Done"];
const STATUS_ORDER = Object.fromEntries(STATUS_SEQUENCE.map((status, index) => [status, index]));
const DEFAULT_SETTINGS = {
  theme: "light",
  compact: false,
  sort: { key: "dateStatus", direction: "asc" },
  remoteSync: false,
  customCategories: [],
};

const SEED_ROWS = [
  ["2025-11-12", "Foundation", "The Foundation of Readiness", "Update T&H site with BST Classics case study", "To Do", 120, "Credibility boost", ""],
  ["2025-11-12", "Foundation", "The Foundation of Readiness", "Create 1-page capabilities sheet (PDF)", "To Do", 120, "Leave-behind asset", ""],
  ["2025-11-12", "Foundation", "The Foundation of Readiness", "Brand PayPal invoice template", "To Do", 60, "Pro billing", ""],
  ["2025-11-13", "Foundation", "The Foundation of Readiness", "Order QR business cards", "To Do", 60, "Easy sharing", ""],
  ["2025-11-13", "Foundation", "The Foundation of Readiness", "Connect PayPal to Wave Accounting", "To Do", 80, "Clean books", ""],
  ["2025-11-13", "Investor Prep", "The Investor Summit Awaits", "Register for Summit and Pre-Summit dinner", "To Do", 60, "Access secured", ""],
  ["2025-11-14", "Investor Prep", "The Investor Summit Awaits", "Research Plains Angels and InnoVenture Iowa", "To Do", 100, "Informed intros", ""],
  ["2025-11-15", "Investor Prep", "The Investor Summit Awaits", "Finalize 20-second elevator pitch", "To Do", 80, "Confident intro", ""],
  ["2025-11-16", "Investor Prep", "The Investor Summit Awaits", "Prepare event kit: print sheet, cards, portfolio PDF", "To Do", 100, "Ready to show", ""],
  ["2025-11-17", "Networking", "Networking Like a Hero", "Attend Pre-Summit Dinner", "To Do", 120, "Warm intros", ""],
  ["2025-11-18", "Networking", "Networking Like a Hero", "Attend Summit sessions and Happy Hour", "To Do", 180, "Leads met", ""],
  ["2025-11-18", "Networking", "Networking Like a Hero", "Introduce yourself to 3+ people", "To Do", 100, "New contacts", ""],
  ["2025-11-19", "Follow-Up", "The Follow-Up Chronicles", "Connect with contacts on LinkedIn", "To Do", 120, "Stay top of mind", ""],
  ["2025-11-19", "Follow-Up", "The Follow-Up Chronicles", "Send 3 personalized follow-ups with link to site", "To Do", 140, "Book calls", ""],
  ["2025-11-19", "Follow-Up", "The Follow-Up Chronicles", "Write short LinkedIn recap post", "To Do", 80, "Public signal", ""],
  ["2025-11-19", "Follow-Up", "The Follow-Up Chronicles", "Schedule at least one post-event call", "To Do", 140, "Momentum", ""],
  ["2025-11-14", "Side Quest", "Ledger of Gold", "Create monthly cash flow tracker", "To Do", 60, "Clarity", ""],
  ["2025-11-15", "Side Quest", "Forge of Credibility", "Open Bluevine or Relay checking", "To Do", 80, "Banking ready", ""],
];

export function createApp() {
  const localProvider = new LocalProvider();
  const remoteProvider = new RemoteProvider();
  const rawState = localProvider.load();
  const shouldDropSeed = isSeedDataset(rawState);
  let state = normalizeState(shouldDropSeed ? null : rawState);
  const bus = createBus();

  const api = {
    subscribe: bus.on,
    getSnapshot: () => deepCopy(state),
    addQuest,
    updateQuest,
    deleteQuest,
    setStatus,
    reorder,
    resetToEmpty,
    exportJson,
    exportCsv,
    importFromFile,
    setTheme,
    setCompactMode,
    setSort,
    getCategories,
    quickAdd,
    renameCategory,
    mergeCategories,
    clearSeedFlag,
    loadStarterQuests,
    addCustomCategory,
    removeCustomCategory,
    getSettings: () => deepCopy(state.settings),
    getFilters: () => ({ statuses: STATUS_SEQUENCE.slice() }),
  };

  bus.emit("state:changed", api.getSnapshot());
  if (shouldDropSeed) {
    persist();
  }
  return api;

  function addQuest(payload) {
    const quest = sanitizeQuest(payload);
    mutate((draft) => {
      quest.order = draft.meta.orderCursor += 1;
      draft.items.push(quest);
    });
  }

  function updateQuest(id, updates) {
    mutate((draft) => {
      const quest = draft.items.find((item) => item.id === id);
      if (!quest) {
        return;
      }
      Object.assign(quest, sanitizeQuest({ ...quest, ...updates }, true));
      quest.updatedAt = new Date().toISOString();
    });
  }

  function deleteQuest(id) {
    mutate((draft) => {
      draft.items = draft.items.filter((item) => item.id !== id);
    });
  }

  function setStatus(id, status) {
    if (!STATUS_ORDER.hasOwnProperty(status)) {
      return;
    }
    mutate((draft) => {
      const quest = draft.items.find((item) => item.id === id);
      if (!quest) {
        return;
      }
      quest.status = status;
      quest.updatedAt = new Date().toISOString();
    });
  }

  function reorder(idsInView, canPersist) {
    if (!Array.isArray(idsInView) || idsInView.length === 0) {
      return;
    }
    mutate((draft) => {
      const idToQuest = Object.fromEntries(draft.items.map((item) => [item.id, item]));
      const reordered = idsInView
        .map((id) => idToQuest[id])
        .filter(Boolean);
      const remaining = draft.items.filter((item) => !idToQuest[item.id] || !idsInView.includes(item.id));
      draft.items = [...reordered, ...remaining];

      if (canPersist) {
        draft.items.forEach((item, index) => {
          item.order = index + 1;
        });
        draft.settings.sort = { key: "custom", direction: "asc" };
      }
    });
  }

  function resetToEmpty() {
    state = normalizeState(buildEmptyState());
    persist();
    bus.emit("state:changed", api.getSnapshot());
  }

  function exportJson() {
    const payload = {
      version: VERSION,
      metadata: {
        exportedAt: new Date().toISOString(),
        itemCount: state.items.length,
        version: VERSION,
      },
      items: deepCopy(state.items),
      settings: deepCopy(state.settings),
      stats: deepCopy(state.stats),
    };
    return JSON.stringify(payload, null, 2);
  }

  function exportCsv() {
    const headers = ["date", "category", "quest", "task", "status", "xp", "reward", "notes"];
    const rows = state.items.map((item) => ({
      date: item.date ?? "",
      category: item.category ?? "",
      quest: item.quest ?? "",
      task: item.task ?? "",
      status: item.status ?? "",
      xp: item.xp ?? "",
      reward: item.reward ?? "",
      notes: item.notes ?? "",
    }));
    return stringifyCsv(rows, { headers });
  }

  async function importFromFile(file, options = {}) {
    const text = await file.text();
    const name = file.name.toLowerCase();
    if (name.endsWith(".json")) {
      return importFromJson(text, options);
    }
    return importFromCsv(text, options);
  }

  function importFromJson(text, options = {}) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return { ok: false, error: "Invalid JSON: unable to parse" };
    }
    const payload = Array.isArray(parsed.items) ? parsed : { items: parsed.items ?? parsed };
    if (!Array.isArray(payload.items)) {
      return { ok: false, error: "JSON must include an items array" };
    }
    const quests = payload.items.map((item) => sanitizeQuest(item));
    const preview = buildImportPreview(quests);
    if (options.previewOnly) {
      return { ok: true, preview };
    }
    mutate((draft) => {
      draft.items = quests.map((quest, index) => ({
        ...quest,
        order: index + 1,
      }));
      draft.meta.orderCursor = quests.length;
    });
    return { ok: true, preview };
  }

  function importFromCsv(text, options = {}) {
    const parsed = parseCsv(text, { allowOverflow: options.allowOverflow });
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return { ok: false, error: "CSV file did not include any records" };
    }
    const quests = parsed.rows
      .map((row) => mapRowToQuest(row))
      .filter((quest) => quest.task.length > 0);
    if (quests.length === 0) {
      return { ok: false, error: "No valid quest tasks found in CSV" };
    }
    const preview = buildImportPreview(quests, { overflow: parsed.overflow });
    if (options.previewOnly) {
      return { ok: true, preview, overflow: parsed.overflow };
    }
    if (parsed.overflow && !options.allowOverflow) {
      return { ok: false, overflow: true, preview, error: "CSV import hit the 100 row limit. Enable override to continue." };
    }
    mutate((draft) => {
      draft.items = quests.map((quest, index) => ({
        ...quest,
        order: index + 1,
      }));
      draft.meta.orderCursor = quests.length;
    });
    return { ok: true, preview };
  }

  function setTheme(theme) {
    if (!["light", "dark"].includes(theme)) {
      return;
    }
    mutate((draft) => {
      draft.settings.theme = theme;
    });
  }

  function setCompactMode(enabled) {
    mutate((draft) => {
      draft.settings.compact = Boolean(enabled);
    });
  }

  function setSort(key, direction = "asc") {
    mutate((draft) => {
      draft.settings.sort = { key, direction };
    });
  }

  function getCategories() {
    const itemCats = state.items.map((item) => item.category).filter(Boolean);
    const categories = Array.from(new Set([...itemCats, ...(state.settings.customCategories ?? [])])).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
    return categories;
  }

  function quickAdd(taskText) {
    const quest = {
      id: createId(),
      createdAt: new Date().toISOString(),
      updatedAt: null,
      order: state.meta.orderCursor + 1,
      date: new Date().toISOString().slice(0, 10),
      category: "Misc",
      quest: "Quick Task",
      task: sanitizeText(taskText, true),
      status: "To Do",
      xp: 50,
      reward: "",
      notes: "",
    };
    mutate((draft) => {
      draft.meta.orderCursor += 1;
      draft.items.push(quest);
    });
    return quest.id;
  }

  function renameCategory(currentName, nextName) {
    if (!currentName || !nextName) {
      return;
    }
    mutate((draft) => {
      draft.items.forEach((quest) => {
        if (quest.category === currentName) {
          quest.category = sanitizeText(nextName);
        }
      });
    });
  }

  function mergeCategories(sourceNames, targetName) {
    const cleanTarget = sanitizeText(targetName);
    if (!Array.isArray(sourceNames) || sourceNames.length === 0 || !cleanTarget) {
      return;
    }
    mutate((draft) => {
      draft.items.forEach((quest) => {
        if (sourceNames.includes(quest.category)) {
          quest.category = cleanTarget;
        }
      });
    });
  }

  function clearSeedFlag() {
    mutate((draft) => {
      draft.meta.seeded = false;
    });
  }

  function addCustomCategory(name) {
    const clean = sanitizeText(name, true);
    if (!clean) {
      return false;
    }
    if (state.settings.customCategories?.includes(clean)) {
      return false;
    }
    mutate((draft) => {
      if (!Array.isArray(draft.settings.customCategories)) {
        draft.settings.customCategories = [];
      }
      if (!draft.settings.customCategories.includes(clean)) {
        draft.settings.customCategories.push(clean);
      }
    });
    return true;
  }

  function removeCustomCategory(name) {
    mutate((draft) => {
      if (!Array.isArray(draft.settings.customCategories)) {
        return;
      }
      draft.settings.customCategories = draft.settings.customCategories.filter((entry) => entry !== name);
    });
  }

  function loadStarterQuests() {
    const quests = buildStarterQuests();
    mutate((draft) => {
      draft.items = quests.map((quest, index) => ({
        ...quest,
        order: index + 1,
      }));
      draft.meta.orderCursor = quests.length;
      draft.meta.seeded = true;
    });
    return quests.length;
  }

  function mutate(callback, options = {}) {
    const next = deepCopy(state);
    callback(next);
    recalc(next);
    state = next;
    if (!options.skipPersist) {
      persist();
    }
    bus.emit("state:changed", api.getSnapshot());
  }

  function recalc(draft) {
    const totals = draft.items.reduce(
      (acc, quest) => {
        const xp = Number.isFinite(quest.xp) ? quest.xp : 0;
        acc.total += xp;
        if (quest.status === "Done") {
          acc.earned += xp;
        }
        return acc;
      },
      { total: 0, earned: 0 }
    );
    draft.stats = {
      totalXP: totals.total,
      earnedXP: totals.earned,
      percent: totals.total > 0 ? Math.round((totals.earned / totals.total) * 100) : 0,
    };
    sortDraft(draft);
  }

  function sortDraft(draft) {
    const { sort } = draft.settings;
    const items = draft.items;
    const directionFactor = sort.direction === "desc" ? -1 : 1;
    const sorter = (a, b) => {
      let compare = 0;
      if (sort.key === "custom") {
        compare = (a.order ?? 0) - (b.order ?? 0);
      } else {
        compare = compareByDate(a, b);
        if (compare === 0) {
          compare = (STATUS_ORDER[a.status] ?? 0) - (STATUS_ORDER[b.status] ?? 0);
        }
        if (compare === 0) {
          compare = (a.order ?? 0) - (b.order ?? 0);
        }
        if (compare === 0) {
          compare = a.task.localeCompare(b.task);
        }
      }
      return compare * directionFactor;
    };
    items.sort(sorter);
  }

  function buildEmptyState() {
    const base = {
      version: VERSION,
      items: [],
      settings: { ...DEFAULT_SETTINGS },
      stats: { totalXP: 0, earnedXP: 0, percent: 0 },
      meta: { orderCursor: 0, seeded: false },
    };
    recalc(base);
    return base;
  }

  function buildStarterQuests() {
    return SEED_ROWS.map((row, index) => ({
      id: createId(),
      createdAt: new Date().toISOString(),
      updatedAt: null,
      order: index + 1,
      date: row[0],
      category: row[1],
      quest: row[2],
      task: row[3],
      status: row[4],
      xp: Number(row[5]),
      reward: row[6],
      notes: row[7],
    }));
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== "object") {
      return buildEmptyState();
    }
    const normalized = {
      version: VERSION,
      items: [],
      settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
      stats: raw.stats ?? { totalXP: 0, earnedXP: 0, percent: 0 },
      meta: { orderCursor: 0, seeded: Boolean(raw.meta?.seeded) },
    };
    normalized.items = Array.isArray(raw.items)
      ? raw.items.map((item, index) => sanitizeQuest({ order: index + 1, ...item }))
      : [];
    normalized.meta.orderCursor = normalized.items.reduce((max, quest) => Math.max(max, quest.order ?? 0), 0);
    recalc(normalized);
    return normalized;
  }

  function persist() {
    const payload = deepCopy(state);
    localProvider.save(payload);
    if (state.settings.remoteSync) {
      remoteProvider
        .save(payload)
        .catch((err) => {
          console.warn("Remote sync failed", err);
        });
    }
  }
}

function createBus() {
  const listeners = new Map();
  const on = (event, handler) => {
    if (!listeners.has(event)) {
      listeners.set(event, new Set());
    }
    listeners.get(event).add(handler);
    return () => {
      listeners.get(event)?.delete(handler);
    };
  };
  const emit = (event, payload) => {
    const handlers = listeners.get(event);
    if (!handlers) {
      return;
    }
    handlers.forEach((handler) => {
      try {
        handler(payload);
      } catch (err) {
        console.error("bus handler error", err);
      }
    });
  };
  return { on, emit };
}

function createId() {
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}_${random}`;
}

function sanitizeQuest(input, skipId = false) {
  const now = new Date().toISOString();
  return {
    id: skipId ? input.id : input.id ?? createId(),
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
    order: Number.isFinite(input.order) ? input.order : 0,
    date: sanitizeDate(input.date),
    category: sanitizeText(input.category, true) || "General",
    quest: sanitizeText(input.quest, true) || "Quest",
    task: sanitizeText(input.task, true) || "Untitled",
    status: STATUS_ORDER.hasOwnProperty(input.status) ? input.status : "To Do",
    xp: clampXP(Number.parseInt(input.xp, 10)),
    reward: sanitizeText(input.reward, true),
    notes: sanitizeText(input.notes, true),
  };
}

function sanitizeDate(value) {
  if (!value) {
    return "";
  }
  const trimmed = sanitizeText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return "";
  }
  return trimmed;
}

function sanitizeText(value, trim = false) {
  if (value == null) {
    return "";
  }
  let text = String(value);
  text = text.replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, "");
  return trim ? text.trim() : text;
}

function clampXP(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(10000, value));
}

function deepCopy(value) {
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}

function compareByDate(a, b) {
  if (!a.date && !b.date) {
    return 0;
  }
  if (!a.date) {
    return 1;
  }
  if (!b.date) {
    return -1;
  }
  return a.date.localeCompare(b.date);
}

function mapRowToQuest(row) {
  const lookup = createCaseInsensitiveLookup(row);
  return sanitizeQuest({
    id: createId(),
    date: lookup("date"),
    category: lookup("category"),
    quest: lookup("quest"),
    task: lookup("task"),
    status: lookup("status"),
    xp: lookup("xp"),
    reward: lookup("reward"),
    notes: lookup("notes"),
  });
}

function createCaseInsensitiveLookup(row) {
  const map = new Map();
  Object.entries(row).forEach(([key, value]) => {
    if (typeof key === "string") {
      map.set(key.toLowerCase(), value);
    }
  });
  return (key) => map.get(key.toLowerCase()) ?? "";
}

function buildImportPreview(quests, meta = {}) {
  const totalXP = quests.reduce((sum, quest) => sum + (Number.isFinite(quest.xp) ? quest.xp : 0), 0);
  const statusCounts = STATUS_SEQUENCE.reduce((acc, status) => {
    acc[status] = quests.filter((quest) => quest.status === status).length;
    return acc;
  }, {});
  return {
    version: VERSION,
    itemCount: quests.length,
    statusCounts,
    totalXP,
    overflow: Boolean(meta.overflow),
    exportedAt: new Date().toISOString(),
  };
}

function isSeedDataset(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items)) {
    return false;
  }
  if (raw.items.length !== SEED_ROWS.length) {
    return false;
  }
  const seedCounts = new Map();
  const addCount = (map, key, delta) => {
    map.set(key, (map.get(key) ?? 0) + delta);
  };
  SEED_ROWS.forEach((row) => {
    addCount(seedCounts, seedRowKey(row), 1);
  });
  for (const item of raw.items) {
    const key = itemRowKey(item);
    if (!seedCounts.has(key)) {
      return false;
    }
    addCount(seedCounts, key, -1);
  }
  return Array.from(seedCounts.values()).every((count) => count === 0);
}

function seedRowKey(row) {
  return [
    row[0] ?? "",
    row[1] ?? "",
    row[2] ?? "",
    row[3] ?? "",
    row[4] ?? "",
    Number(row[5] ?? 0),
    row[6] ?? "",
    row[7] ?? "",
  ].join("|");
}

function itemRowKey(item) {
  return [
    item?.date ?? "",
    item?.category ?? "",
    item?.quest ?? "",
    item?.task ?? "",
    item?.status ?? "",
    Number(item?.xp ?? 0),
    item?.reward ?? "",
    item?.notes ?? "",
  ].join("|");
}

