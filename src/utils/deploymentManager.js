// Production-grade Deployment Update Manager for React + Vite + Vercel

export const DEPLOYMENT_CHECK_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
const RELOAD_META_KEY = 'mh_deploy_reload_meta';
const TAB_SYNC_STORAGE_KEY = 'mh_deploy_tab_sync';
const RELOAD_LOCK_KEY = 'mh_deploy_reload_lock';
const BROADCAST_CHANNEL_NAME = 'mh_deployment_sync';
const RELOAD_COOLDOWN_MS = 15 * 1000; // Minimum 15s between auto-reloads
const RELOAD_WINDOW_MS = 60 * 1000; // 60s window for retry cap
const MAX_AUTO_RELOADS_PER_WINDOW = 2;

export const CURRENT_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev-local';
export const CURRENT_COMMIT_SHA =
  typeof __APP_COMMIT_SHA__ !== 'undefined' ? __APP_COMMIT_SHA__ : 'local';
export const CURRENT_BUILD_TIME =
  typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';

const state = {
  currentBuildId: CURRENT_BUILD_ID,
  currentCommitSha: CURRENT_COMMIT_SHA,
  currentBuildTime: CURRENT_BUILD_TIME,
  remoteBuildId: null,
  remoteCommitSha: null,
  remoteBuildTime: null,
  updateAvailable: false,
  reloadBlockedByLimit: false,
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
  lastCheckedAt: null,
  lastCheckError: null,
};

const activeTransactions = new Map(); // id -> { label, startedAt }
const unsavedSources = new Set(); // string keys of dirty forms/components
const listeners = new Set();

let fetchTrackerInstalled = false;
let managerStarted = false;
let pollTimer = null;
let broadcastChannel = null;
let initialEntryScriptSrc = '';
let tabId = `tab-${Math.random().toString(36).slice(2, 10)}`;

function logInfo(message, extra = undefined) {
  if (extra !== undefined) {
    console.info(`[DeploymentManager] ${message}`, extra);
  } else {
    console.info(`[DeploymentManager] ${message}`);
  }
}

function logWarn(message, extra = undefined) {
  if (extra !== undefined) {
    console.warn(`[DeploymentManager] ${message}`, extra);
  } else {
    console.warn(`[DeploymentManager] ${message}`);
  }
}

/**
 * Checks whether the user currently has any active form input or unsaved edits in the DOM.
 */
export function hasDomUnsavedWork() {
  if (typeof document === 'undefined') return false;

  // 1. Explicit data attribute set by any form/modal
  if (document.querySelector('[data-unsaved="true"], [data-transaction-active="true"]')) {
    return true;
  }

  // 2. User is actively focused inside an input/textarea/select
  const activeEl = document.activeElement;
  if (activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)) {
    const type = String(activeEl.getAttribute('type') || '').toLowerCase();
    // Ignore global search / filter bars unless they are inside a form
    const isSearchOrFilter =
      activeEl.closest('[data-ignore-unsaved="true"]') ||
      String(activeEl.placeholder || '').toLowerCase().includes('search');
    if (!isSearchOrFilter && type !== 'checkbox' && type !== 'radio' && type !== 'button') {
      return true;
    }
  }

  return false;
}

export function hasUnsavedWork() {
  return unsavedSources.size > 0 || hasDomUnsavedWork();
}

export function getActiveTransactionCount() {
  return activeTransactions.size;
}

export function isSafeToReload() {
  if (state.isOffline) return false;
  if (activeTransactions.size > 0) return false;
  if (hasUnsavedWork()) return false;
  return true;
}

export function getDeploymentSnapshot() {
  return {
    ...state,
    activeTxCount: activeTransactions.size,
    activeTxLabels: Array.from(activeTransactions.values()).map(v => v.label),
    hasUnsaved: hasUnsavedWork(),
    unsavedSources: Array.from(unsavedSources),
    safeToReload: isSafeToReload(),
  };
}

function notifyListeners() {
  const snap = getDeploymentSnapshot();
  listeners.forEach(fn => {
    try {
      fn(snap);
    } catch (err) {
      console.error('[DeploymentManager] Listener error:', err);
    }
  });
}

