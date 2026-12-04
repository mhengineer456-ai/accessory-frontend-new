// Unified frontend cache & DB sync-status manager for ALL material issue flows

const UNIFIED_ISSUE_CACHE_KEY = 'gpdms_unified_issue_cache_v1';
const CACHE_UPDATED_EVENT = 'gpdms_issue_cache_updated';
const MAX_CACHE_ITEMS = 300;

export const getIssueRecordKey = (rec) => {
  if (!rec) return '';
  return String(rec.id || rec.slipNo || rec.slip_no || rec.voucherId || rec.voucher_id || '').trim().toUpperCase();
};

export const readUnifiedIssueCache = () => {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = localStorage.getItem(UNIFIED_ISSUE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
};

const writeUnifiedIssueCache = (map) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    // Keep only the most recent MAX_CACHE_ITEMS entries by updatedAt
    const entries = Object.entries(map || {});
    entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    const trimmed = Object.fromEntries(entries.slice(0, MAX_CACHE_ITEMS));
    localStorage.setItem(UNIFIED_ISSUE_CACHE_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(CACHE_UPDATED_EVENT, { detail: { map: trimmed } }));
  } catch (_) {
    // Ignore storage quota errors cleanly
  }
};

export const upsertIssueInCache = (record, syncStatus = 'saving', extra = {}) => {
  const key = getIssueRecordKey(record);
  if (!key) return null;
  const map = readUnifiedIssueCache();
  const prev = map[key] || {};
  const entry = {
    ...prev,
    id: record.id || record.slipNo || record.voucherId || prev.id || key,
    syncStatus,
    savedAt: syncStatus === 'confirmed' ? (extra.savedAt || prev.savedAt || new Date().toISOString()) : prev.savedAt || null,
    errorMsg: syncStatus === 'failed' ? (extra.errorMsg || 'Database save failed') : '',
    updatedAt: Date.now(),
    record: {
      ...(prev.record || {}),
      ...record,
      syncStatus
    }
  };
  map[key] = entry;
  writeUnifiedIssueCache(map);
  return entry;
};

export const confirmIssueInCache = (idOrRecord, serverResult = {}) => {
  const rec = typeof idOrRecord === 'object' && idOrRecord !== null
    ? idOrRecord
    : { id: idOrRecord };
  return upsertIssueInCache(
    { ...rec, syncStatus: 'confirmed' },
    'confirmed',
    { savedAt: serverResult?.savedAt || new Date().toISOString() }
  );
};

export const failIssueInCache = (idOrRecord, errorMsg = 'Database save failed') => {
  const rec = typeof idOrRecord === 'object' && idOrRecord !== null
    ? idOrRecord
    : { id: idOrRecord };
  return upsertIssueInCache(
    { ...rec, syncStatus: 'failed' },
    'failed',
    { errorMsg }
  );
};

export const markDbRecordsConfirmedInCache = (dbRecords = []) => {
  if (!Array.isArray(dbRecords) || dbRecords.length === 0) return;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const map = readUnifiedIssueCache();
    let changed = false;
    dbRecords.forEach(r => {
      const key = getIssueRecordKey(r);
      if (!key) return;
      const existing = map[key];
      if (existing && existing.syncStatus !== 'confirmed') {
        map[key] = {
          ...existing,
          syncStatus: 'confirmed',
          errorMsg: '',
          savedAt: existing.savedAt || new Date().toISOString(),
          updatedAt: Date.now(),
          record: { ...(existing.record || {}), ...r, syncStatus: 'confirmed' }
        };
        changed = true;
      }
    });
    if (changed) writeUnifiedIssueCache(map);
  } catch (_) {}
};

export const getIssueSyncStatus = (recordOrId, defaultIfNotCached = 'confirmed') => {
  const key = typeof recordOrId === 'string'
    ? recordOrId.trim().toUpperCase()
    : getIssueRecordKey(recordOrId);
  if (!key) return defaultIfNotCached;
  if (typeof recordOrId === 'object' && recordOrId?.syncStatus) {
    const cacheMap = readUnifiedIssueCache();
    return cacheMap[key]?.syncStatus || recordOrId.syncStatus;
  }
  const cacheMap = readUnifiedIssueCache();
  return cacheMap[key]?.syncStatus || defaultIfNotCached;
};

export const mergeLogsWithIssueCache = (dbLogs = []) => {
  const cacheMap = readUnifiedIssueCache();
  const safeDb = Array.isArray(dbLogs) ? dbLogs : [];
  const seenKeys = new Set();

  const merged = safeDb.map(log => {
    const key = getIssueRecordKey(log);
    if (key) seenKeys.add(key);
    const cached = key ? cacheMap[key] : null;
    // Records coming straight from DB are confirmed unless explicitly marked otherwise in flight
    const status = cached?.syncStatus === 'saving' ? 'confirmed' : (cached?.syncStatus || log.syncStatus || 'confirmed');
    return {
      ...log,
      syncStatus: status,
      savedAt: cached?.savedAt || log.savedAt || null
    };
  });

  // Also include cached records not yet returned by DB GET (e.g. optimistic 'saving', 'failed', or cached before DB refresh)
  const extraCached = Object.values(cacheMap)
    .filter(entry => entry && entry.record && !seenKeys.has(getIssueRecordKey(entry.record)))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .map(entry => ({
      ...entry.record,
      syncStatus: entry.syncStatus || 'saving',
      savedAt: entry.savedAt || null,
      errorMsg: entry.errorMsg || ''
    }));

  return [...extraCached, ...merged];
};

export const getDbSyncBadgeInfo = (syncStatus = 'confirmed') => {
  if (syncStatus === 'saving') {
    return {
      label: '⏳ Saving to DB...',
      bg: '#eff6ff',
      color: '#1d4ed8',
      border: '#bfdbfe'
    };
  }
  if (syncStatus === 'failed') {
    return {
      label: '⚠ Not Saved in DB',
      bg: '#fef2f2',
      color: '#b91c1c',
      border: '#fecaca'
    };
  }
  return {
    label: '✓ Saved in DB',
    bg: '#f0fdf4',
    color: '#15803d',
    border: '#86efac'
  };
};

export const ISSUE_CACHE_UPDATED_EVENT = CACHE_UPDATED_EVENT;
