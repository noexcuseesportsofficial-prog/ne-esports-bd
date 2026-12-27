'use strict';
/* NE ESPORTS BD — single-server app for Render free + Neon Postgres.
   Local dev without DATABASE_URL falls back to SQLite (node:sqlite). */
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MODES = ['Solo BR','Duo BR','Pro League','Survival','CS 4 vs 4','Clash Squad','Lone Wolf','CS Headshot','Lose 2 Win','Free Match','BR Squad','CS Solo','CS Duo','CS Squad','Last Win'];
const MODE_ALIASES = { 'BR Solo':'Solo BR', 'BR Duo':'Duo BR', 'Lone Wolf Solo':'Lone Wolf' };

const BR_MAPS=['Bermuda','Purgatory','Kalahari','Alpine','NeXTerra','Solara'];
const CS_MAPS=['Bermuda','Purgatory','Kalahari','Alpine','NeXTerra'];
const LONE_WOLF_MAPS=['Lone Wolf Arena','Iron Cage','Lone Wolf - Bermuda','Lone Wolf - Kalahari','Lone Wolf - Purgatory','Desert Arena'];
function mapsForMode(mode){
  if(mode==='Lone Wolf') return LONE_WOLF_MAPS;
  if(['CS 4 vs 4','Clash Squad','CS Headshot','CS Solo','CS Duo','CS Squad','Lose 2 Win','Last Win'].includes(mode)) return CS_MAPS;
  return BR_MAPS;
}
function normalizeMap(mode,map){
  const maps=mapsForMode(mode); const m=String(map||'').trim();
  return maps.includes(m) ? m : maps[0];
}

const canonicalMode = m => MODE_ALIASES[m] || m;
/* Allowed join team sizes per mode — every mode has join system */
const MODE_TEAM_SIZES = {
  'Solo BR':[1,2,4],'Duo BR':[1,2,4],'BR Squad':[1,2,4],'Survival':[1,2,4],'Free Match':[1,2,4],
  'Pro League':[4],'CS 4 vs 4':[4],'Clash Squad':[4],'CS Squad':[4],
  'CS Duo':[2],
  'Lone Wolf':[1],'CS Headshot':[1],'CS Solo':[1],'Lose 2 Win':[1],'Last Win':[1]
};
const teamSizesForMode = m => MODE_TEAM_SIZES[canonicalMode(m)] || [1,2,4];
const PAYMENT_SLOTS = ['bKash','Nagad','Rocket'];
function paymentSlotsIn(name) {
  const n = String(name || '').toLowerCase(); const out = [];
  if (/bkash|বিকাশ/.test(n)) out.push('bKash');
  if (/nagad|নগদ/.test(n)) out.push('Nagad');
  if (/rocket|রকেট/.test(n)) out.push('Rocket');
  return out;
}
const canonicalPaymentSlot = name => paymentSlotsIn(name)[0] || null;
async function ensurePaymentSlots() {
  const rows = await q('SELECT * FROM payment_methods ORDER BY id');
  const best = {};
  for (const r of rows) {
    for (const slot of paymentSlotsIn(r.name)) {
      const cur = best[slot];
      const score = x => (x.active ? 2 : 0) + (String(x.number || '').trim() ? 1 : 0);
      if (!cur || score(r) > score(cur)) best[slot] = r;
    }
  }
  const keepIds = new Set(Object.values(best).map(r => r.id));
  for (const r of rows) if (!keepIds.has(r.id)) await q('DELETE FROM payment_methods WHERE id=?', [r.id]);
  const usedIds = new Set();
  for (const slot of PAYMENT_SLOTS) {
    const r = best[slot];
    if (r && !usedIds.has(r.id)) { usedIds.add(r.id); await q('UPDATE payment_methods SET name=? WHERE id=?', [slot, r.id]); }
    else if (r) await q('INSERT INTO payment_methods(name,number,instructions,active) VALUES(?,?,?,?)', [slot, r.number || '', r.instructions || '', r.active ? 1 : 0]);
    else await q('INSERT INTO payment_methods(name,number,instructions,active) VALUES(?,?,?,0)', [slot, '', '']);
  }
}
async function activePaymentMethods() {
  const rows = await q('SELECT * FROM payment_methods WHERE active=1');
  return rows.filter(m => PAYMENT_SLOTS.includes(m.name) && String(m.number || '').trim())
    .sort((a, b) => PAYMENT_SLOTS.indexOf(a.name) - PAYMENT_SLOTS.indexOf(b.name));
}
async function requireActiveMethod(method) {
  const slot = canonicalPaymentSlot(method);
  if (!slot) throw new Error('সঠিক পেমেন্ট মেথড বেছে নিন / Choose a valid payment method');
  const row = await one('SELECT * FROM payment_methods WHERE name=?', [slot]);
  if (!row || !row.active || !String(row.number || '').trim())
    throw new Error(slot + ' এখন চালু নেই / ' + slot + ' is not available right now');
  return slot;
}
const CUSTOMIZE_DEFAULTS = { supportEnabled: true, leaderboardEnabled: true, referEnabled: true, giftEnabled: true,
  announcementsEnabled: true, maintenance: false, maintenanceMessage: '',
  headlineBn: '#১ গেমিং প্ল্যাটফর্ম', headlineEn: '#1 Gaming Platform',
  taglineBn: 'খেলুন • জিতুন • উপভোগ করুন', taglineEn: 'Play • Win • Enjoy',
  downloadTextBn: 'অ্যাপ ডাউনলোড করুন', downloadTextEn: 'Download the App', rulesText: '',
  statDownloads: true, statPlayers: true, statSupport: true, statModes: true, disabledModes: [] };
async function getCustomize() {
  const row = await one("SELECT value FROM settings WHERE key='customize'");
  let saved = {}; try { saved = JSON.parse((row && row.value) || '{}'); } catch {}
  const cz = { ...CUSTOMIZE_DEFAULTS, ...saved };
  cz.disabledModes = Array.isArray(cz.disabledModes) ? cz.disabledModes.filter(m => MODES.includes(m)) : [];
  return cz;
}
async function guardMaintenance(req) {
  const cz = await getCustomize();
  if (cz.maintenance && !(req.user && (req.user.role === 'admin' || req.user.role === 'owner')))
    throw new Error(cz.maintenanceMessage || 'মেইনটেন্যান্স চলছে, কিছুক্ষণ পর আবার চেষ্টা করুন / Maintenance in progress, please try again later');
  return cz;
}
async function getSupport() {
  const rows = await q("SELECT key,value FROM settings WHERE key IN ('support_label','support_url')");
  const m = {}; for (const r of rows) m[r.key] = r.value;
  return { label: m.support_label || '', url: m.support_url || '' };
}

/* Match start time: always store ISO instant. Admin input is Asia/Dhaka wall time
   (datetime-local "2026-12-20T20:00", legacy text "2026-12-20 8:00 PM", "20/12/2026 8:00 PM"). */