export function subscribeDeploymentState(listener) {
  listeners.add(listener);
  listener(getDeploymentSnapshot());
  return () => listeners.delete(listener);
}

export function beginTransaction(label = 'API Mutation') {
  const id = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  activeTransactions.set(id, { label, startedAt: Date.now() });
  notifyListeners();
  return id;
}

export function endTransaction(id) {
  if (!id) return;
  if (activeTransactions.delete(id)) {
    notifyListeners();
  }
}

export function markUnsavedChanges(sourceKey, isDirty) {
  if (!sourceKey) return;
  const changed = isDirty ? !unsavedSources.has(sourceKey) : unsavedSources.has(sourceKey);
  if (isDirty) {
    unsavedSources.add(sourceKey);
  } else {
    unsavedSources.delete(sourceKey);
  }
  if (changed) notifyListeners();
}

/**
 * Installs a non-invasive window.fetch wrapper to track all in-flight mutating API calls
 * (POST, PUT, PATCH, DELETE) so reloads wait until server responses complete.
 */
export function installTransactionFetchTracker() {
  if (fetchTrackerInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  fetchTrackerInstalled = true;
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async function trackedFetch(input, init = {}) {
    const method = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const urlStr = typeof input === 'string' ? input : (input?.url || '');
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    const isInternalCheck =
      urlStr.includes('/version.json') ||
      urlStr.includes('/index.html') ||
      urlStr.includes('/api/ping') ||
      urlStr.includes('/api/health') ||
      urlStr.includes('/api/activity') ||
      urlStr.includes('/api/auth/verify');

    if (!isMutation || isInternalCheck) {
      return nativeFetch(input, init);
    }

    const endpointShort = urlStr.split('?')[0].slice(-45);
    const txId = beginTransaction(`${method} ${endpointShort}`);
    try {
      const response = await nativeFetch(input, init);
      if (response.ok) {
        window.dispatchEvent(new CustomEvent('db:save-ok'));
      } else if (response.status >= 500) {
        window.dispatchEvent(new CustomEvent('db:save-error', {
          detail: {
            status: response.status,
            endpoint: endpointShort,
            message: `Server error (${response.status}) while saving to database. Please retry.`
          }
        }));
      }
      return response;
    } catch (err) {
      window.dispatchEvent(new CustomEvent('db:save-error', {
        detail: {
          status: 0,
          endpoint: endpointShort,
          message: 'Network connection lost while saving to database. Please check connection and retry.'
        }
      }));
      throw err;
    } finally {
      endTransaction(txId);
    }
  };
}

function readReloadMeta() {
  try {
    const raw = sessionStorage.getItem(RELOAD_META_KEY);
    if (!raw) return { attempts: 0, lastAttemptTs: 0, windowStartTs: 0, targetBuildId: '' };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed.attempts) || 0,
      lastAttemptTs: Number(parsed.lastAttemptTs) || 0,
      windowStartTs: Number(parsed.windowStartTs) || 0,
      targetBuildId: String(parsed.targetBuildId || ''),
    };
  } catch (_) {
    return { attempts: 0, lastAttemptTs: 0, windowStartTs: 0, targetBuildId: '' };
  }
}

function writeReloadMeta(meta) {
  try {
    sessionStorage.setItem(RELOAD_META_KEY, JSON.stringify(meta));
  } catch (_) { }
}

export function clearReloadLoopGuard() {
  try {
    sessionStorage.removeItem(RELOAD_META_KEY);
  } catch (_) { }
  if (state.reloadBlockedByLimit) {
    state.reloadBlockedByLimit = false;
    notifyListeners();
  }
}

function broadcastMessage(payload) {
  const msg = { ...payload, senderTabId: tabId, ts: Date.now() };
  try {
    if (broadcastChannel) {
      broadcastChannel.postMessage(msg);
    }
  } catch (_) { }
  try {
    localStorage.setItem(TAB_SYNC_STORAGE_KEY, JSON.stringify(msg));
  } catch (_) { }
}

