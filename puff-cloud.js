/* =========================================================================
   Puff cloud layer — sign-in, cloud sync, billing
   - Google sign-in: native via @capgo/capacitor-social-login, web via Google Identity Services
   - Cloud sync: after sign-in, local data and the server copy are merged (nothing is lost),
     then every local change is pushed automatically (debounced) and pulled again on resume
   - Billing: RevenueCat (@revenuecat/purchases-capacitor); the server learns the tier via webhook
   Loaded before puff-redesign.js and app.js. Talks to app.js through window.PuffApp.
   ========================================================================= */
(function () {
  "use strict";

  const CLOUD_CONFIG = {
    // Google Cloud Console → Credentials → OAuth client ID (type "Web application")
    googleWebClientId: "REPLACE_WITH_WEB_CLIENT_ID.apps.googleusercontent.com",
    // Google Cloud Console → OAuth client ID (type "iOS", bundle id com.shaygu.puff)
    googleIOSClientId: "REPLACE_WITH_IOS_CLIENT_ID.apps.googleusercontent.com",
    // Sign in with Apple uses the app's bundle id
    appleClientId: "com.shaygu.puff",
    // RevenueCat → Project → API keys → public Google Play SDK key
    revenueCatAndroidKey: "",
    // RevenueCat → Project → API keys → public App Store SDK key (starts with "appl_")
    revenueCatAppleKey: "",
    // RevenueCat entitlement identifiers (must match the dashboard)
    entitlements: { plus: "plus", pro: "pro" },
  };

  const KEYS = {
    data: "affirm-pingu-data-v3",
    diary: "affirm-pingu-diary-v1",
    ai: "affirm-pingu-ai-v1",
    theme: "affirm-pingu-theme-v1",
    locale: "affirm-pingu-locale-v1",
    onboardingProfile: "puff-onboarding-profile-v1",
    reminder: "puff-reminder-v1",
    sky: "puff-sky-mode-v1",
  };
  const SYNCED = new Set(Object.values(KEYS));
  const META_KEY = "puff-sync-meta-v1";
  // fields in the AI blob that must never leave the device
  const AI_LOCAL_ONLY = ["apiKey", "cloudToken", "cloudApiBase", "cloudEmail", "cloudPhone", "cloudPhoneMasked", "cloudHasEmail", "cloudHasPhone", "cloudCanChat", "cloudCredits", "cloudPlanExpiresAt", "cloudUserId", "cloudTier", "cloudTierExpiresAt", "cloudDailyLimit", "cloudRemainingToday", "cloudHasGoogle"];

  const app = () => window.PuffApp || null;
  const rawSet = Storage.prototype.setItem;
  const rawRemove = Storage.prototype.removeItem;

  function read(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      rawSet.call(localStorage, key, typeof value === "string" ? value : JSON.stringify(value));
    } catch {}
  }
  function meta() {
    return read(META_KEY, {}) || {};
  }
  function setMeta(patch) {
    write(META_KEY, Object.assign(meta(), patch));
  }
  function signedIn() {
    try {
      return Boolean(app()?.hasSession());
    } catch {
      return false;
    }
  }
  function isNative() {
    return Boolean(window.Capacitor?.isNativePlatform?.());
  }
  function platform() {
    try {
      return window.Capacitor?.getPlatform?.() || "web";
    } catch {
      return "web";
    }
  }
  function revenueCatKey() {
    return platform() === "ios" ? CLOUD_CONFIG.revenueCatAppleKey : CLOUD_CONFIG.revenueCatAndroidKey;
  }

  /* ---------------- snapshot / restore ---------------- */
  function stripBigImages(obj) {
    if (!obj || typeof obj !== "object") return obj;
    const out = Array.isArray(obj) ? [] : {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && v.startsWith("data:") && v.length > 120000) continue; // custom photos stay local
      out[k] = v && typeof v === "object" ? stripBigImages(v) : v;
    }
    return out;
  }
  function snapshot() {
    const aiBlob = read(KEYS.ai, {}) || {};
    AI_LOCAL_ONLY.forEach((k) => delete aiBlob[k]);
    return {
      v: 1,
      at: Number(meta().localChangedAt) || Date.now(),
      data: read(KEYS.data, null),
      diary: read(KEYS.diary, []),
      ai: aiBlob,
      theme: stripBigImages(read(KEYS.theme, null)),
      extras: {
        locale: localStorage.getItem(KEYS.locale),
        onboardingProfile: read(KEYS.onboardingProfile, null),
        reminder: read(KEYS.reminder, null),
        sky: localStorage.getItem(KEYS.sky),
      },
    };
  }
  function restore(snap) {
    if (!snap) return;
    if (snap.data) write(KEYS.data, snap.data);
    if (Array.isArray(snap.diary)) write(KEYS.diary, snap.diary);
    if (snap.ai) {
      const local = read(KEYS.ai, {}) || {};
      const merged = Object.assign({}, snap.ai);
      AI_LOCAL_ONLY.forEach((k) => { if (k in local) merged[k] = local[k]; });
      write(KEYS.ai, merged);
    }
    if (snap.theme) {
      const local = read(KEYS.theme, {}) || {};
      const merged = Object.assign({}, snap.theme);
      // keep local-only custom photos
      for (const [k, v] of Object.entries(local)) if (typeof v === "string" && v.startsWith("data:") && !(k in merged)) merged[k] = v;
      write(KEYS.theme, merged);
    }
    const ex = snap.extras || {};
    if (ex.locale) rawSet.call(localStorage, KEYS.locale, ex.locale);
    if (ex.onboardingProfile) write(KEYS.onboardingProfile, ex.onboardingProfile);
    if (ex.reminder) write(KEYS.reminder, ex.reminder);
    if (ex.sky) rawSet.call(localStorage, KEYS.sky, ex.sky);
  }

  /* ---------------- merge (never drops data) ---------------- */
  const byTime = (x) => Date.parse(x?.updatedAt || x?.savedAt || x?.createdAt || 0) || 0;
  function unionById(a = [], b = [], pickNewer = true) {
    const map = new Map();
    [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].forEach((item) => {
      if (!item) return;
      const id = item.id || `${item.text || item.content || ""}|${item.createdAt || item.savedAt || ""}`;
      const prev = map.get(id);
      if (!prev || (pickNewer && byTime(item) >= byTime(prev))) map.set(id, item);
    });
    return [...map.values()];
  }
  function maxMap(a = {}, b = {}) {
    const out = Object.assign({}, a);
    for (const [k, v] of Object.entries(b || {})) out[k] = Math.max(Number(out[k]) || 0, Number(v) || 0);
    return out;
  }
  function orMap(a = {}, b = {}) {
    const out = Object.assign({}, a);
    for (const [k, v] of Object.entries(b || {})) {
      const p = out[k] || {};
      out[k] = { robotic: Boolean(p.robotic || v?.robotic), visual: Boolean(p.visual || v?.visual) };
    }
    return out;
  }
  function mergeProfile(newer = {}, older = {}) {
    const out = Object.assign({}, older);
    for (const [k, v] of Object.entries(newer || {})) if (typeof v === "string" ? v.trim() : v != null) out[k] = v;
    return out;
  }
  function merge(local, remote) {
    if (!remote) return local;
    if (!local) return remote;
    const localNewer = Number(local.at || 0) >= Number(remote.at || 0);
    const N = localNewer ? local : remote; // newer snapshot wins for single values
    const O = localNewer ? remote : local;
    const out = { v: 1, at: Math.max(Number(local.at) || 0, Number(remote.at) || 0) };

    // affirmations / rituals
    const nd = N.data || {};
    const od = O.data || {};
    out.data = Object.assign({}, od, nd, {
      days: maxMap(od.days, nd.days),
      timeDays: maxMap(od.timeDays, nd.timeDays),
      ritualDays: orMap(od.ritualDays, nd.ritualDays),
      affirmHistory: unionById(od.affirmHistory, nd.affirmHistory).sort((x, y) => byTime(y) - byTime(x)).slice(0, 300),
      customTags: unionById(od.customTags, nd.customTags, false),
      affirmation: nd.affirmation || od.affirmation || "",
      roboticAffirmation: nd.roboticAffirmation || od.roboticAffirmation || "",
    });
    if (!N.data && !O.data) out.data = null;

    // journal: union of entries, newest edit wins per entry
    out.diary = unionById(O.diary, N.diary).sort((x, y) => String(x.createdAt).localeCompare(String(y.createdAt)));

    // AI: profile per field, memory union, chat history from the newer device
    const na = N.ai || {};
    const oa = O.ai || {};
    const memory = [];
    [...(oa.coachMemory || []), ...(na.coachMemory || [])].forEach((m) => { if (typeof m === "string" && m.trim() && !memory.includes(m)) memory.push(m); });
    out.ai = Object.assign({}, oa, na, {
      coachProfile: mergeProfile(na.coachProfile, oa.coachProfile),
      coachMemory: memory.slice(-80),
      messages: (na.messages && na.messages.length ? na.messages : oa.messages) || [],
    });

    out.theme = Object.assign({}, O.theme || {}, N.theme || {});
    out.extras = Object.assign({}, O.extras || {}, N.extras || {});
    return out;
  }
  const fingerprint = (snap) => {
    try {
      const s = JSON.parse(JSON.stringify(snap));
      delete s.at;
      return JSON.stringify(s);
    } catch {
      return "";
    }
  };

  /* ---------------- sync engine ---------------- */
  let pushTimer = 0;
  let syncing = null;
  const listeners = new Set();
  let status = { state: "idle", at: Number(meta().syncedAt) || 0 };
  function setStatus(next) {
    status = Object.assign({}, status, next);
    listeners.forEach((fn) => { try { fn(status); } catch {} });
  }

  // mark dirty whenever the app writes one of the synced keys
  Storage.prototype.setItem = function (key, value) {
    rawSet.call(this, key, value);
    if (this === window.localStorage && SYNCED.has(key)) markDirty();
  };
  Storage.prototype.removeItem = function (key) {
    rawRemove.call(this, key);
    if (this === window.localStorage && SYNCED.has(key)) markDirty();
  };
  function markDirty() {
    write(META_KEY, Object.assign(meta(), { dirty: true, localChangedAt: Date.now() }));
    if (!signedIn()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => sync({ reason: "change" }), 4000);
  }

  async function api(path, opts = {}) {
    const a = app();
    if (!a) throw new Error("app_not_ready");
    const { res, data } = await a.cloudFetch(path, Object.assign({ timeoutMs: 15000 }, opts));
    return { status: res.status, ok: res.ok, data };
  }

  /**
   * Pull → merge → (write locally) → push. Returns true if local data changed.
   * `reloadOnChange` reloads the page so app.js picks up merged data.
   */
  async function sync({ reason = "manual", reloadOnChange = false } = {}) {
    if (!signedIn()) return false;
    if (syncing) return syncing;
    syncing = (async () => {
      setStatus({ state: "syncing" });
      try {
        let changed = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          const pulled = await api("/v1/sync", { method: "GET" });
          if (pulled.status === 401) throw new Error("unauthorized");
          if (!pulled.ok) throw new Error("pull_failed");
          const remote = pulled.data?.data || null;
          const remoteAt = Number(pulled.data?.updatedAt) || 0;
          const m = meta();
          const local = snapshot();
          let next = local;
          if (remote && remoteAt > (Number(m.remoteAt) || 0)) {
            next = merge(local, remote);
            if (fingerprint(next) !== fingerprint(local)) {
              restore(next);
              changed = true;
            }
          }
          const needPush = !remote || m.dirty || fingerprint(next) !== fingerprint(remote);
          if (!needPush) {
            setMeta({ remoteAt, dirty: false, syncedAt: Date.now() });
            break;
          }
          const pushed = await api("/v1/sync", { method: "PUT", body: JSON.stringify({ data: next, baseUpdatedAt: remoteAt }) });
          if (pushed.status === 409) continue; // another device wrote meanwhile → pull again
          if (pushed.status === 413) throw new Error("too_large");
          if (!pushed.ok) throw new Error("push_failed");
          setMeta({ remoteAt: Number(pushed.data?.updatedAt) || Date.now(), dirty: false, syncedAt: Date.now() });
          break;
        }
        setStatus({ state: "ok", at: Date.now(), error: null });
        if (changed && reloadOnChange) {
          setMeta({ justReloaded: Date.now() });
          window.location.reload();
        }
        return changed;
      } catch (err) {
        setStatus({ state: "error", error: String(err?.message || err) });
        return false;
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  }

  let autoStarted = false;
  function startAutoSync() {
    if (!signedIn()) return;
    if (autoStarted) return;
    autoStarted = true;
    // on launch: merge anything newer from other devices (reload once if needed)
    const recentlyReloaded = Date.now() - (Number(meta().justReloaded) || 0) < 15000;
    sync({ reason: "launch", reloadOnChange: !recentlyReloaded });
    document.addEventListener("visibilitychange", () => {
      if (!signedIn()) return;
      if (document.hidden) sync({ reason: "background" });
      else {
        const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
        sync({ reason: "resume", reloadOnChange: !typing });
      }
    });
    setInterval(() => { if (meta().dirty) sync({ reason: "interval" }); }, 60000);
  }

  /* ---------------- Google sign-in ---------------- */
  function socialPlugin() {
    return window.Capacitor?.Plugins?.SocialLogin || null;
  }
  let gsiLoaded = null;
  function loadGsi() {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (gsiLoaded) return gsiLoaded;
    gsiLoaded = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("gsi_load_failed"));
      document.head.appendChild(s);
    });
    return gsiLoaded;
  }
  async function googleIdToken() {
    const plugin = socialPlugin();
    if (plugin && isNative()) {
      const google = { webClientId: CLOUD_CONFIG.googleWebClientId, skipAuthOnlyAuthorizationAfterSignIn: true };
      if (platform() === "ios") google.iOSClientId = CLOUD_CONFIG.googleIOSClientId;
      await plugin.initialize({ google });
      const res = await plugin.login({ provider: "google", options: { scopes: ["email", "profile"] } });
      const token = res?.result?.idToken || res?.idToken || res?.result?.credential?.idToken;
      if (!token) throw new Error("google_no_token");
      return token;
    }
    if (isNative()) throw new Error("google_plugin_missing");
    await loadGsi();
    return new Promise((resolve, reject) => {
      window.google.accounts.id.initialize({
        client_id: CLOUD_CONFIG.googleWebClientId,
        callback: (resp) => (resp?.credential ? resolve(resp.credential) : reject(new Error("google_cancelled"))),
        ux_mode: "popup",
      });
      window.google.accounts.id.prompt((n) => {
        if (n.isNotDisplayed?.() || n.isSkippedMoment?.()) reject(new Error("google_prompt_blocked"));
      });
    });
  }
  async function signInWithGoogle() {
    if (CLOUD_CONFIG.googleWebClientId.startsWith("REPLACE_")) throw new Error("google_not_configured");
    const idToken = await googleIdToken();
    const r = await api("/v1/auth/google", { method: "POST", body: JSON.stringify({ idToken }) });
    if (!r.ok || !r.data?.token) throw new Error(r.data?.error || "google_signin_failed");
    app().setSession(r.data.token, r.data.user);
    await afterSignIn();
    return r.data.user;
  }
  /* ---------------- Sign in with Apple (iOS) ---------------- */
  function appleAvailable() {
    return platform() === "ios" && Boolean(socialPlugin());
  }
  async function signInWithApple() {
    const plugin = socialPlugin();
    if (!plugin || platform() !== "ios") throw new Error("apple_unavailable");
    await plugin.initialize({ apple: { clientId: CLOUD_CONFIG.appleClientId } });
    const res = await plugin.login({ provider: "apple", options: { scopes: ["email", "name"] } });
    const result = res?.result || res || {};
    const idToken = result.idToken;
    if (!idToken) throw new Error("apple_no_token");
    const p = result.profile || {};
    const name = [p.givenName, p.familyName].filter(Boolean).join(" ").trim();
    const r = await api("/v1/auth/apple", { method: "POST", body: JSON.stringify({ idToken, name }) });
    if (!r.ok || !r.data?.token) throw new Error(r.data?.error || "apple_signin_failed");
    app().setSession(r.data.token, r.data.user);
    await afterSignIn();
    return r.data.user;
  }

  async function afterSignIn() {
    setMeta({ remoteAt: 0, dirty: true }); // first sync after sign-in always merges both ways
    await billingLogin();
    const changed = await sync({ reason: "signin" });
    if (changed) {
      setMeta({ justReloaded: Date.now() });
      setTimeout(() => window.location.reload(), 600);
    }
  }

  /* ---------------- account ---------------- */
  async function deleteAccount() {
    const r = await api("/v1/account/delete", { method: "POST", body: "{}" });
    if (!r.ok) throw new Error("delete_failed");
    try { await window.Capacitor?.Plugins?.Purchases?.logOut?.(); } catch {}
    app()?.logout();
    setMeta({ remoteAt: 0, dirty: false, syncedAt: 0 });
  }
  function signOut() {
    sync({ reason: "signout" }).finally(() => {
      try { window.Capacitor?.Plugins?.Purchases?.logOut?.(); } catch {}
      app()?.logout();
      setMeta({ remoteAt: 0, dirty: false });
    });
  }

  /* ---------------- billing (RevenueCat) ---------------- */
  function purchasesPlugin() {
    return window.Capacitor?.Plugins?.Purchases || null;
  }
  let rcConfigured = false;
  async function billingLogin() {
    const P = purchasesPlugin();
    const id = app()?.getAi?.()?.cloudUserId;
    if (!P || !revenueCatKey()) return;
    try {
      if (!rcConfigured) {
        await P.configure({ apiKey: revenueCatKey(), appUserID: id ? `puff_${id}` : undefined });
        rcConfigured = true;
      } else if (id) {
        await P.logIn({ appUserID: `puff_${id}` });
      }
    } catch {}
  }
  async function purchase(productId) {
    const P = purchasesPlugin();
    if (!P || !revenueCatKey()) return { ok: false, reason: "unavailable" };
    if (!signedIn()) return { ok: false, reason: "signin_required" };
    try {
      await billingLogin();
      const offerings = await P.getOfferings();
      const all = Object.values(offerings?.all || {}).flatMap((o) => o.availablePackages || []);
      const pkg = all.find((p) => p.product?.identifier === productId || p.product?.identifier?.startsWith(productId + ":") || p.identifier === productId);
      if (!pkg) return { ok: false, reason: "no-package" };
      const res = await P.purchasePackage({ aPackage: pkg });
      const active = Object.keys(res?.customerInfo?.entitlements?.active || {});
      // the server learns the tier via webhook; refresh shortly after
      setTimeout(() => app()?.refreshEntitlement?.(), 2500);
      setTimeout(() => app()?.refreshEntitlement?.(), 8000);
      return { ok: active.length > 0, tier: active.includes(CLOUD_CONFIG.entitlements.pro) ? "pro" : "plus" };
    } catch (err) {
      return { ok: false, reason: err?.userCancelled || err?.code === "1" ? "cancelled" : "error" };
    }
  }
  async function restorePurchases() {
    const P = purchasesPlugin();
    if (!P || !revenueCatKey()) return { ok: false, reason: "unavailable" };
    try {
      await billingLogin();
      const res = await P.restorePurchases();
      setTimeout(() => app()?.refreshEntitlement?.(), 2500);
      return { ok: Object.keys(res?.customerInfo?.entitlements?.active || {}).length > 0 };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  window.PuffCloud = {
    config: CLOUD_CONFIG,
    sync,
    startAutoSync,
    signInWithGoogle,
    signInWithApple,
    appleAvailable,
    platform,
    afterSignIn,
    signOut,
    deleteAccount,
    billingLogin,
    status: () => status,
    onStatus: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    _merge: merge, // exposed for testing
  };
  window.PuffBilling = { purchase, restore: restorePurchases };
})();