function normalizeStart(v) {
  if (!v) return null;
  let str = String(v).trim().replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  if (!str) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(str)) { const d = new Date(str); return isNaN(d) ? null : d.toISOString(); }
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/)
       || str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/);
  let y, mo, da, h, mi, sec, ap;
  if (m && m[1].length === 4) [, y, mo, da, h, mi, sec, ap] = m;
  else if (m) [, da, mo, y, h, mi, sec, ap] = m;
  else {
    const t = str.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
    if (!t) { const d = new Date(str); return isNaN(d) ? null : d.toISOString(); }
    const nowDhaka = new Date(Date.now() + 6 * 3600e3);
    y = nowDhaka.getUTCFullYear(); mo = nowDhaka.getUTCMonth() + 1; da = nowDhaka.getUTCDate();
    h = t[1]; mi = t[2]; sec = 0; ap = t[3];
    let iso = dhakaIso(y, mo, da, h, mi, sec, ap);
    if (iso && new Date(iso) <= new Date()) iso = new Date(new Date(iso).getTime() + 86400e3).toISOString();
    return iso;
  }
  return dhakaIso(y, mo, da, h, mi, sec, ap);
}
function dhakaIso(y, mo, da, h, mi, sec, ap) {
  h = +h; mi = +mi; sec = +(sec || 0);
  if (ap) { const pm = /pm/i.test(ap); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return null;
  const d = new Date(Date.UTC(+y, +mo - 1, +da, h - 6, mi, sec));
  return isNaN(d) ? null : d.toISOString();
}

const LEVELS = [[0,'Bronze'],[200,'Silver'],[500,'Gold'],[1000,'Platinum'],[2000,'Diamond'],[3500,'Heroic'],[5500,'Master'],[8000,'Grandmaster']];

/* ---------------- DB layer (Postgres in prod, SQLite locally) ---------------- */
let pgPool = null, sqlite = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pgPool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
} else {
  const { DatabaseSync } = require('node:sqlite');
  sqlite = new DatabaseSync(process.env.SQLITE_PATH || path.join(__dirname, 'local.db'));
}
const ID = pgPool ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
async function q(sql, params = []) {
  if (pgPool) {
    let i = 0; const text = sql.replace(/\?/g, () => '$' + (++i));
    const r = await pgPool.query(text, params); return r.rows;
  }
  const stmt = sqlite.prepare(sql);
  if (/^\s*(SELECT|WITH)/i.test(sql) || /RETURNING/i.test(sql)) return stmt.all(...params);
  stmt.run(...params); return [];
}
async function one(sql, params) { const r = await q(sql, params); return r[0] || null; }
async function initDb() {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS users (id ${ID}, player_id TEXT UNIQUE, name TEXT, username TEXT UNIQUE, username_lc TEXT UNIQUE,
      email TEXT, email_key TEXT UNIQUE, phone TEXT, ff_uid TEXT DEFAULT '', pass_hash TEXT, role TEXT DEFAULT 'player',
      status TEXT DEFAULT 'active', verified INTEGER DEFAULT 0, balance REAL DEFAULT 0, verified_winnings REAL DEFAULT 0,
      xp INTEGER DEFAULT 0, matches INTEGER DEFAULT 0, kills INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS otp (id ${ID}, user_id INTEGER, purpose TEXT, code_hash TEXT, expires_at TEXT,
      attempts INTEGER DEFAULT 0, last_sent_at TEXT, used INTEGER DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS tournaments (id ${ID}, name TEXT, mode TEXT, entry_fee REAL DEFAULT 0,
      prize1 REAL DEFAULT 0, prize2 REAL DEFAULT 0, prize3 REAL DEFAULT 0, per_kill REAL DEFAULT 0, special REAL DEFAULT 0,
      slots INTEGER DEFAULT 48, starts_at TEXT, deadline TEXT, rules TEXT DEFAULT '', status TEXT DEFAULT 'open',
      room_id TEXT DEFAULT '', room_pass TEXT DEFAULT '', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS entries (id ${ID}, tournament_id INTEGER, user_id INTEGER, position INTEGER,
      kills INTEGER DEFAULT 0, headshots INTEGER DEFAULT 0, paid REAL DEFAULT 0, xp_given INTEGER DEFAULT 0,
      UNIQUE(tournament_id, user_id))`,
    `CREATE TABLE IF NOT EXISTS transactions (id ${ID}, user_id INTEGER, type TEXT, amount REAL, status TEXT,
      ref TEXT DEFAULT '', note TEXT DEFAULT '', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS deposits (id ${ID}, user_id INTEGER, method TEXT, amount REAL, sender TEXT,
      trxid TEXT, screenshot TEXT DEFAULT '', status TEXT DEFAULT 'pending', note TEXT DEFAULT '', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS withdrawals (id ${ID}, user_id INTEGER, method TEXT, amount REAL, number TEXT,
      status TEXT DEFAULT 'pending', note TEXT DEFAULT '', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS payment_methods (id ${ID}, name TEXT, number TEXT, instructions TEXT DEFAULT '', active INTEGER DEFAULT 1)`,
    `CREATE TABLE IF NOT EXISTS announcements (id ${ID}, title TEXT, body TEXT, active INTEGER DEFAULT 1, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS tickets (id ${ID}, user_id INTEGER, kind TEXT, message TEXT, reply TEXT DEFAULT '',
      status TEXT DEFAULT 'open', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS audit (id ${ID}, actor_id INTEGER, action TEXT, detail TEXT DEFAULT '', created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
    `CREATE TABLE IF NOT EXISTS notifications (id ${ID}, user_id INTEGER, type TEXT, title TEXT, body TEXT DEFAULT '', tournament_id INTEGER, is_read INTEGER DEFAULT 0, created_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS push_tokens (id ${ID}, user_id INTEGER, token TEXT, platform TEXT DEFAULT 'android', created_at TEXT, updated_at TEXT)`
  ];
  for (const s of stmts) await q(s);
  // Additive migrations (safe on existing Neon DB)
  for (const m of [
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS winning_balance REAL DEFAULT 0',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by INTEGER',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT DEFAULT \'\'',
    'ALTER TABLE users ADD COLUMN IF NOT EXISTS ff_name TEXT DEFAULT \'\'',
    'ALTER TABLE entries ADD COLUMN IF NOT EXISTS created_at TEXT',
    "ALTER TABLE tournaments ADD COLUMN IF NOT EXISTS map TEXT DEFAULT 'Bermuda'",
    'ALTER TABLE entries ADD COLUMN IF NOT EXISTS team_size INTEGER DEFAULT 1',
    "ALTER TABLE entries ADD COLUMN IF NOT EXISTS game_names TEXT DEFAULT ''",
    'ALTER TABLE entries ADD COLUMN IF NOT EXISTS entry_total REAL DEFAULT 0'
  ]) { try { await q(m); } catch { try { await q(m.replace(' IF NOT EXISTS','')); } catch {} } }
  try { await q('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code)'); } catch {}
  // Owner account (NE-100001) is permanently Grandmaster max; everyone else earns XP by playing
  try { await q("UPDATE users SET xp=CASE WHEN xp<8000 THEN 8000 ELSE xp END WHERE player_id='NE-100001'"); } catch {}
  // Backfill referral codes for existing users
  const noCode = await q('SELECT id FROM users WHERE referral_code IS NULL OR referral_code=' + "''");
  for (const u of noCode) await q('UPDATE users SET referral_code=? WHERE id=?', ['NE' + (100000 + u.id), u.id]);
  // One-time winning-balance backfill from verified winnings (capped at balance)
  const flag = await one("SELECT value FROM settings WHERE key='winning_backfill_v1'");
  if (!flag) {
    const us = await q('SELECT id,balance,verified_winnings FROM users');
    for (const u of us) await q('UPDATE users SET winning_balance=? WHERE id=?', [Math.max(0, Math.min(u.balance || 0, u.verified_winnings || 0)), u.id]);
    await q("INSERT INTO settings(key,value) VALUES('winning_backfill_v1','1')");
  }
  await ensurePaymentSlots();
  try { await q("INSERT INTO settings(key,value) VALUES('apk_downloads','0') ON CONFLICT(key) DO NOTHING"); } catch {}
}
const now = () => new Date().toISOString();
async function audit(actor, action, detail = '') { try { await q('INSERT INTO audit(actor_id,action,detail,created_at) VALUES(?,?,?,?)', [actor || null, action, String(detail).slice(0, 500), now()]); } catch {} }
async function ledger(userId, type, amount, status, ref = '', note = '') {
  await q('INSERT INTO transactions(user_id,type,amount,status,ref,note,created_at) VALUES(?,?,?,?,?,?,?)', [userId, type, amount, status, ref, note, now()]);
}
/* In-app notifications (bell + unread count; app polls & shows banner) */
/* FCM push (app closed). Configure ONE of:
   FCM_SERVICE_ACCOUNT_JSON = full service-account JSON (recommended, HTTP v1)
   FCM_SERVER_KEY = legacy server key (if still available)
   If neither set, push is skipped silently; in-app notifications still work. */
let fcmAccessToken = null, fcmTokenExpiry = 0;
async function fcmV1Token(sa) {
  if (fcmAccessToken && Date.now() < fcmTokenExpiry - 60000) return fcmAccessToken;
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 });
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + sig }) });
  const j = await r.json();
  if (!j.access_token) throw new Error('FCM auth failed');
  fcmAccessToken = j.access_token; fcmTokenExpiry = Date.now() + (j.expires_in || 3600) * 1000;
  return fcmAccessToken;
}
async function sendPush(userId, title, body, tournamentId) {
  try {
    const saRaw = process.env.FCM_SERVICE_ACCOUNT_JSON, legacyKey = process.env.FCM_SERVER_KEY;
    if (!saRaw && !legacyKey) return { skipped: true };
    const tokens = await q('SELECT token FROM push_tokens WHERE user_id=?', [userId]);
    if (!tokens.length) return { skipped: true };
    const data = { title: String(title), body: String(body || ''), tournamentId: tournamentId ? String(tournamentId) : '', url: 'https://ne-esports-bd.onrender.com/' };
    for (const { token } of tokens) {
      let r;
      if (saRaw) {
        const sa = JSON.parse(saRaw);
        const at = await fcmV1Token(sa);
        r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST',
          headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: { token, notification: { title: data.title, body: data.body }, data,
            android: { priority: 'HIGH', notification: { channel_id: 'ne_esports', sound: 'default' } } } }) });
      } else {
        r = await fetch('https://fcm.googleapis.com/fcm/send', { method: 'POST',
          headers: { Authorization: 'key=' + legacyKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: token, priority: 'high', notification: { title: data.title, body: data.body, sound: 'default', android_channel_id: 'ne_esports' }, data }) });
      }
      if (r.status === 404 || r.status === 400) { try { await q('DELETE FROM push_tokens WHERE token=?', [token]); } catch {} }
    }
    return { sent: tokens.length };
  } catch (e) { console.error('push', e.message); return { error: e.message }; }
}
/* Live notification stream (SSE): instant delivery while app is open */
const sseClients = new Map(); /* userId -> Set<res> */
function sseEmit(userId, payload) {
  const set = sseClients.get(userId); if (!set || !set.size) return;
  const data = 'event: notification\ndata: ' + JSON.stringify(payload) + '\n\n';
  for (const res of [...set]) { try { res.write(data); } catch { set.delete(res); } }
}
async function notify(userId, type, title, body = '', tournamentId = null) {
  let row = null;
  try {
    const rows = await q('INSERT INTO notifications(user_id,type,title,body,tournament_id,created_at) VALUES(?,?,?,?,?,?) RETURNING *',
      [userId, type, String(title).slice(0, 200), String(body).slice(0, 500), tournamentId, now()]);
    row = rows[0] || null;
  } catch (e) { console.error('notify', e.message); }
  if (row) {
    try {
      const unread = await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND is_read=0', [userId]);
      sseEmit(userId, { notification: row, unread: Number(unread.c) });
    } catch {}
  }
  sendPush(userId, title, body, tournamentId); // fire-and-forget, never blocks
}
async function notifyJoined(t, type, title, body) {
  const rows = await q('SELECT user_id FROM entries WHERE tournament_id=?', [t.id]);
  for (const r of rows) await notify(r.user_id, type, title, body, t.id);
  return rows.length;
}

/* ---------------- helpers ---------------- */
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
function hashPass(p) { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex'); }
function checkPass(p, stored) { try { const [salt, h] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(p, salt, 64)); } catch { return false; } }
function emailKey(email) {
  let [local, domain] = String(email).trim().toLowerCase().split('@');
  if (!local || !domain) return '';
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.split('+')[0].replace(/\./g, '');
  return local + '@' + domain;
}
const levelOf = xp => { let l = 'Rookie'; for (const [need, name] of LEVELS) if (xp >= need) l = name; return l; };
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, playerId: u.player_id, name: u.name, username: u.username, email: u.email, phone: u.phone,
    ffUid: u.ff_uid, ffName: u.ff_name || '', role: u.role, verified: !!u.verified, balance: u.balance, verifiedWinnings: u.verified_winnings,
    xp: u.xp, level: levelOf(u.xp), matches: u.matches, kills: u.kills, wins: u.wins, createdAt: u.created_at,
    winningBalance: u.winning_balance || 0, referralCode: u.referral_code || '', avatar: u.avatar || '' };
}
async function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Login required / লগইন করুন' });
  const s = await one('SELECT * FROM sessions WHERE token_hash=?', [sha(token)]);
  if (!s) return res.status(401).json({ error: 'Session expired / আবার লগইন করুন' });
  req.user = await one('SELECT * FROM users WHERE id=?', [s.user_id]);
  if (!req.user || req.user.status !== 'active') return res.status(403).json({ error: 'Account suspended / অ্যাকাউন্ট বন্ধ আছে' });
  next();
}
const adminOnly = (req, res, next) => (req.user.role === 'admin' || req.user.role === 'owner') ? next() : res.status(403).json({ error: 'Admin only' });
const ownerOnly = (req, res, next) => req.user.role === 'owner' ? next() : res.status(403).json({ error: 'Owner only' });
async function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions(token_hash,user_id,created_at) VALUES(?,?,?)', [sha(token), userId, now()]);
  return token;
}