function handleIncomingTabMessage(msg) {
  if (!msg || msg.senderTabId === tabId) return;

  if (msg.type === 'NEW_BUILD_DETECTED' && msg.buildId) {
    if (msg.buildId !== state.currentBuildId && !state.updateAvailable) {
      logInfo(`Received NEW_BUILD_DETECTED from sibling tab: ${msg.buildId}`);
      state.remoteBuildId = msg.buildId;
      state.remoteCommitSha = msg.commitSha || null;
      state.updateAvailable = true;
      notifyListeners();
    }
  } else if (msg.type === 'RELOAD_COORDINATED' && msg.buildId) {
    logInfo(`Sibling tab initiated coordinated reload for build ${msg.buildId}`);
    if (msg.buildId !== state.currentBuildId && !state.updateAvailable) {
      state.remoteBuildId = msg.buildId;
      state.updateAvailable = true;
      notifyListeners();
    }
  }
}

/**
 * Safely triggers a page reload (or targetUrl navigation) with:
 * - Active transaction & unsaved-form protection (unless forceManual = true)
 * - sessionStorage infinite-loop protection
 * - Multi-tab coordination lock
 */
export function triggerSafeReload(reason = 'update', { targetUrl = null, forceManual = false } = {}) {
  if (typeof window === 'undefined') return false;

  if (!forceManual && !isSafeToReload()) {
    logWarn(`Reload deferred (${reason}) — activeTx=${activeTransactions.size}, hasUnsaved=${hasUnsavedWork()}, offline=${state.isOffline}`);
    return false;
  }

  const now = Date.now();
  const meta = readReloadMeta();

  if (!forceManual) {
    // Check cooldown
    if (meta.lastAttemptTs && now - meta.lastAttemptTs < RELOAD_COOLDOWN_MS) {
      logWarn(`Reload skipped (${reason}) — within ${RELOAD_COOLDOWN_MS / 1000}s cooldown.`);
      return false;
    }

    // Reset window if expired
    const inSameWindow = meta.windowStartTs && now - meta.windowStartTs < RELOAD_WINDOW_MS;
    const attemptsInWindow = inSameWindow ? meta.attempts : 0;

    if (attemptsInWindow >= MAX_AUTO_RELOADS_PER_WINDOW) {
      logWarn(`Auto-reload limit reached (${attemptsInWindow}/${MAX_AUTO_RELOADS_PER_WINDOW} in 60s). Showing manual prompt.`);
      state.reloadBlockedByLimit = true;
      state.updateAvailable = true;
      notifyListeners();
      return false;
    }

    // Multi-tab coordination lock: avoid simultaneous stampede within 2.5s
    try {
      const rawLock = localStorage.getItem(RELOAD_LOCK_KEY);
      if (rawLock) {
        const lock = JSON.parse(rawLock);
        if (lock.tabId !== tabId && now - (Number(lock.ts) || 0) < 2500) {
          logInfo('Another tab is reloading right now; deferring reload slightly.');
          return false;
        }
      }
      localStorage.setItem(RELOAD_LOCK_KEY, JSON.stringify({ tabId, ts: now, buildId: state.remoteBuildId || '' }));
    } catch (_) { }

    writeReloadMeta({
      attempts: attemptsInWindow + 1,
      lastAttemptTs: now,
      windowStartTs: inSameWindow ? meta.windowStartTs : now,
      targetBuildId: state.remoteBuildId || meta.targetBuildId || '',
    });
  } else {
    clearReloadLoopGuard();
  }

  broadcastMessage({ type: 'RELOAD_COORDINATED', buildId: state.remoteBuildId || state.currentBuildId });
  logInfo(`Executing safe reload (reason=${reason}, targetBuild=${state.remoteBuildId || 'latest'})`);

  if (targetUrl) {
    window.location.assign(targetUrl);
  } else {
    window.location.reload();
  }
  return true;
}

