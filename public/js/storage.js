const STORAGE_KEY = "th_quest_log_v1";

export class StorageProvider {
  load() {
    throw new Error("StorageProvider.load must be implemented");
  }

  save(_payload) {
    throw new Error("StorageProvider.save must be implemented");
  }

  clear() {
    throw new Error("StorageProvider.clear must be implemented");
  }
}

export class LocalProvider extends StorageProvider {
  constructor(key = STORAGE_KEY, storage = window?.localStorage) {
    super();
    this.key = key;
    this.storage = storage;
  }

  load() {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw);
    } catch (err) {
      console.warn("Failed to load quest log from localStorage", err);
      return null;
    }
  }

  save(payload) {
    try {
      this.storage.setItem(this.key, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error("Failed to save quest log", err);
      return false;
    }
  }

  clear() {
    try {
      this.storage.removeItem(this.key);
      return true;
    } catch (err) {
      console.error("Failed to clear quest log", err);
      return false;
    }
  }
}

export class RemoteProvider extends StorageProvider {
  constructor(options = {}) {
    super();
    this.options = options;
    this.controller = null;
  }

  async load() {
    await this.#simulateNetwork();
    throw new Error("RemoteProvider.load is not configured yet");
  }

  async save(_payload) {
    await this.#simulateNetwork();
    throw new Error("RemoteProvider.save is not configured yet");
  }

  async merge(_payload) {
    await this.#simulateNetwork();
    throw new Error("RemoteProvider.merge is not configured yet");
  }

  cancel() {
    if (this.controller) {
      this.controller.abort();
    }
  }

  async #simulateNetwork() {
    const timeout = this.options.timeout ?? 4000;
    if (this.controller) {
      this.controller.abort();
    }
    this.controller = new AbortController();
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, Math.min(timeout, 1200));
      this.controller.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new DOMException("RemoteProvider request aborted", "AbortError"));
      });
    });
  }
}

// Inline tests
const shouldRunStorageTests =
  typeof window === "undefined" || ["localhost", "127.0.0.1"].includes(window.location.hostname);

if (shouldRunStorageTests) {
  const mockStorage = (() => {
    const store = new Map();
    return {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    };
  })();

  const provider = new LocalProvider("test_key", mockStorage);
  console.assert(provider.load() === null, "LocalProvider should return null when empty");
  provider.save({ foo: "bar" });
  console.assert(provider.load().foo === "bar", "LocalProvider should load what it saved");
  provider.clear();
  console.assert(provider.load() === null, "LocalProvider should clear data");
}