/* ---------------- email ---------------- */
async function sendEmail(to, subject, text) {
  const provider = (process.env.EMAIL_PROVIDER || '').toLowerCase();
  const from = process.env.EMAIL_FROM || process.env.GMAIL_USER || '';
  const fromName = process.env.EMAIL_FROM_NAME || 'NE ESPORTS BD';
  if (provider === 'brevo' && process.env.BREVO_API_KEY) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ sender: { email: from, name: fromName }, to: [{ email: to }], subject, textContent: text }) });
    if (!r.ok) throw new Error('Brevo: ' + (await r.text()).slice(0, 200));
    return;
  }
  if (provider === 'resend' && process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${fromName} <${from}>`, to: [to], subject, text }) });
    if (!r.ok) throw new Error('Resend: ' + (await r.text()).slice(0, 200));
    return;
  }
  if (provider === 'gmail' && process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    const nodemailer = require('nodemailer');
    const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true,
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
    await t.sendMail({ from: `${fromName} <${process.env.GMAIL_USER}>`, to, subject, text });
    return;
  }
  if (!IS_PROD && provider === 'console') { console.log('[DEV EMAIL]', to, subject, text); return; }
  throw new Error('Email is not configured yet / ইমেইল সেটআপ করা হয়নি');
}
async function sendOtp(user, purpose) {
  const last = await one('SELECT * FROM otp WHERE user_id=? AND purpose=? AND used=0 ORDER BY id DESC', [user.id, purpose]);
  if (last && Date.now() - new Date(last.last_sent_at).getTime() < 60000) throw new Error('Wait 60 seconds / ৬০ সেকেন্ড অপেক্ষা করুন');
  const code = String(crypto.randomInt(100000, 1000000));
  await q('UPDATE otp SET used=1 WHERE user_id=? AND purpose=? AND used=0', [user.id, purpose]);
  const rows = await q('INSERT INTO otp(user_id,purpose,code_hash,expires_at,attempts,last_sent_at,used,created_at) VALUES(?,?,?,?,0,?,0,?) RETURNING id',
    [user.id, purpose, sha(code), new Date(Date.now() + 10 * 60000).toISOString(), now(), now()]);
  await sendEmail(user.email, 'NE ESPORTS BD — আপনার OTP কোড / Your OTP code',
    `আসসালামু আলাইকুম ${user.name},\n\nআপনার NE ESPORTS BD OTP কোড: ${code}\nকোডটি ১০ মিনিটের মধ্যে ব্যবহার করুন। কাউকে কোডটি দেবেন না।\n\nYour NE ESPORTS BD OTP code: ${code} (valid 10 minutes). Never share it.\n\n— NE ESPORTS BD\nYOUR SKILL. YOUR GLORY. YOUR LEGACY.`);
  return rows[0].id;
}
async function verifyOtp(userId, purpose, code) {
  const row = await one('SELECT * FROM otp WHERE user_id=? AND purpose=? AND used=0 ORDER BY id DESC', [userId, purpose]);
  if (!row) return 'No code requested / আগে কোড পাঠান';
  if (new Date(row.expires_at).getTime() < Date.now()) return 'Code expired / কোডের মেয়াদ শেষ';
  if (row.attempts >= 5) return 'Too many wrong attempts / অনেকবার ভুল হয়েছে, নতুন কোড নিন';
  if (sha(String(code).trim()) !== row.code_hash) {
    await q('UPDATE otp SET attempts=attempts+1 WHERE id=?', [row.id]);
    return 'Wrong code / ভুল কোড';
  }
  await q('UPDATE otp SET used=1 WHERE id=?', [row.id]);
  return null;
}

/* ---------------- app ---------------- */
const app = express();
app.use(express.json({ limit: '2mb' }));
app.disable('x-powered-by');
/* Speed: gzip text/JSON responses (skip SSE stream + APK downloads) */
app.use((req, res, next) => {
  if (req.path === '/api/notifications/stream' || !/gzip/.test(req.headers['accept-encoding'] || '')) return next();
  const chunks = []; const write = res.write.bind(res), end = res.end.bind(res);
  res.write = (c, ...a) => { if (c) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); const cb = a.find(x => typeof x === 'function'); if (cb) cb(); return true; };
  res.end = (c, ...a) => {
    if (c && typeof c !== 'function') chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
    const cb = [c, ...a].find(x => typeof x === 'function');
    let buf = Buffer.concat(chunks);
    const type = String(res.getHeader('content-type') || '');
    if (buf.length > 1024 && /json|text|javascript|css|html|svg|manifest/.test(type) && !res.getHeader('content-encoding')) {
      buf = zlib.gzipSync(buf, { level: 6 });
      res.setHeader('content-encoding', 'gzip');
      res.setHeader('vary', 'Accept-Encoding');
      res.removeHeader('content-length');
    }
    res.write = write; res.end = end;
    return end(buf, cb);
  };
  next();
});
/* Latest APK only — count real downloads in settings.apk_downloads */
app.use(async (req, res, next) => {
  let p = req.path; try { p = decodeURIComponent(req.path); } catch {}
  if (p !== '/NE ESPORTS BD App.apk' && p !== '/ne-esports-bd.apk') return next();
  const range = req.headers.range || '';
  if (req.method === 'GET' && (!range || /^bytes=0-/.test(range))) {
    try {
      await q("INSERT INTO settings(key,value) VALUES('apk_downloads','0') ON CONFLICT(key) DO NOTHING");
      await q("UPDATE settings SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT) WHERE key='apk_downloads'");
    } catch (e) { console.error('download counter', e.message); }
  }
  res.download(path.join(__dirname, 'NE ESPORTS BD App.apk'), 'NE ESPORTS BD App.apk');
});
/* Admin APK — direct download only, NOT linked on public website/player UI */
app.use((req, res, next) => {
  let p = req.path; try { p = decodeURIComponent(req.path); } catch {}
  if (p !== '/NE ESPORTS BD Admin.apk' && p !== '/ne-admin.apk') return next();
  res.download(path.join(__dirname, 'NE ESPORTS BD Admin.apk'), 'NE ESPORTS BD Admin.apk');
});
/* Notification voice — embedded so the exact chosen monster voice
   ("Come play NE Esports BD") ships with server.js itself. */
const NOTIFY_VOICE_B64 =
  'SUQzBAAAAAAIKVRYWFgAAAAWAAADY29tbWVudABBSSBHZW5lcmF0ZWQAUFJJVgAAB1wAAFhNUAA8P3hwYWNrZXQgYmVnaW49Jycg' +
  'aWQ9J1c1TTBNcENlaGlIenJlU3pOVGN6a2M5ZCc/Pgo8eDp4bXBtZXRhIHhtbG5zOng9J2Fkb2JlOm5zOm1ldGEvJz4KPHJkZjpS' +
  'REYgeG1sbnM6cmRmPSdodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjJz4KPHJkZjpEZXNjcmlwdGlv' +
  'biByZGY6YWJvdXQ9JycgeG1sbnM6SXB0YzR4bXBFeHQ9J2h0dHA6Ly9pcHRjLm9yZy9zdGQvSXB0YzR4bXBFeHQvMjAwOC0wMi0y' +
  'OS8nIHhtbG5zOmRjPSdodHRwOi8vcHVybC5vcmcvZGMvZWxlbWVudHMvMS4xLycgeG1sbnM6eG1wPSdodHRwOi8vbnMuYWRvYmUu' +
  'Y29tL3hhcC8xLjAvJyB4bWxuczp4bXBNTT0naHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wL21tLyc+CjxJcHRjNHhtcEV4dDpE' +
  'aWdpdGFsU291cmNlVHlwZT5odHRwOi8vY3YuaXB0Yy5vcmcvbmV3c2NvZGVzL2RpZ2l0YWxzb3VyY2V0eXBlL3RyYWluZWRBbGdv' +
  'cml0aG1pY01lZGlhPC9JcHRjNHhtcEV4dDpEaWdpdGFsU291cmNlVHlwZT4KPGRjOnB1Ymxpc2hlcj48cmRmOkJhZz48cmRmOmxp' +
  'Pk1ldGE8L3JkZjpsaT48L3JkZjpCYWc+PC9kYzpwdWJsaXNoZXI+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVVzZWQ+TXVzZTwvSXB0' +
  'YzR4bXBFeHQ6QUlTeXN0ZW1Vc2VkPgo8SXB0YzR4bXBFeHQ6QUlTeXN0ZW1WZXJzaW9uVXNlZD4xPC9JcHRjNHhtcEV4dDpBSVN5' +
  'c3RlbVZlcnNpb25Vc2VkPgo8eG1wOkNyZWF0ZURhdGU+MjAyNi0xMi0xNlQyMDoxMDoxNFo8L3htcDpDcmVhdGVEYXRlPgo8ZGM6' +
  'aWRlbnRpZmllcj51cm46dXVpZDpiN2ZhNjZiNC01MDU1LTRiZmMtYjkzMC02NjIzNzUxZGYzNDY8L2RjOmlkZW50aWZpZXI+Cjx4' +
  'bXBNTTpJbnN0YW5jZUlEPnhtcC5paWQ6YjdmYTY2YjQtNTA1NS00YmZjLWI5MzAtNjYyMzc1MWRmMzQ2PC94bXBNTTpJbnN0YW5j' +
  'ZUlEPgo8L3JkZjpEZXNjcmlwdGlvbj48L3JkZjpSREY+PC94OnhtcG1ldGE+Cjw/eHBhY2tldCBlbmQ9J3cnPz5UU1NFAAAADwAA' +
  'A0xhdmY2Mi4xMi4xMDIAAAAAAAAAAAAAAP/7VMAAAAAAAAAAAAAAAAAAAAAAAEluZm8AAAAPAAAAVwAAQgAABQgLDhEUFxcaHSAi' +
  'JSgrKy4xNDc6PUBAQkVIS05RUVRXWl1gYmVlaGtucXR3enp9gIKFiIuLjpGUl5qdoKCipairrrG0tLe6vcDCxcXIy87R1Nfa2t3g' +
  '4uXo6+7u8fT3+v3/AAAAAExhdmM2Mi4yOAAAAAAAAAAAAAAAACQFVAAAAAAAAEIAy7UiiQAAAAAAAAAAAAAAAAAAAP/7VMQAAAUA' +
  'AwVABGABLR7iApIwAYAZVARSU3YaHTShaYbWh3N/qaY/sNu0O/pf/+Y6TSv9D2oqakc39A0Uj6Fphhtk+077bd9HaeAVDIG1jkCG' +
  'kdDAFA6ZiJllLTcjKaUyfrKzKfWu5ABcQjcoSInkAZPcOLfKF6aEauHMeGn3LXI7V+Jxn/WVdc0Wqq2Wz8NiiCJRIAfoRHgRGqvA' +
  'wIwUCJvlgdyaAJ3j2O48A6cEzR8BISCWG4ee7CVF45iWBv/7VMQbgBBlLTW4xgABUBjwdwyAAuPz87j5ecPr/RiXhbVNtPr548WW' +
  'WH6ilGHjTm6N2rlac+s1YvxckLEW/NOmZvP0cz++kKrHLnl6z/zPz15czX6R0nv7IvzHawNfp/dbLbbI3a7ZbLZYqxYAA0HhRa8Q' +
  'RlWlpmD4PBoDQWaCACBGQC4XNlMw+IneNGIMD9jYKN7tlin9ya1WZfj+hcXPMdZrGwv/pB5jlw+CJZ6/WHuo8YSqtkd0YzA37IS6' +
  'Df/7VMQFAArU62388YAJT5nsfMYMucGCwIJqN4VB5TnLCjLqM5QYtAquwJRGOJBsgQj9BEqGZwzH7apopDhhA4tiZICLCZFuLT/8' +
  'vy6ZzMrl6F/X/3uMOBhcc77xdbQ7l+bToqNDGAEagAAgFy0d8JIQOjlZGPjBwRr9GdZ52kKQe0eu2yyFiOMocKWFVWQ3lcoUzlka' +
  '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' +
  'zZzIAmOAbT4sShU5oJR+kF5GKKkEjkHpCf2JVv/1aaPHMxi6QoGVPdPmcgNxwStkLQH0B2hi3N87ewYBO4/L/+dKLCsp81CvyIub' +
  'VRgEFgPMJQYKNLCzGO2JIwVSczUoFMjt1AYz7//7VMQ0AAk8l0GHmEtJKAmnMPGl0WpXUs4SHYDEDd+kU0JwAi4y9x6yvr+fkOLN' +
  'dqmmj1P06mu0opqlwqLV3/a6Ue338IT9geo6S8ocW5xemAz4OJuYFEihAUMOBZrDDfqG5O+/MTlf82QlHtsznfWoykQxlneLShof' +
  'CAnIHMBoRjANkTtJiVAKQ3KjNCBABnl0Q8fx8EKL1BO5JKKZeulNmpxjhEIycKAybJYmUTbLAM4hj7pMBkTKebcJVKVDpv/7VMQ/' +
  'gAlMrTuHmG2BJRVkoPSJeAzAQq9+W+ZyhnCiQlfMw0FbgaEPVREseLPTM7VjNLS5U3+crenbbXsHodhxLLSU9rlpTAkptte3mofg' +
  '921vZEhWNQz8xlAUN0e7I+pWq2hvqzBhRIGm4iEp2n/xEYrh1VzPXILsJNMgw5VWmsba7ezMzM2zfkBPSh0mZgons1IMR/V6vDpd' +
  'Uo2qrG/41KBnOySi5vG/bxXWWH2YN/EV/yzc2gAQU24w4AgAIv/7VMRLA8j0zRIMMEvBFBjdgYMMkS4gUEg8FDQVMhJLQKRG3R/+' +
  'AiIwkBWf/9SBRC5MQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
  'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
  'qqqqqv/7VMRaA8SYCNmkiEAgAAA0gAAABKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
  'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
  'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqg==';
app.get('/notify-voice.mp3', (req, res) => {
  const buf = Buffer.from(NOTIFY_VOICE_B64, 'base64');
  res.setHeader('content-type', 'audio/mpeg');
  res.setHeader('content-length', buf.length);
  res.setHeader('cache-control', 'public, max-age=86400, stale-while-revalidate=604800');
  res.end(buf);
});
app.use(express.static(__dirname, {
  etag: true, lastModified: true,
  setHeaders(res, filePath) {
    if (/\.(jpg|jpeg|png|svg|webp|ico|mp3)$/i.test(filePath))
      res.setHeader('cache-control', 'public, max-age=86400, stale-while-revalidate=604800');
    else if (/\.(js|css|html|webmanifest)$/i.test(filePath))
      res.setHeader('cache-control', 'public, max-age=0, must-revalidate'); /* ETag 304 = fast + always fresh update */
  }
}));
app.get('/health', (req, res) => res.json({ ok: true, app: 'NE ESPORTS BD', db: pgPool ? 'postgres' : 'sqlite-local' }));
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(400).json({ error: e.message || 'Error' }); });

let stateCache = null, stateCacheAt = 0;
app.get('/api/state', wrap(async (req, res) => {
  if (stateCache && Date.now() - stateCacheAt < 2000) return res.json(stateCache); /* 2s micro-cache */
  const tournaments = await q('SELECT * FROM tournaments ORDER BY id DESC LIMIT 50');
  const allParts = tournaments.length ? await q(`SELECT e.tournament_id, e.game_names, e.team_size, e.position, e.kills, e.paid, u.username
    FROM entries e JOIN users u ON u.id=e.user_id WHERE e.tournament_id IN (${tournaments.map(() => '?').join(',')}) ORDER BY e.id`,
    tournaments.map(t => t.id)) : [];
  const partsByT = {};
  for (const e of allParts) (partsByT[e.tournament_id] = partsByT[e.tournament_id] || []).push(e);
  for (const t of tournaments) {
    t.mode = canonicalMode(t.mode); t.teamSizes = teamSizesForMode(t.mode);
    t.starts_at = normalizeStart(t.starts_at) || t.starts_at || '';
    const parts = partsByT[t.id] || [];
    t.joined = parts.reduce((sum, e) => sum + (e.team_size || 1), 0);
    delete t.room_id; delete t.room_pass;
    t.participants = [];
    for (const e of parts) {
      const names = String(e.game_names || '').split('\n').map(x => x.trim()).filter(Boolean);
      if (names.length) t.participants.push(...names); else t.participants.push(e.username);
    }
    t.results = parts.filter(e => e.position).sort((a,b)=>a.position-b.position)
      .map(e => ({ username: e.username, gameNames: String(e.game_names||'').split('\n').filter(Boolean), position: e.position, kills: e.kills, paid: e.paid }));
  }
  const czPre = await getCustomize();
  for (let i = tournaments.length - 1; i >= 0; i--) if (czPre.disabledModes.includes(canonicalMode(tournaments[i].mode))) tournaments.splice(i, 1);
  const leaderboard = await q("SELECT username,name,verified_winnings,wins,matches,avatar FROM users WHERE verified=1 ORDER BY verified_winnings DESC, wins DESC LIMIT 20");
  const modeCounts = {};
  for (const m of MODES) modeCounts[m] = 0;
  for (const r of await q("SELECT mode, COUNT(*) AS c FROM tournaments WHERE status='open' GROUP BY mode")) { const cm = canonicalMode(r.mode); modeCounts[cm] = (modeCounts[cm] || 0) + Number(r.c); }
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const monthlyRows = await q(`SELECT u.id, u.username, u.name, u.wins, COALESCE(SUM(CASE WHEN t.type IN ('prize','kill') AND substr(t.created_at,1,7)=? THEN t.amount ELSE 0 END),0) AS earnings
    FROM users u LEFT JOIN transactions t ON t.user_id=u.id AND t.status='completed' WHERE u.verified=1 GROUP BY u.id, u.username, u.name, u.wins ORDER BY earnings DESC LIMIT 20`, [monthPrefix]);
  const monthlyMatches = await q('SELECT user_id, COUNT(*) AS c FROM entries WHERE substr(created_at,1,7)=? GROUP BY user_id', [monthPrefix]);
  const mm = {}; for (const r of monthlyMatches) mm[r.user_id] = Number(r.c);
  const leaderboardMonthly = monthlyRows.map(r => ({ username: r.username, name: r.name, wins: r.wins, earnings: Number(r.earnings), matches: mm[r.id] || 0 }));
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const weeklyRows = await q(`SELECT u.id, u.username, u.name, u.wins, COALESCE(SUM(CASE WHEN t.type IN ('prize','kill') AND t.created_at>=? THEN t.amount ELSE 0 END),0) AS earnings
    FROM users u LEFT JOIN transactions t ON t.user_id=u.id AND t.status='completed' WHERE u.verified=1 GROUP BY u.id, u.username, u.name, u.wins ORDER BY earnings DESC LIMIT 20`, [weekStart]);
  const weeklyMatches = await q('SELECT user_id, COUNT(*) AS c FROM entries WHERE created_at>=? GROUP BY user_id', [weekStart]);
  const wm = {}; for (const r of weeklyMatches) wm[r.user_id] = Number(r.c);
  const leaderboardWeekly = weeklyRows.map(r => ({ username: r.username, name: r.name, wins: r.wins, earnings: Number(r.earnings), matches: wm[r.id] || 0 }));
  const leaderboardLifetime = leaderboard.map(u => ({ username: u.username, name: u.name, wins: u.wins, earnings: u.verified_winnings, matches: u.matches, avatar: u.avatar || '' }));
  const referLeaderboard = await q(`SELECT u.username, u.name, COUNT(r.id) AS referrals,
    COALESCE((SELECT SUM(amount) FROM transactions WHERE user_id=u.id AND type='referral' AND status='completed'),0) AS earned
    FROM users u LEFT JOIN users r ON r.referred_by=u.id WHERE u.verified=1 GROUP BY u.id, u.username, u.name ORDER BY referrals DESC, earned DESC LIMIT 20`);
  const announcements = await q('SELECT * FROM announcements WHERE active=1 ORDER BY id DESC LIMIT 5');
  const paymentMethods = await activePaymentMethods();
  const players = await one('SELECT COUNT(*) AS c FROM users WHERE verified=1');
  const matches = await one('SELECT COUNT(*) AS c FROM tournaments');
  const paid = await one("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE type IN ('prize','kill') AND status='completed'");
  const dl = await one("SELECT value FROM settings WHERE key='apk_downloads'");
  const sup = await getSupport();
  const cz = czPre;
  const winners = await q(`SELECT u.username, e.position, e.kills, t.name AS tournament FROM entries e
    JOIN users u ON u.id=e.user_id JOIN tournaments t ON t.id=e.tournament_id
    WHERE e.position IS NOT NULL ORDER BY e.id DESC LIMIT 10`);
  const enabledModes = MODES.filter(m => !cz.disabledModes.includes(m));
  const payload = { modes: enabledModes, modeCounts, tournaments, leaderboard: cz.leaderboardEnabled ? leaderboard : [], leaderboardWeekly: cz.leaderboardEnabled ? leaderboardWeekly : [], leaderboardMonthly: cz.leaderboardEnabled ? leaderboardMonthly : [], leaderboardLifetime: cz.leaderboardEnabled ? leaderboardLifetime : [],
    referLeaderboard: cz.referEnabled ? referLeaderboard.map(r => ({ username: r.username, name: r.name, referrals: Number(r.referrals), earned: Number(r.earned) })) : [], announcements: cz.announcementsEnabled ? announcements : [], paymentMethods, winners, support: (cz.supportEnabled && sup.url) ? sup : null, customize: cz,
    counters: { players: Number(players.c), tournaments: Number(matches.c), prizePaid: Number(paid.s), downloads: Number((dl && dl.value) || 0), modes: enabledModes.length } };
  stateCache = payload; stateCacheAt = Date.now();
  res.json(payload);
}));

/* ---- auth ---- */
app.post('/api/signup', wrap(async (req, res) => {
  const { name, username, email, phone, password, confirm, referralCode } = req.body || {};
  if (!name || !username || !email || !phone || !password) throw new Error('সব ঘর পূরণ করুন / Fill all fields');
  if (password !== confirm) throw new Error('Password does not match / পাসওয়ার্ড মিলছে না');
  if (String(password).length < 6) throw new Error('Password at least 6 characters');
  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(username)) throw new Error('Username: 3-24 letters/numbers/_ only');
  const ek = emailKey(email); if (!ek.includes('@')) throw new Error('Invalid email');
  if (await one('SELECT id FROM users WHERE email_key=?', [ek])) throw new Error('An account already exists with this email. Please log in. / এই ইমেইলে আগেই অ্যাকাউন্ট আছে, লগইন করুন।');
  if (await one('SELECT id FROM users WHERE username_lc=?', [String(username).toLowerCase()])) throw new Error('Username already taken / এই ইউজারনেম আগেই নেওয়া হয়েছে');
  let referrer = null;
  if (referralCode && (await getCustomize()).referEnabled) {
    referrer = await one('SELECT id FROM users WHERE referral_code=?', [String(referralCode).trim().toUpperCase()]);
    if (!referrer) throw new Error('Invalid referral code / ভুল রেফারেল কোড');
  }
  const count = await one('SELECT COUNT(*) AS c FROM users');
  const seq = 100001 + Number(count.c);
  const role = Number(count.c) === 0 ? 'owner' : 'player';
  const rows = await q(`INSERT INTO users(player_id,name,username,username_lc,email,email_key,phone,pass_hash,role,verified,created_at,referred_by)
    VALUES(?,?,?,?,?,?,?,?,?,0,?,?) RETURNING id`,
    ['NE-' + seq, name, username, String(username).toLowerCase(), String(email).trim(), ek, phone, hashPass(password), role, now(), referrer ? referrer.id : null]);
  await q('UPDATE users SET referral_code=? WHERE id=?', ['NE' + (100000 + rows[0].id), rows[0].id]);
  const user = await one('SELECT * FROM users WHERE id=?', [rows[0].id]);
  await audit(user.id, 'signup', user.player_id + ' role=' + role);
  const challengeId = await sendOtp(user, 'register');
  res.json({ ok: true, userId: user.id, challengeId, message: 'Code sent to your Gmail / আপনার Gmail-এ কোড পাঠানো হয়েছে (Spam ফোল্ডারও দেখুন)' });
}));
app.post('/api/login', wrap(async (req, res) => {
  const { identifier, password } = req.body || {};
  const idf = String(identifier || '').trim();
  const user = await one('SELECT * FROM users WHERE username_lc=? OR email_key=?', [idf.toLowerCase(), emailKey(idf)]);
  if (!user || !checkPass(String(password || ''), user.pass_hash)) throw new Error('Wrong username/email or password / ভুল ইউজারনেম/ইমেইল বা পাসওয়ার্ড');
  if (user.status !== 'active') throw new Error('Account suspended / অ্যাকাউন্ট বন্ধ আছে');
  const purpose = user.verified ? 'login' : 'register';
  const challengeId = await sendOtp(user, purpose);
  res.json({ ok: true, userId: user.id, challengeId, purpose, message: 'Code sent to your Gmail / Gmail-এ কোড পাঠানো হয়েছে (Spam দেখুন)' });
}));
app.post('/api/verify-otp', wrap(async (req, res) => {
  const { userId, purpose, code } = req.body || {};
  const err = await verifyOtp(Number(userId), purpose || 'login', code);
  if (err) throw new Error(err);
  await q('UPDATE users SET verified=1 WHERE id=?', [Number(userId)]);
  const user = await one('SELECT * FROM users WHERE id=?', [Number(userId)]);
  res.json({ ok: true, token: await newSession(user.id), user: publicUser(user) });
}));
app.post('/api/resend-otp', wrap(async (req, res) => {
  const user = await one('SELECT * FROM users WHERE id=?', [Number(req.body.userId)]);
  if (!user) throw new Error('User not found');
  const challengeId = await sendOtp(user, req.body.purpose || 'login');
  res.json({ ok: true, challengeId });
}));
app.post('/api/forgot', wrap(async (req, res) => {
  const idf = String(req.body.identifier || '').trim();
  const user = await one('SELECT * FROM users WHERE username_lc=? OR email_key=?', [idf.toLowerCase(), emailKey(idf)]);
  if (!user) throw new Error('Account not found / অ্যাকাউন্ট পাওয়া যায়নি');
  await sendOtp(user, 'reset');
  res.json({ ok: true, userId: user.id, message: 'Code sent / কোড পাঠানো হয়েছে' });
}));
app.post('/api/reset', wrap(async (req, res) => {
  const { userId, code, password, confirm } = req.body || {};
  if (password !== confirm || String(password).length < 6) throw new Error('Password mismatch or too short');
  const err = await verifyOtp(Number(userId), 'reset', code);
  if (err) throw new Error(err);
  await q('UPDATE users SET pass_hash=?, verified=1 WHERE id=?', [hashPass(password), Number(userId)]);
  await q('DELETE FROM sessions WHERE user_id=?', [Number(userId)]);
  res.json({ ok: true });
}));
app.post('/api/logout', auth, wrap(async (req, res) => {
  await q('DELETE FROM sessions WHERE token_hash=?', [sha((req.headers.authorization || '').replace('Bearer ', ''))]);
  res.json({ ok: true });
}));

/* ---- player ---- */
function achievements(u) {
  const a = [];
  if (u.kills >= 1) a.push('First Blood');
  if (u.kills >= 50) a.push('Kill Machine');
  if (u.wins >= 1) a.push('Tournament Champion');
  if (u.matches >= 10) a.push('Match Veteran');
  if (u.verified_winnings > 0) a.push('Top 10 Player');
  return a;
}
app.get('/api/me', auth, wrap(async (req, res) => {
  const u = req.user;
  const transactions = await q('SELECT * FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 200', [u.id]);
  const myEntries = await q(`SELECT e.*, t.name, t.mode, t.starts_at, t.status AS tstatus, t.room_id, t.room_pass
    FROM entries e JOIN tournaments t ON t.id=e.tournament_id WHERE e.user_id=? ORDER BY e.id DESC`, [u.id]);
  const rankRow = await one('SELECT COUNT(*) AS c FROM users WHERE verified_winnings > ?', [u.verified_winnings]);
  const deposits = await q('SELECT * FROM deposits WHERE user_id=? ORDER BY id DESC LIMIT 20', [u.id]);
  const withdrawals = await q('SELECT * FROM withdrawals WHERE user_id=? ORDER BY id DESC LIMIT 20', [u.id]);
  const refCount = await one('SELECT COUNT(*) AS c FROM users WHERE referred_by=?', [u.id]);
  const refEarned = await one("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id=? AND type='referral' AND status='completed'", [u.id]);
  const monthPrefix = new Date().toISOString().slice(0, 7);
  const myMonthly = await one("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id=? AND type IN ('prize','kill') AND status='completed' AND substr(created_at,1,7)=?", [u.id, monthPrefix]);
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const myWeekly = await one("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id=? AND type IN ('prize','kill') AND status='completed' AND created_at>=?", [u.id, weekStart]);
  const myWeeklyMatches = await one('SELECT COUNT(*) AS c FROM entries WHERE user_id=? AND created_at>=?', [u.id, weekStart]);
  const myMonthlyMatches = await one('SELECT COUNT(*) AS c FROM entries WHERE user_id=? AND substr(created_at,1,7)=?', [u.id, monthPrefix]);
  res.json({ user: publicUser(u), globalRank: u.verified_winnings > 0 ? Number(rankRow.c) + 1 : null,
    weeklyEarnings: Number(myWeekly.s), weeklyMatches: Number(myWeeklyMatches.c), monthlyMatches: Number(myMonthlyMatches.c),
    monthlyEarnings: Number(myMonthly.s), referrals: Number(refCount.c), referralEarned: Number(refEarned.s),
    achievements: achievements(u), transactions, myEntries, deposits, withdrawals,
    notifications: await q('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50', [u.id]),
    unreadNotifications: Number((await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND is_read=0', [u.id])).c) });
}));
app.post('/api/profile', auth, wrap(async (req, res) => {
  const { name, phone, ffUid, ffName } = req.body || {};
  await q('UPDATE users SET name=?, phone=?, ff_uid=?, ff_name=? WHERE id=?', [name || req.user.name, phone || req.user.phone, ffUid ?? req.user.ff_uid, ffName ?? (req.user.ff_name || ''), req.user.id]);
  res.json({ ok: true });
}));
app.post('/api/profile/avatar', auth, wrap(async (req, res) => {
  const avatar = String((req.body || {}).avatar || '');
  if (avatar && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) || avatar.length > 400000))
    return res.status(400).json({ error: 'Invalid image / সঠিক ছবি দিন (1:1 gaming logo)' });
  await q('UPDATE users SET avatar=? WHERE id=?', [avatar, req.user.id]);
  stateCache = null;
  res.json({ ok: true });
}));
/* Public player profile by NE Player ID — NO contact info, NO balance */
app.get('/api/player/:key', auth, wrap(async (req, res) => {
  let key = String(req.params.key || '').trim();
  if (/^\d+$/.test(key)) key = 'NE-' + key;
  const u = await one('SELECT * FROM users WHERE UPPER(player_id)=UPPER(?) OR username_lc=?', [key, key.toLowerCase()]);
  if (!u || u.status !== 'active') return res.status(404).json({ error: 'Player not found / এই UID-তে কোনো প্লেয়ার পাওয়া যায়নি' });
  const entryAgg = await one('SELECT COUNT(*) AS c, COALESCE(SUM(entry_total),0) AS s FROM entries WHERE user_id=?', [u.id]);
  const prizeAgg = await one("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE user_id=? AND type IN ('prize','kill') AND status='completed'", [u.id]);
  const rankRow = await one('SELECT COUNT(*) AS c FROM users WHERE verified_winnings > ?', [u.verified_winnings]);
  const recent = await q(`SELECT t.name, t.mode, e.position, e.kills, e.paid FROM entries e
    JOIN tournaments t ON t.id=e.tournament_id WHERE e.user_id=? AND e.position IS NOT NULL ORDER BY e.id DESC LIMIT 10`, [u.id]);
  res.json({ player: {
    playerId: u.player_id, name: u.name, username: u.username, avatar: u.avatar || '', ffUid: u.ff_uid || '', ffName: u.ff_name || '',
    level: levelOf(u.xp), xp: u.xp, matches: u.matches, kills: u.kills, wins: u.wins,
    verifiedWinnings: u.verified_winnings, totalEntry: Number(entryAgg.s), joinedMatches: Number(entryAgg.c),
    totalPrize: Number(prizeAgg.s), globalRank: u.verified_winnings > 0 ? Number(rankRow.c) + 1 : null,
    achievements: achievements(u), memberSince: String(u.created_at || '').slice(0, 10),
    recentResults: recent.map(r => ({ name: r.name, mode: r.mode, position: r.position, kills: r.kills, paid: r.paid }))
  } });
}));
/* Account security: logged-in change password/Gmail/number.
   Code goes DIRECTLY to the account's current Gmail — user types no ID/email. */
const maskEmail = e => { const [l, d] = String(e || '').split('@'); return l ? l.slice(0, 2) + '***@' + (d || '') : ''; };
app.post('/api/security/send-code', auth, wrap(async (req, res) => {
  await sendOtp(req.user, 'security');
  res.json({ ok: true, maskedEmail: maskEmail(req.user.email), message: 'Code sent to your Gmail / আপনার Gmail-এ কোড পাঠানো হয়েছে (Spam দেখুন)' });
}));
app.post('/api/security/change', auth, wrap(async (req, res) => {
  const { code, kind, value, confirm } = req.body || {};
  const v = String(value || '').trim();
  if (kind === 'password' && (v !== String(confirm || '') || v.length < 6))
    throw new Error('Password mismatch or too short (min 6) / পাসওয়ার্ড মেলেনি বা ছোট (কমপক্ষে ৬ অক্ষর)');
  if (kind === 'email') {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new Error('Invalid Gmail / সঠিক Gmail দিন');
    const taken = await one('SELECT id FROM users WHERE email_key=? AND id<>?', [emailKey(v), req.user.id]);
    if (taken) throw new Error('This Gmail already has an account / এই Gmail-এ আগেই অ্যাকাউন্ট আছে');
  }
  if (kind === 'phone' && v.replace(/\D/g, '').length < 11)
    throw new Error('Invalid number / সঠিক মোবাইল নম্বর দিন');
  if (!['password', 'email', 'phone'].includes(kind)) throw new Error('Invalid request');
  const err = await verifyOtp(req.user.id, 'security', code);
  if (err) throw new Error(err);
  let token = null;
  if (kind === 'password') {
    await q('UPDATE users SET pass_hash=? WHERE id=?', [hashPass(v), req.user.id]);
    await q('DELETE FROM sessions WHERE user_id=?', [req.user.id]);
    token = await newSession(req.user.id);
  } else if (kind === 'email') {
    await q('UPDATE users SET email=?, email_key=? WHERE id=?', [v, emailKey(v), req.user.id]);
  } else {
    await q('UPDATE users SET phone=? WHERE id=?', [v, req.user.id]);
  }
  await audit(req.user.id, 'security_change', kind);
  res.json({ ok: true, token });
}));
app.get('/api/notifications', auth, wrap(async (req, res) => {
  const since = Number(req.query.since) || 0;
  const rows = await q('SELECT * FROM notifications WHERE user_id=? AND id>? ORDER BY id DESC LIMIT 50', [req.user.id, since]);
  const unread = await one('SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND is_read=0', [req.user.id]);
  res.json({ notifications: rows, unread: Number(unread.c) });
}));
app.get('/api/notifications/stream', auth, (req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write('retry: 3000\n\n');
  const uid = req.user.id;
  if (!sseClients.has(uid)) sseClients.set(uid, new Set());
  sseClients.get(uid).add(res);
  const beat = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
  req.on('close', () => { clearInterval(beat); const set = sseClients.get(uid); if (set) { set.delete(res); if (!set.size) sseClients.delete(uid); } });
});
app.post('/api/push-token', auth, wrap(async (req, res) => {
  const token = String((req.body || {}).token || '').trim();
  if (!token || token.length < 20) return res.status(400).json({ error: 'Invalid push token' });
  const existing = await one('SELECT * FROM push_tokens WHERE token=?', [token]);
  if (existing) await q('UPDATE push_tokens SET user_id=?, updated_at=? WHERE id=?', [req.user.id, now(), existing.id]);
  else await q('INSERT INTO push_tokens(user_id,token,platform,created_at,updated_at) VALUES(?,?,?,?,?)', [req.user.id, token, String(req.body.platform || 'android'), now(), now()]);
  res.json({ ok: true, pushConfigured: !!(process.env.FCM_SERVICE_ACCOUNT_JSON || process.env.FCM_SERVER_KEY) });
}));
app.post('/api/notifications/read', auth, wrap(async (req, res) => {
  if (req.body && req.body.id) await q('UPDATE notifications SET is_read=1 WHERE user_id=? AND id=?', [req.user.id, Number(req.body.id)]);
  else await q('UPDATE notifications SET is_read=1 WHERE user_id=? AND is_read=0', [req.user.id]);
  res.json({ ok: true });
}));
app.post('/api/join', auth, wrap(async (req, res) => {
  const cz = await guardMaintenance(req);
  const t = await one('SELECT * FROM tournaments WHERE id=?', [Number(req.body.tournamentId)]);
  if (t && cz.disabledModes.includes(canonicalMode(t.mode))) throw new Error('এই মোড এখন বন্ধ আছে / This mode is currently disabled');
  if (!t || t.status !== 'open') throw new Error('Registration closed / রেজিস্ট্রেশন বন্ধ');
  const allowedSizes = teamSizesForMode(t.mode);
  const teamSize = Number(req.body.teamSize || allowedSizes[0]);
  if (!allowedSizes.includes(teamSize)) throw new Error('এই মোডে ' + allowedSizes.map(n=>n===1?'Solo':n===2?'Duo':'Squad').join('/') + ' জয়েন করা যাবে / Allowed team: ' + allowedSizes.join(','));
  let gameNames = Array.isArray(req.body.gameNames) ? req.body.gameNames.map(x => String(x || '').trim()) : [];
  if (gameNames.length !== teamSize || gameNames.some(x => !x))
    throw new Error(teamSize + ' জনের গেম নাম দিন / Enter ' + teamSize + ' game name(s)');
  gameNames = gameNames.map(x => x.slice(0, 60));
  if (await one('SELECT id FROM entries WHERE tournament_id=? AND user_id=?', [t.id, req.user.id])) throw new Error('Already joined / আগেই জয়েন করেছেন');
  const c = await one('SELECT COALESCE(SUM(COALESCE(team_size,1)),0) AS c FROM entries WHERE tournament_id=?', [t.id]);
  if (Number(c.c) + teamSize > t.slots) throw new Error('Not enough spots / এতগুলো স্লট খালি নেই');
  const totalFee = Math.round(t.entry_fee * teamSize * 100) / 100;
  const deducted = await q('UPDATE users SET balance=balance-? WHERE id=? AND balance>=? RETURNING id', [totalFee, req.user.id, totalFee]);
  if (!deducted.length) throw new Error('Insufficient balance / ওয়ালেটে টাকা কম (মোট লাগবে ৳' + totalFee + ')');
  try {
    await q('INSERT INTO entries(tournament_id,user_id,created_at,team_size,game_names,entry_total) VALUES(?,?,?,?,?,?)',
      [t.id, req.user.id, now(), teamSize, gameNames.join('\n'), totalFee]);
  } catch (e) {
    await q('UPDATE users SET balance=balance+? WHERE id=?', [totalFee, req.user.id]);
    throw new Error('Already joined / আগেই জয়েন করেছেন');
  }
  const fresh = await one('SELECT balance,winning_balance,referred_by FROM users WHERE id=?', [req.user.id]);
  if ((fresh.winning_balance || 0) > fresh.balance) await q('UPDATE users SET winning_balance=? WHERE id=?', [Math.max(0, fresh.balance), req.user.id]);
  const teamLabel = teamSize === 1 ? 'Solo' : teamSize === 2 ? 'Duo' : 'Squad';
  await ledger(req.user.id, 'entry', -totalFee, 'completed', t.name, teamLabel + ': ' + gameNames.join(', '));
  // Referral commission: 1% of total entry fee to referrer (idempotent per entry)
  if (cz.referEnabled && fresh.referred_by && totalFee > 0) {
    const refKey = 'referral-entry:' + t.id + ':' + req.user.id;
    if (!await one("SELECT id FROM transactions WHERE type='referral' AND ref=?", [refKey])) {
      const commission = Math.round(totalFee * 0.01 * 100) / 100;
      if (commission > 0) {
        await q('UPDATE users SET balance=balance+?, winning_balance=COALESCE(winning_balance,0)+? WHERE id=?', [commission, commission, fresh.referred_by]);
        await ledger(fresh.referred_by, 'referral', commission, 'completed', refKey, 'Referral commission from ' + t.name);
      }
    }
  }
  res.json({ ok: true, teamSize, totalFee, gameNames });
}));
app.post('/api/deposit', auth, wrap(async (req, res) => {
  await guardMaintenance(req);
  const { method, amount, sender, trxid, screenshot } = req.body || {};
  if (!(Number(amount) > 0) || !method || !sender || !trxid) throw new Error('সব তথ্য দিন / Fill deposit details');
  const slot = await requireActiveMethod(method);
  await q('INSERT INTO deposits(user_id,method,amount,sender,trxid,screenshot,created_at) VALUES(?,?,?,?,?,?,?)',
    [req.user.id, slot, Number(amount), sender, trxid, String(screenshot || '').slice(0, 500), now()]);
  await ledger(req.user.id, 'deposit', Number(amount), 'pending', trxid);
  res.json({ ok: true, message: 'Deposit request sent / ডিপোজিট রিকোয়েস্ট পাঠানো হয়েছে' });
}));
app.post('/api/withdraw', auth, wrap(async (req, res) => {
  await guardMaintenance(req);
  const { method, amount, number } = req.body || {};
  const amt = Number(amount);
  if (!(amt > 0) || !method || !number) throw new Error('সব তথ্য দিন');
  const slot = await requireActiveMethod(method);
  if (amt < 100) throw new Error('সর্বনিম্ন উত্তোলন ১০০ টাকা / Minimum withdrawal is 100 BDT');
  if (amt > 25000) throw new Error('সর্বোচ্চ উত্তোলন ২৫,০০০ টাকা / Maximum withdrawal is 25,000 BDT');
  const dhakaDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const today = dhakaDay(new Date());
  const recent = await q('SELECT created_at FROM withdrawals WHERE user_id=? AND status!=? ORDER BY id DESC LIMIT 20', [req.user.id, 'rejected']);
  if (recent.filter(w => dhakaDay(w.created_at) === today).length >= 2)
    throw new Error('প্রতিদিন সর্বোচ্চ ২ বার উত্তোলন করা যাবে / Maximum 2 withdrawals per day');
  if ((req.user.winning_balance || 0) < amt) throw new Error('শুধু Winning Balance থেকে উত্তোলন করা যাবে / Only winning balance can be withdrawn');
  const deducted = await q('UPDATE users SET balance=balance-?, winning_balance=winning_balance-? WHERE id=? AND winning_balance>=? AND balance>=? RETURNING id',
    [amt, amt, req.user.id, amt, amt]);
  if (!deducted.length) throw new Error('Insufficient winning balance / Winning Balance কম');
  await q('INSERT INTO withdrawals(user_id,method,amount,number,created_at) VALUES(?,?,?,?,?)', [req.user.id, slot, amt, number, now()]);
  await ledger(req.user.id, 'withdrawal', -amt, 'pending', number);
  res.json({ ok: true });
}));
app.post('/api/gift', auth, wrap(async (req, res) => {
  const czGift = await guardMaintenance(req);
  if (!czGift.giftEnabled) throw new Error('গিফট অপশন এখন বন্ধ আছে / Gift is currently disabled');
  const amt = Number(req.body.amount);
  const target = String(req.body.to || '').trim();
  if (!(amt > 0) || !target) throw new Error('সব তথ্য দিন / Fill gift details');
  const recipient = await one('SELECT * FROM users WHERE player_id=? OR username_lc=? OR phone=?',
    [target.toUpperCase(), target.toLowerCase(), target]);
  if (!recipient) throw new Error('Player not found / এই Player ID/ইউজারনেম/নম্বরে কোনো প্লেয়ার নেই');
  if (recipient.id === req.user.id) throw new Error('নিজেকে গিফট পাঠানো যাবে না / You cannot gift yourself');
  if ((req.user.winning_balance || 0) < amt) throw new Error('Winning Balance কম / Insufficient winning balance');
  const deducted = await q('UPDATE users SET balance=balance-?, winning_balance=winning_balance-? WHERE id=? AND winning_balance>=? AND balance>=? RETURNING id',
    [amt, amt, req.user.id, amt, amt]);
  if (!deducted.length) throw new Error('Insufficient winning balance / Winning Balance কম');
  await q('UPDATE users SET balance=balance+?, winning_balance=COALESCE(winning_balance,0)+? WHERE id=?', [amt, amt, recipient.id]);
  await ledger(req.user.id, 'gift_out', -amt, 'completed', recipient.player_id, 'Gift to @' + recipient.username);
  await ledger(recipient.id, 'gift_in', amt, 'completed', req.user.player_id, 'Gift from @' + req.user.username);
  await notify(recipient.id, 'gift', '🎁 গিফট পেয়েছেন / Gift received', '@' + req.user.username + ' আপনাকে ৳' + amt + ' গিফট পাঠিয়েছেন / sent you ৳' + amt);
  await audit(req.user.id, 'gift', recipient.player_id + ' ' + amt);
  res.json({ ok: true, to: recipient.player_id });
}));
app.post('/api/ticket', auth, wrap(async (req, res) => {
  await q('INSERT INTO tickets(user_id,kind,message,created_at) VALUES(?,?,?,?)',
    [req.user.id, req.body.kind || 'general', String(req.body.message || '').slice(0, 1000), now()]);
  res.json({ ok: true });
}));

/* ---- admin / owner ---- */
app.get('/api/admin/state', auth, adminOnly, wrap(async (req, res) => {
  const players = await q('SELECT id,player_id,name,username,email,phone,ff_uid,role,status,verified,balance,verified_winnings,xp,matches,kills,wins,created_at FROM users ORDER BY id');
  const tournaments = await q('SELECT * FROM tournaments ORDER BY id DESC');
  for (const t of tournaments) {
    t.mode = canonicalMode(t.mode); t.teamSizes = teamSizesForMode(t.mode);
    t.starts_at = normalizeStart(t.starts_at) || t.starts_at || '';
    t.entries = await q(`SELECT e.*, u.username, u.player_id FROM entries e JOIN users u ON u.id=e.user_id WHERE e.tournament_id=?`, [t.id]);
  }
  res.json({ players, tournaments,
    deposits: await q('SELECT d.*, u.username, u.player_id FROM deposits d JOIN users u ON u.id=d.user_id ORDER BY d.id DESC LIMIT 50'),
    withdrawals: await q('SELECT w.*, u.username, u.player_id FROM withdrawals w JOIN users u ON u.id=w.user_id ORDER BY w.id DESC LIMIT 50'),
    tickets: await q('SELECT t.*, u.username FROM tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 50'),
    paymentMethods: (await q('SELECT * FROM payment_methods')).filter(m => PAYMENT_SLOTS.includes(m.name)).sort((a,b) => PAYMENT_SLOTS.indexOf(a.name) - PAYMENT_SLOTS.indexOf(b.name)),
    announcements: await q('SELECT * FROM announcements ORDER BY id DESC'),
    support: await getSupport(),
    customize: await getCustomize(), allModes: MODES,
    audit: req.user.role === 'owner' ? await q('SELECT * FROM audit ORDER BY id DESC LIMIT 100') : [] });
}));
app.post('/api/admin/tournament', auth, adminOnly, wrap(async (req, res) => {
  const b = req.body || {};
  b.mode = canonicalMode(b.mode);
  if (!MODES.includes(b.mode)) throw new Error('Invalid mode');
  const startsAt = normalizeStart(b.startsAt);
  if (!startsAt) throw new Error('ম্যাচ শুরুর তারিখ ও সময় সিলেক্ট করুন / Please select the match start date & time');
  const rows = await q(`INSERT INTO tournaments(name,mode,entry_fee,prize1,prize2,prize3,per_kill,special,slots,starts_at,deadline,rules,status,created_at,map)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    [b.name || b.mode + ' Tournament', b.mode, +b.entryFee || 0, +b.prize1 || 0, +b.prize2 || 0, +b.prize3 || 0,
     +b.perKill || 0, +b.special || 0, +b.slots || 48, startsAt, b.deadline || '', b.rules || '', b.status || 'open', now(),
     normalizeMap(b.mode, b.map)]);
  await audit(req.user.id, 'create_tournament', rows[0].id);
  res.json({ ok: true, id: rows[0].id });
}));
app.post('/api/admin/tournament/update', auth, adminOnly, wrap(async (req, res) => {
  const b = req.body || {}; const t = await one('SELECT * FROM tournaments WHERE id=?', [Number(b.id)]);
  if (!t) throw new Error('Not found');
  let startsAt = t.starts_at;
  if (b.startsAt !== undefined && String(b.startsAt).trim() !== '') {
    startsAt = normalizeStart(b.startsAt);
    if (!startsAt) throw new Error('ম্যাচ শুরুর তারিখ ও সময় ঠিকমতো সিলেক্ট করুন / Please select a valid match start date & time');
  }
  const newRoomId = b.roomId ?? t.room_id, newRoomPass = b.roomPass ?? t.room_pass;
  const newMap = (b.map !== undefined && String(b.map).trim() !== '') ? normalizeMap(t.mode, b.map) : (t.map || normalizeMap(t.mode, ''));
  await q('UPDATE tournaments SET room_id=?, room_pass=?, status=?, starts_at=?, map=? WHERE id=?',
    [newRoomId, newRoomPass, b.status || t.status, startsAt, newMap, t.id]);
  if (newRoomId && (String(newRoomId) !== String(t.room_id || '') || String(newRoomPass || '') !== String(t.room_pass || '')))
    await notifyJoined(t, 'room', '🔑 রুম আইডি ও পাসওয়ার্ড দেওয়া হয়েছে / Room ID & password given',
      t.name + ' — ম্যাচে ঢুকে রুম আইডি ও পাসওয়ার্ড দেখুন / Open the match to see room ID & password');
  if ((b.status || '') === 'cancelled' && t.status !== 'cancelled') {
    const entries = await q('SELECT * FROM entries WHERE tournament_id=?', [t.id]);
    for (const e of entries) { const amt = e.entry_total > 0 ? e.entry_total : t.entry_fee * (e.team_size || 1); if (amt > 0) { await q('UPDATE users SET balance=balance+? WHERE id=?', [amt, e.user_id]); await ledger(e.user_id, 'refund', amt, 'completed', t.name); await notify(e.user_id, 'refund', '↩ ম্যাচ বাতিল, টাকা ফেরত / Match cancelled, refunded', t.name + ' · ৳' + amt, t.id); } }
  }
  await audit(req.user.id, 'update_tournament', t.id);
  res.json({ ok: true });
}));
app.post('/api/admin/tournament/delete', auth, adminOnly, wrap(async (req, res) => {
  const t = await one('SELECT * FROM tournaments WHERE id=?', [Number((req.body || {}).id)]);
  if (!t) throw new Error('Match not found / ম্যাচ পাওয়া যায়নি');
  const entries = await q('SELECT * FROM entries WHERE tournament_id=?', [t.id]);
  const alreadyRefunded = t.status === 'cancelled'; // cancel already refunded entry fees
  let refunded = 0;
  for (const e of entries) {
    const amt = e.entry_total > 0 ? e.entry_total : t.entry_fee * (e.team_size || 1);
    if (!alreadyRefunded && amt > 0) {
      await q('UPDATE users SET balance=balance+? WHERE id=?', [amt, e.user_id]);
      await ledger(e.user_id, 'refund', amt, 'completed', t.name, 'Match deleted by admin — entry fee refunded / ম্যাচ মুছে ফেলা হয়েছে, এন্ট্রি ফি ফেরত');
      refunded += amt;
    }
    // Reverse referral commission tied to this entry (match as if never existed)
    const refKey = 'referral-entry:' + t.id + ':' + e.user_id;
    const comm = await one("SELECT * FROM transactions WHERE type='referral' AND ref=? AND amount>0", [refKey]);
    if (comm && !await one("SELECT id FROM transactions WHERE type='referral' AND ref=?", [refKey + ':reversed'])) {
      await q('UPDATE users SET balance=balance-?, winning_balance=COALESCE(winning_balance,0)-? WHERE id=?', [comm.amount, comm.amount, comm.user_id]);
      const ru = await one('SELECT balance,winning_balance FROM users WHERE id=?', [comm.user_id]);
      if (ru && ((ru.winning_balance || 0) < 0 || ru.winning_balance > ru.balance))
        await q('UPDATE users SET winning_balance=? WHERE id=?', [Math.max(0, Math.min(ru.balance, ru.winning_balance || 0)), comm.user_id]);
      await ledger(comm.user_id, 'referral', -comm.amount, 'completed', refKey + ':reversed', 'Referral commission reversed — match deleted');
    }
  }
  await q('DELETE FROM entries WHERE tournament_id=?', [t.id]);
  await q('DELETE FROM tournaments WHERE id=?', [t.id]);
  await audit(req.user.id, 'delete_tournament', t.id + ' ' + t.name + ' entries=' + entries.length + ' refunded=' + refunded);
  res.json({ ok: true, deleted: t.id, entries: entries.length, refunded });
}));
app.post('/api/admin/results', auth, adminOnly, wrap(async (req, res) => {
  const t = await one('SELECT * FROM tournaments WHERE id=?', [Number(req.body.tournamentId)]);
  if (!t) throw new Error('Not found');
  for (const r of (req.body.results || [])) {
    const e = await one('SELECT * FROM entries WHERE tournament_id=? AND user_id=?', [t.id, Number(r.userId)]);
    if (!e) continue;
    const pos = r.position ? Number(r.position) : null, kills = Number(r.kills) || 0, hs = Number(r.headshots) || 0;
    const prize = pos === 1 ? t.prize1 : pos === 2 ? t.prize2 : pos === 3 ? t.prize3 : 0;
    const total = prize + kills * t.per_kill + (Number(r.special) || 0);
    const delta = total - (e.paid || 0);
    if (delta !== 0) {
      await q('UPDATE users SET balance=balance+?, verified_winnings=verified_winnings+?, winning_balance=COALESCE(winning_balance,0)+? WHERE id=?', [delta, delta, delta, e.user_id]);
      const fu = await one('SELECT balance,winning_balance FROM users WHERE id=?', [e.user_id]);
      if ((fu.winning_balance || 0) < 0 || fu.winning_balance > fu.balance)
        await q('UPDATE users SET winning_balance=? WHERE id=?', [Math.max(0, Math.min(fu.balance, fu.winning_balance || 0)), e.user_id]);
      await ledger(e.user_id, 'prize', delta, 'completed', t.name, `pos ${pos || '-'} kills ${kills}`);
    }
    const xpGain = e.xp_given ? 0 : 20 + kills * 5 + (pos === 1 ? 50 : 0);
    await q('UPDATE entries SET position=?, kills=?, headshots=?, paid=?, xp_given=1 WHERE id=?', [pos, kills, hs, total, e.id]);
    await q('UPDATE users SET xp=xp+?, matches=matches+?, kills=kills+?, wins=wins+? WHERE id=?',
      [xpGain, e.xp_given ? 0 : 1, e.xp_given ? 0 : kills, (!e.xp_given && pos === 1) ? 1 : 0, e.user_id]);
    if (!e.xp_given || delta !== 0)
      await notify(e.user_id, total > 0 ? 'prize' : 'result',
        total > 0 ? '🏆 প্রাইজ পেয়েছেন / Prize received' : '📋 ম্যাচের রেজাল্ট / Match result',
        t.name + (pos ? ' · #' + pos : '') + ' · ' + kills + ' kills' + (total > 0 ? ' · ৳' + total : ''), t.id);
  }
  await q("UPDATE tournaments SET status='completed' WHERE id=?", [t.id]);
  await audit(req.user.id, 'results', t.id);
  res.json({ ok: true });
}));
app.post('/api/admin/review-deposit', auth, adminOnly, wrap(async (req, res) => {
  const d = await one('SELECT * FROM deposits WHERE id=?', [Number(req.body.id)]);
  if (!d || d.status !== 'pending') throw new Error('Already reviewed');
  const ok = req.body.action === 'approve';
  await q('UPDATE deposits SET status=?, note=? WHERE id=?', [ok ? 'approved' : 'rejected', req.body.note || '', d.id]);
  if (ok) { await q('UPDATE users SET balance=balance+? WHERE id=?', [d.amount, d.user_id]); }
  await ledger(d.user_id, 'deposit', ok ? d.amount : 0, ok ? 'completed' : 'rejected', d.trxid);
  await notify(d.user_id, 'deposit', ok ? '✅ ডিপোজিট সফল / Deposit approved' : '❌ ডিপোজিট বাতিল / Deposit rejected',
    '৳' + d.amount + ' · ' + d.method + (req.body.note ? ' · ' + req.body.note : ''));
  await audit(req.user.id, 'deposit_' + (ok ? 'approve' : 'reject'), d.id);
  res.json({ ok: true });
}));
app.post('/api/admin/review-withdraw', auth, adminOnly, wrap(async (req, res) => {
  const w = await one('SELECT * FROM withdrawals WHERE id=?', [Number(req.body.id)]);
  if (!w || w.status !== 'pending') throw new Error('Already reviewed');
  const ok = req.body.action === 'approve';
  await q('UPDATE withdrawals SET status=?, note=? WHERE id=?', [ok ? 'paid' : 'rejected', req.body.note || '', w.id]);
  if (!ok) await q('UPDATE users SET balance=balance+?, winning_balance=COALESCE(winning_balance,0)+? WHERE id=?', [w.amount, w.amount, w.user_id]);
  await ledger(w.user_id, 'withdrawal', ok ? -w.amount : w.amount, ok ? 'completed' : 'refunded', w.number);
  await notify(w.user_id, 'withdraw', ok ? '✅ উত্তোলন সম্পন্ন / Withdrawal paid' : '❌ উত্তোলন বাতিল / Withdrawal rejected',
    '৳' + w.amount + ' · ' + w.method + (ok ? '' : ' · টাকা ওয়ালেটে ফেরত / refunded to wallet') + (req.body.note ? ' · ' + req.body.note : ''));
  await audit(req.user.id, 'withdraw_' + (ok ? 'paid' : 'reject'), w.id);
  res.json({ ok: true });
}));
app.post('/api/admin/payment-method', auth, ownerOnly, wrap(async (req, res) => {
  const b = req.body || {};
  const slot = canonicalPaymentSlot(b.slot || b.name);
  if (!slot) throw new Error('শুধু bKash, Nagad বা Rocket / Only bKash, Nagad or Rocket');
  await ensurePaymentSlots();
  if (b.action === 'remove') {
    await q("UPDATE payment_methods SET number='', instructions='', active=0 WHERE name=?", [slot]);
    await audit(req.user.id, 'payment_method_remove', slot);
    return res.json({ ok: true, slot, removed: true });
  }
  const number = String(b.number || '').trim().slice(0, 30);
  const instructions = String(b.instructions || '').slice(0, 200);
  const active = b.active ? 1 : 0;
  if (active && !number) throw new Error(slot + '-এর নম্বর ছাড়া চালু করা যাবে না / Add a number before activating ' + slot);
  await q('UPDATE payment_methods SET number=?, instructions=?, active=? WHERE name=?', [number, instructions, active, slot]);
  await audit(req.user.id, 'payment_method', slot + (active ? ' active' : ' inactive'));
  res.json({ ok: true, slot, active: !!active });
}));
app.post('/api/admin/customize', auth, adminOnly, wrap(async (req, res) => {
  const b = req.body || {}; const cur = await getCustomize(); const cz = { ...cur };
  for (const k of ['supportEnabled','leaderboardEnabled','referEnabled','giftEnabled','announcementsEnabled','maintenance','statDownloads','statPlayers','statSupport','statModes'])
    if (k in b) cz[k] = !!b[k];
  for (const k of ['maintenanceMessage','headlineBn','headlineEn','taglineBn','taglineEn','downloadTextBn','downloadTextEn','rulesText'])
    if (k in b) cz[k] = String(b[k] || '').slice(0, k === 'rulesText' ? 4000 : 300);
  if (Array.isArray(b.disabledModes)) cz.disabledModes = b.disabledModes.filter(m => MODES.includes(m));
  await q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', ['customize', JSON.stringify(cz)]);
  await audit(req.user.id, 'customize', JSON.stringify(cz).slice(0, 400));
  res.json({ ok: true, customize: cz });
}));
app.post('/api/admin/support', auth, adminOnly, wrap(async (req, res) => {
  const b = req.body || {};
  let label = String(b.label || '').trim().slice(0, 60);
  let url = String(b.url || '').trim().slice(0, 500);
  if (b.action === 'remove') { label = ''; url = ''; }
  if (url && !/^(https?:\/\/|tel:|mailto:)/i.test(url))
    throw new Error('সাপোর্ট লিংক https:// দিয়ে শুরু হতে হবে / Support link must start with https://');
  for (const [k, v] of [['support_label', label], ['support_url', url]])
    await q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, v]);
  await audit(req.user.id, 'support_config', url ? label + ' ' + url : 'removed');
  res.json({ ok: true, support: url ? { label, url } : null });
}));
app.post('/api/admin/announcement', auth, adminOnly, wrap(async (req, res) => {
  await q('INSERT INTO announcements(title,body,active,created_at) VALUES(?,?,1,?)', [req.body.title, req.body.body, now()]);
  const all = await q('SELECT id FROM users');
  for (const u of all) await notify(u.id, 'announcement', '📢 ' + String(req.body.title || 'ঘোষণা / Announcement'), String(req.body.body || ''));
  res.json({ ok: true, notified: all.length });
}));
app.post('/api/admin/role', auth, ownerOnly, wrap(async (req, res) => {
  const target = await one('SELECT * FROM users WHERE player_id=? OR username_lc=?',
    [String(req.body.playerId || '').toUpperCase(), String(req.body.playerId || '').toLowerCase()]);
  if (!target) throw new Error('Player not found / প্লেয়ার পাওয়া যায়নি');
  if (target.role === 'owner') throw new Error('Owner cannot be changed');
  const role = req.body.action === 'promote' ? 'admin' : 'player';
  await q('UPDATE users SET role=? WHERE id=?', [role, target.id]);
  await audit(req.user.id, 'role_' + role, target.player_id);
  res.json({ ok: true, playerId: target.player_id, role });
}));
app.post('/api/admin/adjust', auth, adminOnly, wrap(async (req, res) => {
  const amt = Number(req.body.amount);
  await q('UPDATE users SET balance=balance+? WHERE id=?', [amt, Number(req.body.userId)]);
  await ledger(Number(req.body.userId), 'admin_adjustment', amt, 'completed', '', req.body.note || '');
  await audit(req.user.id, 'adjust_balance', req.body.userId + ' ' + amt);
  res.json({ ok: true });
}));
app.post('/api/admin/player-status', auth, adminOnly, wrap(async (req, res) => {
  const target = await one('SELECT * FROM users WHERE id=?', [Number(req.body.userId)]);
  if (!target || target.role === 'owner') throw new Error('Cannot change owner');
  if (target.role === 'admin' && req.user.role !== 'owner') throw new Error('Only owner can change admins');
  await q('UPDATE users SET status=? WHERE id=?', [req.body.status === 'active' ? 'active' : 'suspended', target.id]);
  await audit(req.user.id, 'player_status', target.player_id);
  res.json({ ok: true });
}));
app.post('/api/admin/reply-ticket', auth, adminOnly, wrap(async (req, res) => {
  await q("UPDATE tickets SET reply=?, status='answered' WHERE id=?", [String(req.body.reply || ''), Number(req.body.id)]);
  res.json({ ok: true });
}));
app.post('/api/admin/test-email', auth, ownerOnly, wrap(async (req, res) => {
  await sendEmail(req.body.to || req.user.email, 'NE ESPORTS BD — টেস্ট ইমেইল',
    'এটি NE ESPORTS BD-র টেস্ট ইমেইল। OTP পাঠানোর ব্যবস্থা কাজ করছে।\n— NE ESPORTS BD');
  res.json({ ok: true });
}));

/* Dedicated Admin Panel link (login + Owner/Admin role enforced in app + API) */
app.get(['/admin', '/admin/'], (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
initDb().then(() => { const srv = app.listen(PORT, () => console.log('NE ESPORTS BD running on port ' + PORT + (pgPool ? ' (Postgres)' : ' (local SQLite)')));
  srv.keepAliveTimeout = 65000; srv.headersTimeout = 66000; })
  .catch(e => { console.error('DB init failed', e); process.exit(1); });
