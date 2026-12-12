import {
  CLOUD_CHUNK_PREFIX,
  CLOUD_MAX_CHUNK_BYTES,
  CLOUD_META_KEY,
  STORAGE_KEY,
} from './constants.js';
import { getTelegramWebApp, isCloudStorageSupported } from './telegram.js';
import { chunkUtf8String, reassembleChunks, validateAppData } from './utils.js';

function cloudGetItem(key) {
  const tg = getTelegramWebApp();
  return new Promise((resolve, reject) => {
    tg.CloudStorage.getItem(key, (err, value) => {
      if (err) reject(new Error(String(err)));
      else resolve(value || '');
    });
  });
}

function cloudGetItems(keys) {
  const tg = getTelegramWebApp();
  return new Promise((resolve, reject) => {
    tg.CloudStorage.getItems(keys, (err, values) => {
      if (err) reject(new Error(String(err)));
      else resolve(values || {});
    });
  });
}

function cloudSetItem(key, value) {
  const tg = getTelegramWebApp();
  return new Promise((resolve, reject) => {
    tg.CloudStorage.setItem(key, value, (err, ok) => {
      if (err || !ok) reject(new Error(String(err || 'CloudStorage setItem failed')));
      else resolve(true);
    });
  });
}

function cloudRemoveItems(keys) {
  if (!keys.length) return Promise.resolve(true);
  const tg = getTelegramWebApp();
  return new Promise((resolve, reject) => {
    tg.CloudStorage.removeItems(keys, (err, ok) => {
      if (err || !ok) reject(new Error(String(err || 'CloudStorage removeItems failed')));
      else resolve(true);
    });
  });
}

function readLocalData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return validateAppData(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export async function loadAppData() {
  const localData = readLocalData();

  if (!isCloudStorageSupported()) {
    return {
      data: localData || { version: 1, updatedAt: new Date().toISOString(), items: [] },
      source: 'local',
    };
  }

  try {
    const metaRaw = await cloudGetItem(CLOUD_META_KEY);
    if (!metaRaw) {
      return {
        data: localData || { version: 1, updatedAt: new Date().toISOString(), items: [] },
        source: 'cloud',
      };
    }

    const meta = JSON.parse(metaRaw);
    const count = Number(meta?.count) || 0;
    if (count <= 0) {
      return {
        data: localData || { version: 1, updatedAt: new Date().toISOString(), items: [] },
        source: 'cloud',
      };
    }

    const keys = Array.from({ length: count }, (_, idx) => `${CLOUD_CHUNK_PREFIX}${idx}`);
    const values = await cloudGetItems(keys);
    const chunks = keys.map((key) => values[key] || '');
    const cloudJson = reassembleChunks(chunks);
    const cloudData = validateAppData(JSON.parse(cloudJson));

    if (localData && localData.updatedAt && cloudData.updatedAt) {
      if (new Date(localData.updatedAt).getTime() > new Date(cloudData.updatedAt).getTime()) {
        return { data: localData, source: 'cloud' };
      }
    }

    writeLocalData(cloudData);
    return { data: cloudData, source: 'cloud' };
  } catch {
    return {
      data: localData || { version: 1, updatedAt: new Date().toISOString(), items: [] },
      source: 'local',
    };
  }
}

export async function saveAppData(data) {
  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: data.items,
  };

  writeLocalData(payload);

  if (!isCloudStorageSupported()) {
    return { source: 'local' };
  }

  try {
    const prevMetaRaw = await cloudGetItem(CLOUD_META_KEY).catch(() => '');
    const prevCount = prevMetaRaw ? Number(JSON.parse(prevMetaRaw)?.count) || 0 : 0;

    const json = JSON.stringify(payload);
    const chunks = chunkUtf8String(json, CLOUD_MAX_CHUNK_BYTES);

    await Promise.all(
      chunks.map((chunk, idx) => cloudSetItem(`${CLOUD_CHUNK_PREFIX}${idx}`, chunk))
    );

    await cloudSetItem(
      CLOUD_META_KEY,
      JSON.stringify({ v: 1, count: chunks.length, updatedAt: payload.updatedAt })
    );

    if (prevCount > chunks.length) {
      const staleKeys = [];
      for (let i = chunks.length; i < prevCount; i += 1) {
        staleKeys.push(`${CLOUD_CHUNK_PREFIX}${i}`);
      }
      await cloudRemoveItems(staleKeys).catch(() => {});
    }

    return { source: 'cloud' };
  } catch {
    return { source: 'local' };
  }
}

export function exportDataJson(data) {
  return JSON.stringify(
    {
      version: 1,
      updatedAt: data.updatedAt || new Date().toISOString(),
      items: data.items,
    },
    null,
    2
  );
}

export function parseImportJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Не удалось прочитать JSON: проверьте синтаксис файла');
  }
  return validateAppData(parsed);
}