export async function checkForDeploymentUpdate() {
  if (typeof window === 'undefined') return { ok: false, reason: 'no_window' };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    state.isOffline = true;
    state.lastCheckError = 'Offline';
    notifyListeners();
    return { ok: false, reason: 'offline' };
  }

  state.isOffline = false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const abortTimer = controller ? setTimeout(() => controller.abort(), 8000) : null;

  try {
    // Primary check: /version.json (contains buildId + commitSha + buildTime)
    const vRes = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
      signal: controller?.signal,
    });

    if (vRes.ok) {
      const contentType = String(vRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const data = await vRes.json();
        const remoteBuildId = String(data?.buildId || '').trim();
        const remoteSha = String(data?.commitSha || '').trim();
        state.lastCheckedAt = Date.now();
        state.lastCheckError = null;

        if (remoteBuildId && state.currentBuildId !== 'dev-local' && remoteBuildId !== state.currentBuildId) {
          const isNewDetection = !state.updateAvailable || state.remoteBuildId !== remoteBuildId;
          state.remoteBuildId = remoteBuildId;
          state.remoteCommitSha = remoteSha || null;
          state.remoteBuildTime = data?.buildTime || null;
          state.updateAvailable = true;

          if (isNewDetection) {
            logInfo(
              `New deployment detected! current=${state.currentBuildId} (${state.currentCommitSha}) -> remote=${remoteBuildId} (${remoteSha})`
            );
            broadcastMessage({
              type: 'NEW_BUILD_DETECTED',
              buildId: remoteBuildId,
              commitSha: remoteSha,
            });
          }
          notifyListeners();
          return { ok: true, updateAvailable: true, remoteBuildId };
        }

        notifyListeners();
        return { ok: true, updateAvailable: state.updateAvailable, remoteBuildId };
      }
    }

    // Fallback check: /index.html entry script hash comparison
    if (initialEntryScriptSrc) {
      const hRes = await fetch(`/index.html?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
        signal: controller?.signal,
      });
      if (hRes.ok) {
        const html = await hRes.text();
        const match = html.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']*\/assets\/[^"']+)["']/i);
        state.lastCheckedAt = Date.now();
        state.lastCheckError = null;
        if (match && match[1] && match[1] !== initialEntryScriptSrc) {
          state.remoteBuildId = match[1];
          state.updateAvailable = true;
          logInfo(`New deployment detected via index.html script hash: ${match[1]}`);
          broadcastMessage({ type: 'NEW_BUILD_DETECTED', buildId: match[1] });
          notifyListeners();
          return { ok: true, updateAvailable: true, remoteBuildId: match[1] };
        }
      }
    }

    state.lastCheckedAt = Date.now();
    notifyListeners();
    return { ok: true, updateAvailable: state.updateAvailable };
  } catch (err) {
    state.lastCheckError = err?.name === 'AbortError' ? 'Timeout' : (err?.message || 'Network error');
    logWarn(`Deployment check failed: ${state.lastCheckError}`);
    notifyListeners();
    return { ok: false, reason: state.lastCheckError };
  } finally {
    if (abortTimer) clearTimeout(abortTimer);
  }
}

export function startDeploymentManager() {
  if (managerStarted || typeof window === 'undefined') return () => {};
  managerStarted = true;

  installTransactionFetchTracker();
  initialEntryScriptSrc =
    document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') || '';

  logInfo(`Initialized. buildId=${state.currentBuildId}, commit=${state.currentCommitSha}`);

  // Setup multi-tab coordination
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = (e) => handleIncomingTabMessage(e.data);
    } catch (_) { }
  }

  const onStorage = (e) => {
    if (e.key === TAB_SYNC_STORAGE_KEY && e.newValue) {
      try {
        handleIncomingTabMessage(JSON.parse(e.newValue));
      } catch (_) { }
    }
  };

  const onVisibilityChange = () => {
    if (!document.hidden) {
      checkForDeploymentUpdate();
    }
  };

  const onOnline = () => {
    state.isOffline = false;
    state.lastCheckError = null;
    notifyListeners();
    checkForDeploymentUpdate();
  };

  const onOffline = () => {
    state.isOffline = true;
    notifyListeners();
  };

  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  // Initial check (skip tight loop in dev unless version.json matches)
  checkForDeploymentUpdate();
  pollTimer = setInterval(() => {
    if (!document.hidden) {
      checkForDeploymentUpdate();
    }
  }, DEPLOYMENT_CHECK_INTERVAL_MS);

  return () => {
    managerStarted = false;
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    if (broadcastChannel) {
      try { broadcastChannel.close(); } catch (_) {}
      broadcastChannel = null;
    }
  };
}

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('chunkloaderror') ||
    msg.includes('loading chunk')
  );
}
