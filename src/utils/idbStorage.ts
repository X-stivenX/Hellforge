import {
  ControllerBinding,
  ExtraModButton,
  IwadItem,
  ModItem,
  RenderMode,
  SaveGame,
  TouchLayoutRect,
} from '../types/launcher';

const DB_NAME = 'hellforge_doom_db';
const DB_VERSION = 1;

const STORE_IWADS = 'iwads';
const STORE_MODS = 'mods';
const STORE_SAVES = 'saves';
const STORE_CONFIG = 'config';

const TOUCH_LAYOUT_LS_KEY = 'hellforge_touch_hud_layout_v1';

export interface StoredIwadRecord extends IwadItem {
  data: ArrayBuffer;
}

export interface StoredModRecord extends ModItem {
  order: number;
  data: ArrayBuffer;
}

export interface StoredSaveRecord extends SaveGame {
  data: ArrayBuffer;
}

export interface StoredLauncherConfig {
  id: 'launcher_config';
  selectedIwadFile: string | null;
  selectedSaveFile: string | null;
  bindings: ControllerBinding[];
  extraButtons: ExtraModButton[];
  dpadLayout?: TouchLayoutRect;
  fireLayout?: TouchLayoutRect;
  altFireLayout?: TouchLayoutRect;
  altFireEnabled?: boolean;
  jumpLayout?: TouchLayoutRect;
  useLayout?: TouchLayoutRect;
  okLayout?: TouchLayoutRect;
  okEnabled?: boolean;
  weaponsLayout?: TouchLayoutRect;
  weaponsEnabled?: boolean;
  hapticEnabled?: boolean;
  lookSensitivity?: number;
  renderMode?: RenderMode;
  btConnected: boolean;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_IWADS)) {
        db.createObjectStore(STORE_IWADS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MODS)) {
        db.createObjectStore(STORE_MODS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SAVES)) {
        db.createObjectStore(STORE_SAVES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CONFIG)) {
        db.createObjectStore(STORE_CONFIG, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      })
  );
}

// --- IWADs ---
export async function listStoredIwads(): Promise<IwadItem[]> {
  const records = await runTx<StoredIwadRecord[]>(STORE_IWADS, 'readonly', (s) => s.getAll());
  return records
    .sort((a, b) => a.addedAt - b.addedAt)
    .map(({ data: _data, ...meta }) => meta);
}

export async function saveStoredIwad(record: StoredIwadRecord): Promise<void> {
  await runTx(STORE_IWADS, 'readwrite', (s) => s.put(record));
}

export async function deleteStoredIwad(id: string): Promise<void> {
  await runTx(STORE_IWADS, 'readwrite', (s) => s.delete(id));
}

export async function getStoredIwadBytes(id: string): Promise<Uint8Array | null> {
  const record = await runTx<StoredIwadRecord | undefined>(STORE_IWADS, 'readonly', (s) =>
    s.get(id)
  );
  return record ? new Uint8Array(record.data) : null;
}

// --- Mods ---
export async function listStoredMods(): Promise<ModItem[]> {
  const records = await runTx<StoredModRecord[]>(STORE_MODS, 'readonly', (s) => s.getAll());
  return records
    .sort((a, b) => a.order - b.order)
    .map(({ data: _data, order: _order, ...meta }) => meta);
}

export async function saveStoredMod(record: StoredModRecord): Promise<void> {
  await runTx(STORE_MODS, 'readwrite', (s) => s.put(record));
}

export async function syncStoredModsOrderAndActive(mods: ModItem[]): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MODS, 'readwrite');
    const store = tx.objectStore(STORE_MODS);
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const existing = getAllReq.result as StoredModRecord[];
      const mapById = new Map(existing.map((r) => [r.id, r]));
      mods.forEach((mod, idx) => {
        const current = mapById.get(mod.id);
        if (current) {
          store.put({
            ...current,
            ...mod,
            order: idx,
          });
        }
      });
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function deleteStoredMod(id: string): Promise<void> {
  await runTx(STORE_MODS, 'readwrite', (s) => s.delete(id));
}

export async function getStoredModBytes(id: string): Promise<Uint8Array | null> {
  const record = await runTx<StoredModRecord | undefined>(STORE_MODS, 'readonly', (s) =>
    s.get(id)
  );
  return record ? new Uint8Array(record.data) : null;
}

// --- Saves ---
export async function listStoredSaves(): Promise<SaveGame[]> {
  const records = await runTx<StoredSaveRecord[]>(STORE_SAVES, 'readonly', (s) => s.getAll());
  return records
    .sort((a, b) => b.addedAt - a.addedAt)
    .map(({ data: _data, ...meta }) => meta);
}

export async function saveStoredSaveGame(record: StoredSaveRecord): Promise<void> {
  await runTx(STORE_SAVES, 'readwrite', (s) => s.put(record));
}

export async function deleteStoredSaveGame(id: string): Promise<void> {
  await runTx(STORE_SAVES, 'readwrite', (s) => s.delete(id));
}

export async function getStoredSaveBytes(id: string): Promise<Uint8Array | null> {
  const record = await runTx<StoredSaveRecord | undefined>(STORE_SAVES, 'readonly', (s) =>
    s.get(id)
  );
  return record ? new Uint8Array(record.data) : null;
}

// --- Config + Touch Layout Persistence (IndexedDB + localStorage mirror) ---
export async function loadStoredConfig(): Promise<StoredLauncherConfig | null> {
  const record = await runTx<StoredLauncherConfig | undefined>(STORE_CONFIG, 'readonly', (s) =>
    s.get('launcher_config')
  );
  if (record) return record;
  try {
    const lsRaw = localStorage.getItem(TOUCH_LAYOUT_LS_KEY);
    if (lsRaw) {
      return JSON.parse(lsRaw) as StoredLauncherConfig;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveStoredConfig(
  config: Omit<StoredLauncherConfig, 'id'>
): Promise<void> {
  try {
    localStorage.setItem(
      TOUCH_LAYOUT_LS_KEY,
      JSON.stringify({ id: 'launcher_config', ...config })
    );
  } catch {
    // ignore localStorage quota errors
  }
  await runTx(STORE_CONFIG, 'readwrite', (s) =>
    s.put({
      id: 'launcher_config',
      ...config,
    })
  );
}

export async function clearAllStoredData(): Promise<void> {
  try {
    localStorage.removeItem(TOUCH_LAYOUT_LS_KEY);
  } catch {
    // ignore
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_IWADS, STORE_MODS, STORE_SAVES, STORE_CONFIG], 'readwrite');
    tx.objectStore(STORE_IWADS).clear();
    tx.objectStore(STORE_MODS).clear();
    tx.objectStore(STORE_SAVES).clear();
    tx.objectStore(STORE_CONFIG).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
