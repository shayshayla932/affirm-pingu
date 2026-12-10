const encoder = new TextEncoder();

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "authorization, content-type, x-admin-secret, x-tz-offset",
      "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
      vary: "Origin",
    },
  });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("origin") || "*";
  const configured = String(env.CORS_ORIGINS || "*").trim();
  if (configured === "*") return "*";
  const allowed = configured.split(",").map((value) => value.trim());
  return allowed.includes(origin) ? origin : allowed[0] || "*";
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

async function signToken(userId, secret) {
  const payload = base64Url(encoder.encode(JSON.stringify({ sub: Number(userId), exp: Math.floor(Date.now() / 1000) + 90 * 86400 })));
  const signature = base64Url(await hmac(payload, secret));
  return `${payload}.${signature}`;
}

async function verifyToken(token, secret) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature) return null;
  const expected = await hmac(payload, secret);
  const actual = fromBase64Url(signature);
  if (actual.length !== expected.length) return null;
  let mismatch = 0;
  for (let i = 0; i < actual.length; i += 1) mismatch |= actual[i] ^ expected[i];
  if (mismatch) return null;
  const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
  return parsed.exp > Date.now() / 1000 ? parsed : null;
}

const PASSWORD_HASH_ITERATIONS = 100000;

async function hashPassword(password, saltBytes = crypto.getRandomValues(new Uint8Array(16))) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PASSWORD_HASH_ITERATIONS }, material, 256);
  return `pbkdf2-sha256$${PASSWORD_HASH_ITERATIONS}$${base64Url(saltBytes)}$${base64Url(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  const [algorithm, rounds, salt, expected] = String(stored || "").split("$");
  if (algorithm !== "pbkdf2-sha256" || !salt || !expected) return false;
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(salt), iterations: Number(rounds) }, material, 256));
  const target = fromBase64Url(expected);
  if (bits.length !== target.length) return false;
  let mismatch = 0;
  for (let i = 0; i < bits.length; i += 1) mismatch |= bits[i] ^ target[i];
  return mismatch === 0;
}

function normalizePhone(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("86") && digits.length >= 13) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("1")) return `+86${digits}`;
  if (String(raw || "").trim().startsWith("+") && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : "";
}

function parseIdentity(body) {
  const rawEmail = String(body?.email || "").trim().toLowerCase();
  return {
    email: rawEmail.includes("@") ? rawEmail : "",
    phone: normalizePhone(body?.phone || body?.phoneNumber || ""),
    password: String(body?.password || ""),
  };
}

function maskPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length > 4 ? `${String(phone).slice(0, 3)}****${digits.slice(-4)}` : String(phone || "");
}

function safePreviewUrl(raw) {
  try {
    const url = new URL(String(raw || "").trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) return null;
    return url;
  } catch {
    return null;
  }
}

function htmlAttribute(tag, name) {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match ? match[1].trim() : "";
}

function htmlMeta(html, keys) {
  const wanted = new Set(keys.map((key) => key.toLowerCase()));
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const key = (htmlAttribute(tag, "property") || htmlAttribute(tag, "name")).toLowerCase();
    if (wanted.has(key)) return htmlAttribute(tag, "content");
  }
  return "";
}

const USER_COLUMNS = "id, email, phone, credits, plan_expires_at, google_sub, apple_sub, display_name, tier, tier_expires_at";

function effectiveTier(user) {
  const t = String(user?.tier || "free");
  if ((t === "plus" || t === "pro") && (!user.tier_expires_at || Date.parse(user.tier_expires_at) > Date.now())) return t;
  // legacy redeem-code plans count as Plus while they last
  if (user?.plan_expires_at && Date.parse(user.plan_expires_at) > Date.now() && Number(user.credits) > 0) return "plus";
  return "free";
}

function freeDailyLimit(env) {
  if (String(env.PAYWALL_MODE || "").toLowerCase() === "hard") return 0;
  const n = Number(env.FREE_DAILY_CHATS);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 20;
}

function paidDailyCap(env) {
  return Math.max(50, Number(env.PAID_DAILY_CAP) || 300); // fair-use guard, not shown as a limit
}

// user's local day from the x-tz-offset header (minutes east of UTC, like -Date#getTimezoneOffset())
function localDay(request) {
  let offset = Number(request.headers.get("x-tz-offset"));
  if (!Number.isFinite(offset)) offset = 480;
  offset = Math.max(-720, Math.min(840, Math.round(offset)));
  return new Date(Date.now() + offset * 60000).toISOString().slice(0, 10);
}

async function usedToday(env, userId, day) {
  const row = await env.DB.prepare("SELECT chats FROM usage_daily WHERE user_id = ? AND day = ?").bind(userId, day).first();
  return Number(row?.chats) || 0;
}

function userPayload(user, env, used = 0) {
  const tier = effectiveTier(user);
  const limit = tier === "free" ? freeDailyLimit(env) : null;
  const remaining = limit == null ? null : Math.max(0, limit - used);
  return {
    id: user.id,
    email: user.email || null,
    phone: user.phone || null,
    phoneMasked: maskPhone(user.phone),
    hasEmail: Boolean(user.email),
    hasPhone: Boolean(user.phone),
    hasGoogle: Boolean(user.google_sub),
    hasApple: Boolean(user.apple_sub),
    displayName: user.display_name || null,
    tier,
    tierExpiresAt: tier === "free" ? null : user.tier_expires_at || user.plan_expires_at || null,
    dailyLimit: limit,
    usedToday: used,
    remainingToday: remaining,
    canChat: limit == null ? true : remaining > 0,
    // legacy fields kept so older app builds keep working
    creditsRemaining: user.credits,
    planExpiresAt: user.plan_expires_at,
  };
}

async function payloadFor(env, request, userId) {
  const user = await env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(userId).first();
  if (!user) return null;
  return userPayload(user, env, await usedToday(env, user.id, localDay(request)));
}

async function verifyGoogleIdToken(idToken, env) {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) return null;
  const info = await res.json().catch(() => null);
  if (!info || !info.sub) return null;
  const audiences = String(env.GOOGLE_CLIENT_IDS || "").split(",").map((v) => v.trim()).filter(Boolean);
  if (!audiences.length || !audiences.includes(info.aud)) return null;
  if (!["accounts.google.com", "https://accounts.google.com"].includes(info.iss)) return null;
  if (Number(info.exp) * 1000 < Date.now()) return null;
  return {
    sub: String(info.sub),
    email: info.email && String(info.email_verified) === "true" ? String(info.email).toLowerCase() : "",
    name: info.name ? String(info.name).slice(0, 40) : "",
  };
}

// Sign in with Apple: verify the identity token (RS256 JWT) against Apple's published keys.
let appleKeysCache = { at: 0, keys: [] };
async function appleKeys() {
  if (Date.now() - appleKeysCache.at < 6 * 3600 * 1000 && appleKeysCache.keys.length) return appleKeysCache.keys;
  const res = await fetch("https://appleid.apple.com/auth/keys");
  if (!res.ok) return appleKeysCache.keys;
  const data = await res.json().catch(() => null);
  appleKeysCache = { at: Date.now(), keys: Array.isArray(data?.keys) ? data.keys : [] };
  return appleKeysCache.keys;
}

async function verifyAppleIdToken(idToken, env) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
  } catch {
    return null;
  }
  if (header.alg !== "RS256") return null;
  const jwk = (await appleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromBase64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
  if (!valid) return null;
  const audiences = String(env.APPLE_CLIENT_IDS || "com.shaygu.puff").split(",").map((v) => v.trim()).filter(Boolean);
  if (payload.iss !== "https://appleid.apple.com" || !audiences.includes(payload.aud)) return null;
  if (Number(payload.exp) * 1000 < Date.now()) return null;
  return {
    sub: String(payload.sub),
    email: payload.email && String(payload.email_verified) !== "false" ? String(payload.email).toLowerCase() : "",
  };
}

const MAX_SYNC_BYTES = 1500000;

async function bodyOf(request) {
  try { return await request.json(); } catch { return {}; }
}

async function currentUser(request, env) {
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  const payload = match ? await verifyToken(match[1], env.JWT_SECRET) : null;
  return payload ? env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(payload.sub).first() : null;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const origin = allowedOrigin(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization, content-type, x-admin-secret, x-tz-offset", "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS" } });
  if (request.method === "GET" && url.pathname === "/health") return json({ ok: true, service: "puff-api" }, 200, origin);

  // Remote app config: switch between freemium (free daily chats) and hard paywall without an app update.
  if (request.method === "GET" && url.pathname === "/v1/config") {
    const mode = String(env.PAYWALL_MODE || "freemium").toLowerCase() === "hard" ? "hard" : "freemium";
    return json({ paywallMode: mode, freeDailyChats: mode === "hard" ? 0 : freeDailyLimit(env) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/link-preview") {
    const target = safePreviewUrl((await bodyOf(request)).url);
    if (!target) return json({ error: "invalid_url" }, 400, origin);
    try {
      const response = await fetch(target.href, {
        redirect: "follow",
        headers: {
          accept: "text/html,application/xhtml+xml",
          "user-agent": "Mozilla/5.0 (compatible; DreameyLinkPreview/1.0)",
        },
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("text/html")) {
        return json({ url: target.href }, 200, origin);
      }
      const html = (await response.text()).slice(0, 600000);
      const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
      const title = htmlMeta(html, ["og:title", "twitter:title"]) || titleTag;
      const image = htmlMeta(html, ["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"]);
      const siteName = htmlMeta(html, ["og:site_name", "application-name"]);
      let cover = "";
      if (image) {
        try { cover = new URL(image.replace(/&amp;/g, "&"), response.url || target.href).href; } catch { cover = ""; }
      }
      return json({
        url: response.url || target.href,
        title: String(title).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim().slice(0, 160),
        cover,
        siteName: String(siteName).trim().slice(0, 80),
      }, 200, origin);
    } catch {
      return json({ url: target.href }, 200, origin);
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/register") {
    const { email, phone, password } = parseIdentity(await bodyOf(request));
    if (!email && !phone) return json({ error: "identity_required" }, 400, origin);
    if (password.length < 8) return json({ error: "password_too_short" }, 400, origin);
    const existing = email
      ? await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first()
      : await env.DB.prepare("SELECT id FROM users WHERE phone = ?").bind(phone).first();
    if (existing) return json({ error: email ? "email_taken" : "phone_taken" }, 409, origin);
    const passwordHash = await hashPassword(password);
    try {
      const result = await env.DB.prepare("INSERT INTO users (email, phone, password_hash) VALUES (?, ?, ?)").bind(email || null, phone || null, passwordHash).run();
      const userId = result.meta.last_row_id;
      return json({ token: await signToken(userId, env.JWT_SECRET), user: await payloadFor(env, request, userId) }, 200, origin);
    } catch (error) {
      return json({ error: String(error).includes("UNIQUE") ? (email ? "email_taken" : "phone_taken") : "register_failed" }, 400, origin);
    }
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/login") {
    const { email, phone, password } = parseIdentity(await bodyOf(request));
    const user = email
      ? await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first()
      : phone ? await env.DB.prepare("SELECT * FROM users WHERE phone = ?").bind(phone).first() : null;
    if (!user || !(await verifyPassword(password, user.password_hash))) return json({ error: "invalid_credentials" }, 401, origin);
    return json({ token: await signToken(user.id, env.JWT_SECRET), user: await payloadFor(env, request, user.id) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/google") {
    const body = await bodyOf(request);
    const google = await verifyGoogleIdToken(String(body.idToken || ""), env);
    if (!google) return json({ error: "google_token_invalid" }, 401, origin);
    let row = await env.DB.prepare("SELECT id FROM users WHERE google_sub = ?").bind(google.sub).first();
    if (!row && google.email) {
      // link to an existing email/password account with the same verified email
      row = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(google.email).first();
      if (row) await env.DB.prepare("UPDATE users SET google_sub = ?, display_name = COALESCE(display_name, ?) WHERE id = ?").bind(google.sub, google.name || null, row.id).run();
    }
    if (!row) {
      if (!google.email) return json({ error: "google_email_required" }, 400, origin);
      const result = await env.DB.prepare("INSERT INTO users (email, password_hash, google_sub, display_name) VALUES (?, '', ?, ?)").bind(google.email, google.sub, google.name || null).run();
      row = { id: result.meta.last_row_id };
    }
    return json({ token: await signToken(row.id, env.JWT_SECRET), user: await payloadFor(env, request, row.id) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/apple") {
    const body = await bodyOf(request);
    const apple = await verifyAppleIdToken(String(body.idToken || ""), env);
    if (!apple) return json({ error: "apple_token_invalid" }, 401, origin);
    const name = String(body.name || "").trim().slice(0, 40) || null; // Apple only sends the name on first sign-in
    let row = await env.DB.prepare("SELECT id FROM users WHERE apple_sub = ?").bind(apple.sub).first();
    if (!row && apple.email && !apple.email.endsWith("@privaterelay.appleid.com")) {
      row = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(apple.email).first();
      if (row) await env.DB.prepare("UPDATE users SET apple_sub = ?, display_name = COALESCE(display_name, ?) WHERE id = ?").bind(apple.sub, name, row.id).run();
    }
    if (!row) {
      // users need an email or phone; Apple may hide the email, so fall back to a stable placeholder
      const placeholder = `${apple.sub.replace(/[^a-zA-Z0-9.]/g, "")}@apple.puff.invalid`;
      const email = apple.email || placeholder;
      const taken = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
      const result = await env.DB.prepare("INSERT INTO users (email, password_hash, apple_sub, display_name) VALUES (?, '', ?, ?)").bind(taken ? placeholder : email, apple.sub, name).run().catch(() => null);
      if (!result) return json({ error: "apple_signin_failed" }, 400, origin);
      row = { id: result.meta.last_row_id };
    }
    return json({ token: await signToken(row.id, env.JWT_SECRET), user: await payloadFor(env, request, row.id) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/webhooks/revenuecat") {
    // RevenueCat → Project settings → Integrations → Webhooks; set the Authorization header to REVENUECAT_WEBHOOK_SECRET
    if (!env.REVENUECAT_WEBHOOK_SECRET || request.headers.get("authorization") !== env.REVENUECAT_WEBHOOK_SECRET) return json({ error: "forbidden" }, 403, origin);
    const event = (await bodyOf(request)).event || {};
    const userId = Number(String(event.app_user_id || "").replace(/^puff_/, ""));
    if (!userId) return json({ ok: true, ignored: "no_user" }, 200, origin);
    const ents = Array.isArray(event.entitlement_ids) ? event.entitlement_ids : event.entitlement_id ? [event.entitlement_id] : [];
    const tier = ents.includes("pro") ? "pro" : ents.includes("plus") ? "plus" : null;
    const expires = event.expiration_at_ms ? new Date(Number(event.expiration_at_ms)).toISOString() : null;
    const type = String(event.type || "");
    if (["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "NON_RENEWING_PURCHASE", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT"].includes(type) && tier) {
      await env.DB.prepare("UPDATE users SET tier = ?, tier_expires_at = ?, tier_source = 'revenuecat' WHERE id = ?").bind(tier, expires, userId).run();
    } else if (type === "EXPIRATION") {
      await env.DB.prepare("UPDATE users SET tier = 'free', tier_expires_at = NULL WHERE id = ? AND tier_source = 'revenuecat'").bind(userId).run();
    }
    return json({ ok: true }, 200, origin);
  }

  const user = await currentUser(request, env);
  if (["/v1/me", "/v1/auth/bind", "/v1/auth/password", "/v1/redeem", "/v1/chat", "/v1/sync", "/v1/account/delete", "/v1/profile"].includes(url.pathname) && !user) return json({ error: "unauthorized" }, 401, origin);
  if (request.method === "GET" && url.pathname === "/v1/me") return json(await payloadFor(env, request, user.id), 200, origin);

  if (request.method === "POST" && url.pathname === "/v1/profile") {
    const name = String((await bodyOf(request)).displayName || "").trim().slice(0, 40);
    await env.DB.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(name || null, user.id).run();
    return json({ ok: true, user: await payloadFor(env, request, user.id) }, 200, origin);
  }

  if (url.pathname === "/v1/sync" && request.method === "GET") {
    const row = await env.DB.prepare("SELECT data, updated_at FROM user_data WHERE user_id = ?").bind(user.id).first();
    let data = null;
    try { data = row ? JSON.parse(row.data) : null; } catch { data = null; }
    return json({ data, updatedAt: row ? Number(row.updated_at) : 0 }, 200, origin);
  }

  if (url.pathname === "/v1/sync" && (request.method === "PUT" || request.method === "POST")) {
    const body = await bodyOf(request);
    if (!body || typeof body.data !== "object" || body.data === null) return json({ error: "data_required" }, 400, origin);
    const row = await env.DB.prepare("SELECT updated_at FROM user_data WHERE user_id = ?").bind(user.id).first();
    const serverAt = row ? Number(row.updated_at) : 0;
    // client must have merged the latest server copy first
    if (serverAt && Number(body.baseUpdatedAt || 0) < serverAt) return json({ error: "stale", updatedAt: serverAt }, 409, origin);
    const text = JSON.stringify(body.data);
    if (text.length > MAX_SYNC_BYTES) return json({ error: "too_large", bytes: text.length }, 413, origin);
    const now = Math.max(Date.now(), serverAt + 1);
    await env.DB.prepare("INSERT INTO user_data (user_id, data, updated_at, bytes) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, bytes = excluded.bytes").bind(user.id, text, now, text.length).run();
    return json({ ok: true, updatedAt: now }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/account/delete") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_data WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM usage_daily WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM redeem_uses WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
    ]);
    return json({ ok: true }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/bind") {
    const { email, phone } = parseIdentity(await bodyOf(request));
    if (!email && !phone) return json({ error: "nothing_to_bind" }, 400, origin);
    const clash = email
      ? await env.DB.prepare("SELECT id FROM users WHERE email = ? AND id != ?").bind(email, user.id).first()
      : await env.DB.prepare("SELECT id FROM users WHERE phone = ? AND id != ?").bind(phone, user.id).first();
    if (clash) return json({ error: email ? "email_taken" : "phone_taken" }, 400, origin);
    await env.DB.prepare("UPDATE users SET email = ?, phone = ? WHERE id = ?").bind(email || user.email, phone || user.phone, user.id).run();
    return json({ ok: true, user: await payloadFor(env, request, user.id) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/auth/password") {
    const body = await bodyOf(request);
    const fullUser = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
    if (!fullUser.password_hash && fullUser.google_sub) {
      // Google-only account setting a first password
      if (String(body.newPassword || "").length < 8) return json({ error: "invalid_password" }, 400, origin);
      await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(String(body.newPassword)), user.id).run();
      return json({ ok: true }, 200, origin);
    }
    if (!(await verifyPassword(String(body.currentPassword || ""), fullUser.password_hash))) return json({ error: "invalid_current_password" }, 401, origin);
    if (String(body.newPassword || "").length < 8) return json({ error: "invalid_password" }, 400, origin);
    await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(String(body.newPassword)), user.id).run();
    return json({ ok: true }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/redeem") {
    const code = String((await bodyOf(request)).code || "").trim();
    const row = await env.DB.prepare("SELECT * FROM redeem_codes WHERE code = ?").bind(code).first();
    if (!row) return json({ error: "code_invalid" }, 404, origin);
    if (row.expires_at && Date.parse(row.expires_at) < Date.now()) return json({ error: "code_expired" }, 400, origin);
    if (row.used_count >= row.max_uses) return json({ error: "code_exhausted" }, 400, origin);
    const used = await env.DB.prepare("SELECT 1 FROM redeem_uses WHERE code = ? AND user_id = ?").bind(row.code, user.id).first();
    if (used) return json({ error: "code_already_used" }, 400, origin);
    const expiryBase = Math.max(Date.now(), user.plan_expires_at ? Date.parse(user.plan_expires_at) : 0);
    const planExpiresAt = new Date(expiryBase + row.days * 86400000).toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET credits = credits + ?, plan_expires_at = ? WHERE id = ?").bind(row.credits, planExpiresAt, user.id),
      env.DB.prepare("UPDATE redeem_codes SET used_count = used_count + 1 WHERE code = ?").bind(row.code),
      env.DB.prepare("INSERT INTO redeem_uses (code, user_id) VALUES (?, ?)").bind(row.code, user.id),
    ]);
    return json({ ok: true, user: await payloadFor(env, request, user.id) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/chat") {
    const day = localDay(request);
    const used = await usedToday(env, user.id, day);
    const tier = effectiveTier(user);
    const cap = tier === "free" ? freeDailyLimit(env) : paidDailyCap(env);
    const body = await bodyOf(request);
    // the first automatic daily review each day is free and doesn't count towards the limit
    const autoKey = `${day}:auto`;
    const freeAuto = body.kind === "auto_review" && cap > 0 && (await usedToday(env, user.id, autoKey)) < 1;
    if (!freeAuto && used >= cap) {
      return json({ error: tier === "free" ? "daily_limit" : "fair_use", user: userPayload(user, env, used) }, 402, origin);
    }
    const messages = Array.isArray(body.messages) ? body.messages.slice(-48).filter((m) => ["system", "user", "assistant"].includes(m?.role) && typeof m.content === "string").map((m) => ({ role: m.role, content: m.content.slice(0, 12000) })) : [];
    if (!messages.length) return json({ error: "messages_required" }, 400, origin);
    const model = String(env.OPENAI_DEFAULT_MODEL || "gpt-4o-mini");
    const countUsage = () => env.DB.prepare("INSERT INTO usage_daily (user_id, day, chats) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET chats = chats + 1").bind(user.id, freeAuto ? autoKey : day).run();
    const usedAfter = freeAuto ? used : used + 1;

    if (body.stream) {
      const upstream = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: JSON.stringify({ model, temperature: 0.7, messages, stream: true }) });
      if (!upstream.ok || !upstream.body) {
        const data = await upstream.json().catch(() => null);
        return json({ error: "openai_error", message: data?.error?.message || "openai_error" }, 502, origin);
      }
      await countUsage();
      const after = userPayload(user, env, usedAfter);
      // forward OpenAI's SSE, then append one event with the updated quota
      const { readable, writable } = new TransformStream();
      (async () => {
        const writer = writable.getWriter();
        const reader = upstream.body.getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            await writer.write(value);
          }
          await writer.write(encoder.encode(`event: puff\ndata: ${JSON.stringify({ user: after })}\n\n`));
        } catch (err) {
          console.error(err);
        } finally {
          await writer.close().catch(() => {});
        }
      })();
      return new Response(readable, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
          "access-control-allow-origin": origin,
          "access-control-allow-headers": "authorization, content-type, x-admin-secret, x-tz-offset",
        },
      });
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: JSON.stringify({ model, temperature: 0.7, messages }) });
    const data = await response.json().catch(() => null);
    if (!response.ok) return json({ error: "openai_error", message: data?.error?.message || "openai_error" }, 502, origin);
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) return json({ error: "empty_model_response" }, 502, origin);
    await countUsage();
    return json({ content, usage: data.usage || null, user: userPayload(user, env, usedAfter) }, 200, origin);
  }

  if (request.method === "POST" && url.pathname === "/v1/admin/codes") {
    if (!env.ADMIN_SECRET || request.headers.get("x-admin-secret") !== env.ADMIN_SECRET) return json({ error: "forbidden" }, 403, origin);
    const body = await bodyOf(request);
    const count = Math.min(100, Math.max(1, Number(body.count) || 1));
    const codes = [];
    for (let i = 0; i < count; i += 1) {
      const bytes = crypto.getRandomValues(new Uint8Array(6));
      const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
      const code = `PINGU-${hex.slice(0, 8)}-${hex.slice(8)}`;
      await env.DB.prepare("INSERT INTO redeem_codes (code, credits, days, max_uses, note) VALUES (?, ?, ?, ?, ?)").bind(code, Math.max(1, Number(body.credits) || 300), Math.max(1, Number(body.days) || 30), Math.max(1, Number(body.maxUses) || 1), String(body.note || "api").slice(0, 120)).run();
      codes.push(code);
    }
    return json({ ok: true, codes }, 200, origin);
  }

  return json({ error: "not_found" }, 404, origin);
}

export default {
  async fetch(request, env) {
    try {
      if (!env.JWT_SECRET) return json({ error: "server_not_configured" }, 503, allowedOrigin(request, env));
      return await handle(request, env);
    } catch (error) {
      console.error(error);
      return json({ error: "internal_error" }, 500, allowedOrigin(request, env));
    }
  },
};
