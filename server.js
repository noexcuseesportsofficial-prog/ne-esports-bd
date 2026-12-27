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

/* Action voices: deposit/withdraw success & rejected (monster style) */
const ACTION_VOICES = {
  'result':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA4OjAyOjA3WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjMzZmExZTYyLWQyNGItNGI2ZS04MjFiLWFhN2ZlMTBmM2E0ZDwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDozM2ZhMWU2Mi1kMjRiLTRiNmUtODIxYi1hYTdmZTEwZjNhNGQ8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA7AABJeAAIDAwRERUZGR0dIiYmKiou' +
    'MzM3Nzs7QERESEhMUVFVVVldXWJiZmpqbm5zc3d7e4CAhIiIjIyRlZWZmZ2doqamqqqus7O3t7vAwMTEyMzM0dHV1dnd3eLi5urq' +
    '7u7z9/f7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJASNAAAAAAAASXi/Lq4oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw4tXGhEhTLCKLOXBJEaSQBamUZRWQojI+ExIK1E1lWjx42w' +
    'jUTrG+00/6YwH00pw/qMnO3NzcewxOrlm5r2J1e5OtydXKMnOfGSqIUiYIAwJyRuGueYYfkovc2wovKMotONm2J+otONtsNw2MmX' +
    'tsNqLpKtGEC9erqL3sTFfWITYHnyBi5oyd4gA2jAOBsnI0aMnukCiBMn8IIndg728Hg4DAY+OUEYUgeTvsQj8gqgGmxiFsQgnrPf' +
    'fTE9f+Iz/L0xDsgyHgWA9MQYhJMmT104wHT7YesnRYDX8PTt0+DpIW18HC6IPsXdn0CBBaZ5MmICCCF8wg9Zb22uA1zeXrECARl2' +
    '2d9/xiDEdQEEIByCYKklYm5L25QTwCUC4FwNBDGTUqfZ99TqONS7Gz7pXbArGdj/+3LEFAMUEYrsJ5k5SjQzHwaeYAHV6vV6fZ8V' +
    'IEAQAAgQQIYQISTu7J6fdsQIQQIBZNOyadkycEEIiIiCdnhZMBgMnrsYQIQYCBC2iH3+yBBCIzWIAPTCGCwGm1n3fjP5o5z33P3P' +
    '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' +
    '/nce/vvOfG5Bs9OQzjTgBJ1tMpNpNKpNJAoBpBdQo0VWRGT4VvCpE40/3nDqB1x/B1AlwigpIGgFjoShaAGIkSvEeQ12Wq8kdsyH' +
    'ltqYhlkDb8ylEMbx+yhKZuu2DEfsoHvxJf/7cMSeABzNgTr5vIALdDDqdzGAA3ExljffZ92HQA0qTqVUMstv5EH/a9MxfL7cTl0A' +
    'wzRRyV35f27NUksiudnU325NRKNVaWIVatNetWMamNmnlFTOes45P/Dd+nnZqPzrXY5aprs7EpTlel0mltqxU3SSicylkol+eWsJ' +
    'RLcoeq1cfyy//58UykMjn7FvPDmXM/+UP/L9zmLcclUAEDlAAg3euUAAAABHGJUXFBk6LZlHGCG5YGGYkRSOe85hBxZhL2pzoMqw' +
    'lU7hK2tJU2h70uX5zQOUs3ypfeqV26Wo90WlDtZzuVdgV3uHXgrctUkYiMAWbeMtp7Eppc4DlNaWNyeSQ9rclNqtVo5BTPxWnKvu' +
    '++0uguG6SpLsIZoK1yVxGUvpYfyITcdUznqaYdB3cG7Qe+Dybp//+3DETgAc6Y9JmZwAAgouq+uesAMrFFK78rf6CYZglokCzrgP' +
    '5H3HlE/HH3kztUqwb0wflQ8cmbpYjZpfrUtnW+Y/7lvJUfyH7l36TDDP8Pfpw4q8lPR2bUrtgcNv//oWe9LWIgAKo01IphdW8SdQ' +
    'kjVzvsF2t9ARsIG0k5NezQPpoZGiovAPGZGTJChvZ9tos4iV9sN+HX26LmpmNZsW455uvdu6p9uQSjfVRX8fMzxvc96lti11O57Y' +
    'nbHvTam2KzySlMjP61dOQcf22lHwlDT8eYLMSOs31dynYVTNGf1/7SISVpcRR/EAADY7TVEgMZFmUiw8TkRQLiWIAIPJzhxJRR8n' +
    'I3JhK+3+EzgQY5MnfEd1xFt///2/QbtLeaulFLfJENDRkVszju7X+m1w74zpymXS8OGS//tyxCsAD31LWeewxonuKuoxhhjhk6oW' +
    'h6K57A4LEoXkkMxzTBynlmLCj1EikamSaJaOoKnaev9HP/sACTgC6QAaFpDtlgVOrYgowFWKB8LxgcCImCggwl4KDkdaaR/ifdzf' +
    'jtkqTJnzaRO63Je/rnnEMvzvmcz5Mo5my/coK6210NqtltZJ0frTPrd3M1nrXfKfTTSik9yqypNVVklYr1X2TUqw3KJOjTNrmkUc' +
    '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' +
    'kYtFfQRqEjjyRI8JY4ltc4BLBQlH6KCuyWyRRangGJHJGlkW0FD/+3LE6wCRrT0VJ6R6ilakoZmHmbmcrmzPqqASX/9aaj+8+qcF' +
    'Uaqqok6JF4SNgBDjcanbWO3TgqtNRanLRz/Dt7kW7WRw2qLI52JXWzBLZlmo5LuRRBs2Zlq2SyJRK2WRxktamOsi5GSiSVa2dkvC' +
    'ilVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVSAAgKxiGmPoC0lVAE0tJMJymdP67L88QkqGFlRSKXaQ' +
    'kqFlEiFRMRE0kV2k9mUVk0oiElVQsxVFM5aq8t5ZI7ZfCTbJqPmSLxuN55r5//JwVLJdyP/7cMTsAhDZGQcsJHcKJDLbWaYYQaMu' +
    'dVO2m5UsSqktOJZZGTYS2fV5s8jIMk1VVVTzlPhxKpw0irTY30xK+5RL1eEqJUDZr4SLU5ElQMDoaEqjwiBoGf9oNB3/iUFVTEFN' +
    'RTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+3LEvAPTsZKk' +
    'zKTLwAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVQ==',
  'announcement':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA4OjAyOjA1WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjk2YWRiOWE4LTIzODEtNGExMi1hNmJlLWMzZDljNTllZDE2NjwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDo5NmFkYjlhOC0yMzgxLTRhMTItYTZiZS1jM2Q5YzU5ZWQxNjY8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA3AABEkgAJDQ0SEhYWGxsfJCQpKS0t' +
    'MjI2Ozs/P0RESUlNTVJWVltbX19kZGltbXJydnZ7e4CAhImJjY2SkpaWm5+fpKSpqa2tsrK2u7u/v8TEycnN0tLW1tvb4ODk5Ont' +
    '7fLy9vb7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAP6AAAAAAAARJLrTb56AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAA459omgmGFyB3rGYCIGaIRAeifpub/VyrzrzqpANFbnspjEf' +
    'hgLB/PF7l6RuOP0vkzMzMzM5W1nXlq5aZDqG4ZgwEckHt8WtScXDt/2djUkR48gez1KSkE43+aUgnDs7Tu4duzv9UZnZ2MUUMIFk' +
    '3ZxBDt9mdv/3b/VHIdFdv0KYYWLI1QoCgPNBou/p7wk2De6uIlFlXOn+TvX6aO8I0V3tuTKQdogs4AZ3aPuf656cRERERhBC729i' +
    'NjPfe4J0QgECC7/fYukGkg5NO2cnF1B+5phBNs7rIGpkzMYg7IMmQiILTiNez9BCBBBst++xyd2TTYgh8M0k+HiFAIgCtmQC3C54' +
    'GG2yJidEth+w+jDGuXsn0dywwvpASRI21CeiAUCh3hCdWRk7cGLIEGTRtpIEDyD/+3LEHAAVMZry1YSAAnIw4Mcw8AAUIIo26QE8' +
    'iAUElkZPs0kCCEIecIQhi6PfRAFBQwujbqe9RAgiRk67aiBhfSAk2EFEAoJIt5732kKCSRAKHTrJzh6UydZPF0elCRdtRtQUIMUF' +
    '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' +
    'cMSmAA086RdHmLUB2hyfhYYWmFPBKjZ7z5z9qr1TkXIzWdEQdOh2iVOgXK41qNhzGmyQNp2gE5AmQDlrGlODoxE2V00DS2VrNABp' +
    'cxdXNjITbnNI5UY11SozXQEfTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVX/+3LExAHPMYDTDBjAANIDwAHveExVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==',
  'refund':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA4OjAyOjAyWjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOmM1Y2RlMDBhLTY5YWYtNGZiNC1iNjVjLWFkZmVkZDlkZjdkOTwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDpjNWNkZTAwYS02OWFmLTRmYjQtYjY1Yy1hZGZlZGQ5ZGY3ZDk8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABJAABanAAGCg0NERQYGBsfIiImKSks' +
    'MDMzNzo+PkFFRUhMT09TVllZXWBkZGdra25ydXV5fICAg4aGio2RkZSYm5ufoqKmqayssLO3t7q+wcHFyMjMz9PT1tnd3eDk5Ofr' +
    '7u7y9fn5/P8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAQfAAAAAAAAWpzCHJX1AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAA471cGAkjTVJ9DOXiGGZ6QERMvYbY1k0PDhOxsURKLhMSE6C' +
    'eNHjZtieGRo9NKxGo44gWl+sKGFoeyjixB5qYwsWl/yM+VlMhbp//n/q6ydSzf7ky8+w2xOC6UWXsbiyEmHBwTkiNRdJVp7DcLq9' +
    'z//3UXvYn/6i97E1E0lWjxhtAvSMfbsFILUc8HTMlOE+9mIHpsaE8REJBFNK5ppTCIhZInAhH3e99wcLQiHtsvb7+O97e+zFE6j+' +
    'M7EI7EMPJrQdidIdsPXB5NnTb+5uI73GFhZk2fSB4AUxCdzwTJk75gAIYeA6iCGX7aHtiBAsIkHCyiD3cMQVZNfvLKISA07LGAGa' +
    'A4E4AJpSQAAKCGAGActkDl3EYXAad6QQ9k7PB039tB59np+7smnbEIaHJp20EE7/+3LEF4ARJYr3RiTEipmynsWGJJiIIPZ9wTti' +
    'GXZ6cR4w8mTTiIe+93ERlkye+9aHPJp39962PZhBWmIFk0yERjAiiaZhC2zuTZMwhj33JoYenrEEI0h2gQACGY0QCAAghcPbdo/5' +
    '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' +
    '3iggJV7plGyWNjyaZbIZ38P0FIAyEhoWuyq2wFoManIev1K7+3rtmIrCurZRRKAQGOIozgkjLK03JLImAyNczLlVVNdQr28Z4ZTm' +
    'FWgvuV1WqVVSX9u6icVQqkFLvfK/kK+ezKv1Tv/s1YVGOQyNJWbUsvjEAia1Orisl8MyZr69qkxBTUUzLjEwMKqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqoBQ2mqBgpyJGAEUlLVW+iiXaqqvOHEiRJK' +
    'iWNr1SDEzNqTNSn/+oCA//tyxKsDDv1y/Cykb4m9MF5Fgw4ZiYe3GYMBATr9WMwEarDqrv5nvM/zJoKjmd9c0jLzJElcyxyTzRKv' +
    'MmyRqt//ear+qr5/JHP3mnnKJJWCpVVb+1evVeZmkgo3EgFMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/+3DEpoPN4ZDeowzXCAwAQAHQAASqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
  'prize':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA4OjAxOjU4WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjAzMzkzNmQ3LWEyM2EtNGUyYi1hODA0LTlmMjc3NjdmYTA1ODwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDowMzM5MzZkNy1hMjNhLTRlMmItYTgwNC05ZjI3NzY3ZmEwNTg8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABAAABPlwAHCwsPExMXGxsfIyMnJysv' +
    'LzM3Nzs/P0JGRkpKTlJSVlpaXmJiZmZqbm5ydnZ6fn6BhYWJiY2RkZWZmZ2hoaWlqa2tsbW1ub29wMTEyMjM0NDU2Njc4ODk5Ojs' +
    '7PD09Pj8/P8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJARhAAAAAAAAT5fP2VsiAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw6pfGQklNZJxjKYCDMOkQHjKMoyc9hhvKTWZPkiBeoyishP' +
    'i44bYnjTJs2BA+RfX/bs7PSK04uCzjUgwZNBOLzVKTi//8zc/7tmXDs7Tu5uf//c3NzcWvNmsWpNOHZ2NSDBk0E4uHZnqdzcWtC/' +
    '3ORDhxicbKSh49C4dpWhB/+sjA4IxcZarMg7vh3P+woACHFnmHA4kp77BaeQ7RBhBwAAAh2jHTcOBxCiEhfuaUQHd3dz/I9wNiRw' +
    'Qjod4YQR7m4t+BBFPegYuAAAI8nd/eETu8QndEDgZ+hF4cDPehE4R0DcQhQv6mEEIAACIaUDA3DgceUDWQAJYFICoGIe4t4uZxog' +
    '6G4tgmguB0QQGA9KAEGRAcAYnpsoFBQKEGI5CtuckCAUCgUCsViuRACAIBgkR7//+3LEHoKWLZTsR5ksSl6xHtWGJEnBi9UFYrbo' +
    'gFCBNGgY/9IGLQYujbSFBJiiDFxWCZPTCSBhcVgmJ0iRpAgsVk7fUbUQIIkYJn0COewxcLifbn1BQYnNuyMVtIECorb/uewhi5Ag' +
    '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' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUAZQGESaiQKNJJAqZFE49RIsjYBQBk' +
    'wCVZxVwSNIlBQleGwuTnRo1RyRqq//pzYJF6xaiTtpHTcOJFo1ssS3moAIX/+3LE7gCSIZzyzKTTSkwzG9WEmTiurIwS+gp6PY60' +
    'cZ5OtHySPttNRO3gp5FqanlskUHI5yQm8rTSknI6RhJ8845pRI1VUbeejUCVkaNUSvG8vLEjyLU9PlPJyVsklUxBTUUzLjEwMFVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7cMSzg9F5msJHmMBIAAA0' +
    'gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
  'gift':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA4OjAxOjU0WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOmRiZjE0YTM2LTQ0NjMtNDUxZC05NmVmLTg4NmMyMjQyMzdmODwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDpkYmYxNGEzNi00NDYzLTQ1MWQtOTZlZi04ODZjMjI0MjM3Zjg8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAzAAA/rAAJDg4TExgYHR0iIicnLCwx' +
    'MTY2OztAQERESUlOTlNTWFhdXWJiZ2dsbHFxdnZ7e4CAhImJjo6Tk5iYnZ2ioqenrKyxsba2u7vAwMTEycnOztPT2Njd3eLi5+fs' +
    '7PHx9vb7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJARaAAAAAAAAP6yx1GoxAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw1xkmxDBNxB+7NXyIMn2AUGr//tNKzc3NzYju2bmx/+7TSl' +
    'Jx+07CFw7Gkho8eEEzCyjUlDEyFkZG2n/8yTayC0ncf/Nb/YtnpFa0E0Li4d6lebmqUmY7PSK1qXlxuLWrc3NmloEzCzjUhgwnD/' +
    's9bFs+47Vm5v2VrQsQGrCNJQaLwrkCldbnwf6IiaMKGFn8Chju4dh/c3P72k2h79d8n1LxU9PTvfH72YEPd338MZn54AIRBDP95B' +
    'B2dpsxA+iEe92EHu/EW0STTMACpAYWTC02LTf9yevsUQUenwcL0oCBgjDb0BJmT2oQgxaBhRBRAxToUgYpTA/WoBViAWAFgFQPxh' +
    'NNC7Kwt5ByFmW7ThoGgoFmAiGOTC6AYDC0zCBAgQAZMmTTMACBMIQ/cHAYDJkCH/+3LEHIMWOZ7sR5kvyg4zIAqegAAc8mTJpkCA' +
    'AAARNnkwjDyYDWQIRtEAoJFxWTvRz/9KIEArFYrRo0ewh+uRitueqBcNk7RAGBRFuCmUFAwSORsIEGLhcNo210bf/8Iec57UIQ1Q' +
    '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' +
    'SKxR7OWYx55/OfUESbbEpFeoqX/nF7G5l1OtjXqBXNUwRz0FajWv7MolEAhQBecQC4pi+A0ci0uWunLvtMunJTEUpFpKepBGCpIs' +
    'yVkeRLR18bmkUnzslpGP9+UWidiRaqNIwSOSNKSNVWnWjhxaJ12i24x1P8Z5KXJ2V/VabABgkXFfOdRsmkWSN1H6bBLeaoGPRJJU' +
    'SKSBUCRJyMTh1P6nirRYKtkuRnkSqokSxgazZlH9BYpIAIQACkkVAJEegMmCmSEE9BbKdiyJQVIkMSSNgk7NqJSXNROwlcyxJ0Sy' +
    'OMS0jnk5//twxOqCEVVdCEww0IIvK+DZhhn5NE7Z7+SOVVaiJUlOVpuHWjVFkSi9ZyMsSSeqOo0wk5F5Y65Y4kdZS8rW/Oue8zhp' +
    'SUzLVTaxLSOdsOdFpztjyUFXOHRZRK0W9HFo2CwsiVIKoBLmebRsJOTJS0xBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVQEKTfYEiCuggmKJJa/1qLCRQV6OSVZiytizVikyRGiHclK1WVmvV5/eLQJkxSSsrNXLy3+OSrUO' +
    'Xkrjay6FJ8a8aajHEU0JEuGUn//7cMTxABG5jPpnsMPKLLLbKPYYEQRPIUVoVjRCwREyREKlyUs2yskRCppZqNxKgiyWJppNIbpM' +
    'lSJrgiyRE9DCX/245SJFLESbrZz4QqE0Vnxz1LUOdaS0JSlHOrgpTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+3LEt4PSmZ6mzBkhyAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==',
  'notif-off':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjU1OjQwWjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjE3OTUzMzExLTMzOWUtNGNmOS1iYzc4LWVmZjU5MDVlNDMzMTwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDoxNzk1MzMxMS0zMzllLTRjZjktYmM3OC1lZmY1OTA1ZTQzMzE8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA8AABKsQAIDAwQFBQZGR0hISUlKS4u' +
    'MjI2Ojo+PkNHR0tLT1NTWFhcYGBkZGhtbXFxdXl5fX2ChoaKio6SkpeXm5+fo6OnrKywsLS4uLy8wcXFycnN0dHW1tre3uLi5uvr' +
    '7+/z9/f7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJATdAAAAAAAASrGKeI9qAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAg71lGAkhNYB+TRYXGQa+AEi9hdJVESj4+SI4X9hO5qJrIUR' +
    'KLj4kJ0C6idZj7TUP/3adXFwWcitCHtnpFJBBOLZ9x3rO9StBBOP2nVK3Nz//Kzc2aUpNDcpFIMMTQvPNKUmhubi1KTi2f4+bFsW' +
    'cRDhxhMgez//P///m5ubDtU7lTSIceMJxEEtJtxRMnet7uM0gQIPsd7aMtpBFE78R/b/vaVFaVcVB4cCiIodgvOBuMFJeKdhe3+R' +
    'e6Sk7SuaLvSXc8s+EIMSvQUFDFeNFF3d3eLSERKe75e0qXp5Fz/exeBQkFYflsKWhBmi2jGEHvWw8YnzygAQj89Nnogg5CIvY8SC' +
    'ICAEMLAXcG2CrL2cOksCAECIE4HwTEdqpg6Zk9YEDE7QFycoGIt1DbI20hQSJtz/+3LEFwMU8aLmJ7ElSjsy3oTGGLnmjb2CBAQH' +
    'yAMIEESNtQVvUQIIIEEJ1nUxIUEjc/PahkEba5GT7RASUgQOIxWjR7OaPYR1RBsIdRAx5whi6N8IQqGTnPfNjwuf/8PSBAQEiCG0' +
    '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' +
    'Ao5pqMreQGMCwWINSViCAJiM0LPtLu9Wkpku5rU63aPKCQIthQAbQlakw5LQFiEoYYpc8slQQbWvapGEJaqCs6TkYAryrStZk1m5' +
    'T3JRWt9fzN35W7MzHLErgd0f1eiUPfulxs550EU5ScjCxEeEubymkCRaUQ5B89XeFhsauymJQ9DUzGXoa5DMw1yPwJy9LM/w5rX/' +
    '/////2d1cQ07w/UAAACEWjMiMAAAACkEAAAo2YpOCuTZ003JcNiLTPjIFVggBRJMb8QgrWgMqiwEke4CFVWSnHi6mgxeH3Kdpd0X' +
    'npRTyGGIIcpOxBqSOy38niUENPYyq2KtOtrVhNLPOEwCmgRz//tyxDIAHIGNPfm8AAJTqCr/HsAAAuFTdtXR5h+3kc+tG68Ulkgw' +
    'sbxfScmKaMOlMQ3eytyqM5zFPNSh24vnh9mplWwvz1W5ydlF27adiLz01Kaj+K/w72Gn+ltX8q2X44vs8kIqwt+p2/2lX5E4ajko' +
    'pWWNcnKenq/z+f//////lT0kvz1+v/9618roq9m3hvCoJ5QAAACnpoiTQhEARIkABARMWIFyap0jmCPEfCgaIbUdJNUIkZ0JZYKi' +
    'gVWI6odZxnWlba0jCTq/EjlY3Si4qojuWKFRwSTiYyPGnx6YNffXt0Oj2udefyPIrOXbperk1rsGVn6zA/ZtTM0jbaWUzpaxUfF7' +
    'XTmjbmLV0PV1t/o5vNJpVcixts9m/V1wkAtWh13h4KmV3hAAI0hnEAABgAVzdEmNIEf/+3DECACSHTdP3PYAAkWmKjjzMhAX9DU9' +
    'p9Gq1NT04ELqXlq2Y4W/ylGpfW+3eOyx1YcD1EVh0Q2YHt0cy+nedCk2WsQraxVhevb/pPUaOJn+cd+DGEUT62ziQqRNn8tXOEIm' +
    'Iaf1xMMRQARQ8Ul5bEd1gYFQ1uUyyrSE07/12UTTX0bT/V9i1Kd8XQEtgqcI3CBM19YABk7xCGAVjIfA6R3jNLAvmrAa1S6OFmlM' +
    'pwZX7AnrWl8MqIPlICKrGHGR0HMriQdumDPvUupEI3WCaHryxbD7Ew5HH12az9nbNXuoOlrlX+PYIZpCoWJ1B1cuFcmPGcBOWeU3' +
    '4KViXpibGcFtYlOURlQnGbrT+W372/o79ns03cbBeIxRJpxkgNh0OihlVUZ7agABSYVUEAADwK8ZkowUqY1z//tyxAiA0VlpT8ek' +
    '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' +
    'NaLJ9SdxyhFgMMxACKaaKi9lLBgFDuX4f1saSqSa+1ng0IgBIAD/+3LE7wGSwWUVDDB3QnakIYGXpmHR+AuQCXUBBSpdNx2SQuLi' +
    'EHRaK5KWEy/902HKPCWbnBotJ6ZIEhXSj4TCmkLkCAvu5F+/ZzZcamEdFzzbcBhGbU6+czJWOTU7k0jVF0hpQANJ+nMaplFkcx/0' +
    '2WjfeWnveV32I/Nba9VdTt+ZjdjfmO4KO7QEH8I8/T/5EQFoZARlFmdJrZbj0bSGe6QonLKT6X9BKmqVSdTGQcVn7Gy/Keyl07q1' +
    'SxHlyXRHM06f2Sd2LBQlACHt2SNyl+Wqp7fe/79CXp8d4Ak9VWPrS8XW/kVM0zNdrlUAVEmeYYFof/yofkVypPnqNWJz04OKEOAq' +
    'NRxAoUzvE2D8I42L0DBSBrO0AOhkoc2xI/wwtjOdJIhYkyQlUsTMdwKYihJTxYgFCXOTI//7cMTnghEFcw7MMHOCdyygQZYaqRXo' +
    '1Grltn9zZKASWORyq/ZJtlvR1S89yMEly+c1EoKdsrX+vkbfK00tMC0m+skqSOYmpmpFUZnJlYtco6eijtmZyrWinFayTUYWFpi2' +
    'xCCIQTeBaDrVWteOv1UVSgWuqkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgQqpEi4pBHPawrvdwYs' +
    'KWiua1bdhi4Yp3tNkq6W/VcVxZpVmCJtEibFJ5Ei0hJlWal/7//95Kcv/4y3ok2DSrtoVKCrbISUiEyckUyElLD/+3LE5oEQMWUE' +
    'TBh3ChqxnmTzInGpchaITyK4wFQyaQotuEjwDYBQJJTMsRUDDgVFiW87SKJQCAwlyKjiVkUCVFkAo1VbJaIMsjlHWSufOHJCUnmc' +
    'JLNR03P6/NCXbkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqv/7cMS6A9MZnrJHpNPIAAA0gAAABKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqo=',
  'notif-on':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjU1OjM2WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjE0MzI0ZmE5LTRlMjUtNDY0ZC1iN2MyLTQyMDQ0YzAwZTQwNjwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDoxNDMyNGZhOS00ZTI1LTQ2NGQtYjdjMi00MjA0NGMwMGU0MDY8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA+AABNJAAIDAwQFBQYGBwgICQoKCws' +
    'MDQ0ODw8QUFFSUlNTVFVVVldXWFhZWlpbXFxdXV5fX2ChoaKio6SkpaWmp6eoqamqqqusrK2urq+vsPHx8vLz9PT19vb39/j5+fr' +
    '7+/z8/f7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAUYAAAAAAAATSSnlFwuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAA471XmgkhTDKJjGXRGSYOQERGCcgTlHYQnSaSqIyPj5I3Aaa' +
    'YwZG02D5BzYLpKyZbbhOrlF7nTz3KLR482xua57DDcLq5Zu5ubm+7rNjKLR489h+SQkwsOD5h7LRKPAwDAnJEai6zLc/8nSrTnNw' +
    'nm5sITrJ19z+6zYyc57ExKqi382/Syy4GseWAMAYAz6Bi0GTX3zmuKAwwusxA9YDXH2IdgdeH0Qkmn4gEIfxKF979n6Dp7HMUTXR' +
    'BCCGW0E9iCEg6cfxEQYhhCbMCM56Z5SB6d3uQYCECERhgXttB6Z6cEH0xCI4gIPqSbSwXTsg5MBhaqi2IBAGF37sHC9h0D6gwAY2' +
    'QYCBB4WUQwQPzkbSKgTkiGBgEYAFmC8C6JBNguGydGRit5ACYJhsVhdQ2OTT0xD/+3LEEQISTYryLCTHCiuw4Z6SwABzyYQhD2TJ' +
    'k95hBDuenZYOAyd3e2AAhD4eAwGFhGdzyd7BO7PJk9e4IIRGA4WnlnkyemAgQnsQZHu4MIR2gwgnd9iBBDP3u7J6yZMmTTaIMJp3' +
    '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' +
    'ZJ3sJ3978+1o+sh6aLx4si2c7myOpVIO8vq02+fC8QykBHN2nHGnAGIyhqDSGC0WfqFJFaF5C6VoYSTJVVHJU+TOeqpyJIkS3z/k' +
    'o4zonP/7cMT1AxMVhQBMvHMCbK8ewaYa2JVP9Vvp6eWJJeqn/vM52olvOSBSOmkSM4cSJNtJbMskyWwEzMyqqr9nVVeqrMzUmYCC' +
    'gJAQEwYCNmoCvkGLUBE9AUUuqpRi/1/UBWAQUcNqTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqM24rfNJF' +
    'GwvU3VTVsjBoCZc3VvWBP2AUhD8uPmaxGRVQko8kgXAiQDc9ah9bAuSojJO75ysLRVWH2rdIlLx4JCbRqnxI0CMSNxqNiiIMLDDi' +
    'JwkQglsxuUJLROSBUAotE1H/+3LE7QAQ+Zb0bKTOSfYy3WiTDnk5I1QCPCTUSVotT/0bAUCoJG0bFVPkGFE1biRsJVzi0AEBhgEY' +
    'FTMkjxpLKo1QUBqJYSsiceiSLuecWpJ5nKeEiJVhIESWOOYS8kxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7cMTDg9V5np4MsM2IAAA0gAAABKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=',
  'joined':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjQ5OjAwWjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjFiYTI5NGQ5LTZiODEtNDk5Mi04N2U1LWM4Y2YyMjViZjgyNDwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDoxYmEyOTRkOS02YjgxLTQ5OTItODdlNS1jOGNmMjI1YmY4MjQ8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABGAABW8AAHCg4OEhUVGRwgICQnJysu' +
    'LjI2OTk9QEBESEhLT1JSVlpaXWFhZGhsbG9zc3Z6en6BhYWJjIyQk5OXm56eoqWlqa2tsLS3t7u/v8LGxsnN0dHU2Njb39/j5urq' +
    '7fHx9fj4/P8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAUhAAAAAAAAVvAU6uwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAA45ppGJDDN7COTPWQJSZuAAAalJmPUpIIXH/7tWXH7GpBxgW' +
    'QtvmrVcP//83P2la1LzcWhdtNTREcMGBZA8oukVi0flMnflYjJ3S/kZEZGRkYwzpZYpjo//5kf2EY4wtHS/yyso4gQ87FMZDcrNx' +
    'aCCcPv70krc3KlaaB5RZxEcGGD4hC9YLhtpMMIQDgbb/uQraYTIxWTo5CsjAOJ15EiaMxNRUV7qiBuoQUQRemGI1FdGjRkYktGKw' +
    'u9MIEwvXYhIOn4fTyZMBjybYYEZbRfaD07KIEydk02/73+ZBhBC+99su4nTMMQJ0FsWTJk6y+YAFXdtD0QdMxCCF6esEUT2PEcwA' +
    'ING+9MQMj97jO6fh9QgHoEIDUCaD0FwQxQPEPOcnZc1XaBE1AVigePIKvfv04cj/+3LEEQMTeWbqJ5k4ygqyn0iUmBFoIYySp9Xv' +
    '4kN/Huxoe50Jk7tiAQAAgBkyacGEIPAAAIRCDk7gwgg5OiBAnsGAhCI8RHggQIEAbRo0bc980CC0bfnvhCHuc6URkYrRo5/w1QUC' +
    'gkgxc2Muf/XbgQChAxC5oyS0be9fegQIBQSIEFv/AAMwdAn/p+AAPBBEh44iDxMPAsqDKFo2mnFBCKyJ6xYhcJaW5eIVWIUkuymT' +
    'vSJE25AgSZQhveBtXtbb90K5Yt2ndITjmlMhNll0gbqBzeGsx5OzKOMlc6tZWGH05me3KNpNSugavct9ddQ59Jk9djMiYyG+EU3x' +
    'BHUGuR12+lDBiOPZbAjwtmiDI79KAgtKBI0kZlCaEIMgNiZ66zSoB1mIJXeQimjtrtlA4oiJX2RyZXJyUv/7cMQUABKNjQLHmSXK' +
    'hqsl9aC9L8GItv15AbvoECNhEhJCxA4u9G2pqaOSkFIJyZqFMbEjYTR7tprOnkEGQ66cJ7fcNm3mExW0gdpAhUxMVtkDiMiN5EUD' +
    'jDZuS68/K6FEGMqUPk7ud/dx/RrrzI1WIza20Mp2nNhj7sWF11I5aC5HEmw240iSAMJNTFP2jAB4zxoyhBDSIrvZYtxkQ1B9v9Pl' +
    'XsCorv7o3q4eacWdskOvszU370a54vj6fx9XvJiaPJJ7Vi6hPM7riJes0O3jysyxlqZNuo6LQt4uS5uavLobqPU7Mu0+n357C0D1' +
    'jkGIcc6kRi0pCsBhg/yVptkZ1WrRbz0rBuuydragUaQVM07yJVPuThHw8goe5SqORk+ep3bbLba5I0SQVQYHHAM75siJFVlmjRf/' +
    '+3LECwASaRdHrg08cmEi536zIAEZ0ABiMCmKA0IgJDuFaBIHgVk6mDpQzGqWtVrY5Wr1+93eWNHPNpDcQxpKeUUNWPQa7T+vdBzz' +
    'u4/kNww8bwNFYkqAsuqVqTyRsJWf7/egmLVzSnfppZc6nKLah1KVm6axVaMZZ46ZRnDjBNEkGRwEXzKE7YiBJ1Cwy1WM5AANEmXi' +
    'JyvbAcWed65AqaoJubnqGISwaCye8MgoXqbtzaPK4bj5BBsFyxfMy+RcmDQuGCKy8U2KiSa3ZlMXy+Xy+VjNRNrLRcHsV8jxhikQ' +
    'wgQ0D1w5MG54avK5mn/rU5xjBGfMzp8uIIrddL67rnlMh9d0UFMpzY6srFNMnzM+XDA0LnQ+b2CAAHp7vfWv/93fr//2608eegAB' +
    'IsvLy6u3VgUAbakpJf/7cMQHgBH5fU35hoAKUqlpdzCwAN0uUAxhehLMAXQf6809+HXlryzhaxLwmIkkMCXgQYwhJFSzYvD0BbAu' +
    'hJDCCXEkasay4ShoSwxTUy0VJbmBcqSmRJIPzQ3fmZefoqS61JIJm6lIHkUZ1X1UUaKbPoMnZWgpIySV9Wx5y+XGQTTQUyKZ1qF3' +
    'o7fv7v+yD+btXfX0FACAu222rYIAAgBAQFBM/UbzQNgBp+i+k24kP2XvsO5IJBPP5G3HIyEVomHEtInj2vJMJhxIdMpZPdwylBs4' +
    'Saa8n1hvLE7+QKkq/kE8QFP8EcPaA6CxqiLnOv2JKqKPZES1CXHDf7+KiOzQzHYSzUkFaxuaGQ/nFziCUs4jquPJsE9VJF7HzoG7' +
    'qXogwg9f8MjBwBNVADjttsslKQA7gw+OCRL/+3LEBwARlS1JmYYAAlqoKn8wsABhx+XxCWgvqGcNByFL0CTjRqGmv1pud/0ax2Vt' +
    'UtVAltWhEGiefHe1DnZyZWtK8dMyIE+W9MfCp3JmQPiz8+S8pnZlN7Clf+25tBp+1w7OW/trOOtLlh0dderjy/UfTOWyudxIgWsu' +
    '672w63FE0lys5uORBWugSrLI50ByJ19QAAqTpETTM5EJJJUkACa2iI6IiNIs0LiGuOZmpZHWh5uRv9KxPyPpDHEwHIkJhoN7rabA' +
    'hDegIM4+G1mhI+VCYSDWdJQlNodZeA8H87f67PrBLLdOaTTQJBo/em02fcpIGZxFBf7+mHzn/8U/2Nc0qIEeDx10T72dPfY/uZ1U' +
    'ZKJZQVFxxi6zmnwbDA4XIitbs1lAWXCTVcOf//4IENUIPw4CTBYwa//7cMQHgBHthVE5hAAKQiyq9zCQABgV49pqMOL9dVK+Eb5T' +
    'dl04L2zB/FlliymihwNAbCDCCAKNkBGhguLCKHYPSHR4CSWQHgLwjAM8U9if3bCNX5uaHDj4SJ4SCs9+5m0S08t/JDp0FRUqYQfd' +
    'PBh48Ggfi8dRVElCyrxfSh+LuOl9PmUTqPn/83tYnVf/3Ew0ejo6wApX3+9tZSBxSSABJbSTCPBeInYnKCjsqfmDaKCIHhMhgtxG' +
    '7QJFxCFgLFcGcGQdJHqgHB4wqoTherD6yNdUlgCoRQm4MhcEEDjY8BT4kuc/m5/n//jU994uTkiPc8cqtn//ccy79WyaYQ6g//9e' +
    'dXefd/9aKSKOR2V61Gc9Y9whk5ylKv////+0im4YJVZcMCBEvJbW2gW1a42kkk2klC3VGRD/+3LECYASkUVjuYeAEjQm6Se08ABk' +
    'qI4OmsM3eEL+swSjXAMYjcjfp1kUUE04uGaKrV0/iH+ehNWVW3cZ4kNOOEzbFgOg6okfD1D574hMwmE6/Nrb6E/1uig1jP8F9ieX' +
    'cLMu5tb+oet0/+dYt8QmLXvW2tYrTVaUpHj3gq2Z7Wv9c/Oo+Nf5pjPkeR97p90o+rF/A36AAuQAMA5kYPgqEOlTobkEibUPJte8' +
    'Lv3X0lsxuGVRJDvusBwmYG5wUiLcAc52EWQEuJcx6S3qmCqZrW1JfUetrQHJVd/WP9b/+df0xSntFYqy+WudeusYmxnF8bv8fHte' +
    '6typYMFhw9pa+MOEBlou2pOK6C0t9pXUe2Mbzu/x9x7339ZjqVP3OjPdc1iaAAMdRAADQBlMpoGYFUA51yMBa1cdhv/7cMQLAI5Z' +
    'P02ssQfCAytpNbYhOTCRQ/YLOHQ6WJjR8tWk8fzyFYdXKwlPuwnQsBoqH5v/FPaykrQoII0ky2/7tDXuu7ZVqM0lV7/+7mP//lYz' +
    'opalZolTZRbgo447U13+No/bTWS1facZNLbw+jeKNADcCASAFyGQgwcNJSUG14cQw8upt2HEQhhFiZxIPtR/we2WgiZdVuu23bsK' +
    'aIDKppzb4PINGsVfRRgOi4NsRe5/hX166mIuR48xXIp2Hx3z///UsNkUg+h02XCbRQ2nMNPKpWb/frv4mq5slBhw9TV3Ub3d+DUa' +
    'JXZDyh/Ie9Vf2kAYSASAAkAJWQ7GQCw4PhWdGh9YiYI0HtmilCwTkN2YAilOrjOUx6p2X4INry86OA3LBMXoKQ11dQtarDaxUhEI' +
    'ZsX/9R//+3LEIwCPUWNJrbEQwdUnKIW2GeH/x7y5KDJJ4+rrvn//+tKd0qZfa1ph63M1A9TIS7r/67blmpDSyzCCRry7QZL2hwgb' +
    '2M/SiEpJQQEF6HE1iJCD5hFphk201uiuZQ/McQYX6Niq47SkeN0aPE+lUA4Dh9EYeQXJhxP115iv+/8pDkVb+/a5zf+/Z3iNnSsf' +
    '+nafm1j53ntu5JOQxxxeI2a/3cnkDXCiCjmLlsyPuOz9lv5mMVslRMNJBX6yxqAAQAQAVGAJLC753qOUFyxp9+AydsSKMvcptIlE' +
    'dBdW0RDESfGOSo5ORmRSUPyWQwVIhBkY9kWzKcsPig0yezzql5rjFGWEplKWhpSu8z/9XQzxq3Yq0Q1zCQsJOUrFTy223N51kLGu' +
    'Q6PRsoKUOoPn2MfYelhCQ2IALP/7cMQ9gA7dX0espK8B7zEojaMWYfJUC7FIFMMOLgEmDvTXBIE5a01aXAXVBQEDu8lYYEGpvQXY' +
    '1FqxI2JnMXT1pVUBlbpJNUa2diiSa68/tRLf+iqPUWKRXLS9W1X/+RRMIQmoDjCOSd3Ixx6Ec33660YqJUzQ1BRDD2i9I0JCDMMb' +
    'd0uR3Z2ZGUXx7QANBjknANqkpRjhqGGR6TDCQDJ1fOM/Mofx5oqhcA4FLEANCMTvUJIT347ulPvSoyBFbJQjoJsgcDZTr1f+dZke' +
    'RxMxB26sRPP//7XRlTnszKijxQTEx6n+fRpGkOHBEzDyCamFRpHMSYNKpCqKHGuVw5IqCwocBMSAAlNsySS4lL26NOehorbPbD7a' +
    '1HspIo9EZjMjg+KP7IJZV/rrmARWN2JflHY3PL5yozz/+3LEVgAPLYFNTKStSfam6/WHiqqKMxzwULPPE+vEznwJrMre3efGt/eb' +
    'f97GpeFtwhQCFkUQhD2yInILe9+cwNQIn//12Wv1qcjgiq6oxmciB3KdCyIHAoBAlNkXT+gAAKhAEqKgBsoFMIroTk2C37qrtljd' +
    '5C+7qPjLcW4YioFOUC9Iywjg2BMCEMxMNLqXKRexAhjsePicfqqEs0+QMeYxdOz/texixCCuF8PFRbp3b//+qSy1e6bo5Q8fMY+d' +
    'Y849lIJMjoZdO9P9THSdokmQOZY7p6wAIJIypTKic2LiLBATQFslYoaIylgQFM2jJldOcsI5U+3zbM1hb/CnE+NWQWcsS4NA44Zr' +
    'hlrokJBKVVzQtxGRSGNHWiauDNBYXz9/nMG1ITDFevcVrLd5m11/5/zl/Dmxn//7cMRtAA79cVG1hQAKeyaqdzDwAdjlvvH64cZ9' +
    '////++relI+fbEn/tes+/fD/MSPC1bfvvb/eo+KX+rPoT6MFf3GB+xbHyn+qAHq4an6dGGow9RZI3BBpg05DGhRUDEy0wjHMZYzi' +
    'neVANCwk0Sy6AZGHhMlgbHQvkJQDxCkBXA+UR6CYgnoYMGgThUK5w0J4XMM64uUVMcBibom5uZJpKEHEFOGBfTbqT+TiD0jE8bJv' +
    '1K+RMtlpK7U0EkVoIvZ01XSqMUi8dOO5micIuRUixOF9jdFSkiLGJOmtmsbFU+XjFJ0Fom29O3+zUf/mpds9CIbEQsKYbCYjVbbc' +
    'ashVKjm1i/PyZdZiU8JAWvIQgTvCxWsxPoBAfRKgLyrYIgt5zgphMQNKIhjg5vKr5Onpym1eu6KiJrf/+3LEc4AUDYFMGZkAAlOp' +
    'LXcw8ALOllrI+j4+s0Z4+8Nka38k8fO/q6pY/n/MGFv/+PLvX/pT0xrf/rX6zvf+f74zj2puC/z6b/xeto27Wt8ettfdv8eJv7iM' +
    'CEMT36AoYJvqBgEAAEslWqjrLlzx1ncTWsz+lRkjw6595c/cZlaFMOG145thLnQkpDiUi/Q08m9mf91CZYCdUh2vD2gsFXm5oWpb' +
    'P+5wXNhjs1Y2cZ/+/PSNrdcSS0h4loexzX/+tYxg48sPV9i/YTkyPz//Oq0bfqg3P71tIEaCfYDTlP02MOnqYVIAAADSkLr4TR2K' +
    '41j0G+gzpMUk6MAXVCjEzFM3qLbS1MyY2nnooWtHMOM1slpfC0SIrKy2eGep+etSLmf/MYyUcozFZZe//qlGGgCmV0N//1Ut7v/7' +
    'cMRrABAgsVddh4AJrqdrNPMKmGvqrKjndGUYpVCbI4XJGMO7A2ZGiNVNAGB7gyJLTDNplSvGrscAYIUExkneU3T5YS665JCzR9W+' +
    'WxKGVvQREKZqhhx5gKCzOMvxe80THUYIhBTT852iIdOd/8lMUiaGJC2IfmX///7tKjmiu0Mti//eR7g5ARhoQMgGEBOAT4oCrgMo' +
    'jCaihtf96QyB0ZQAJJEOO2FRyAvA1qeZm1pxnDVGMBiT6tRbhXdNuRsqXNNwOwdgzQUapKLbyA53u1w9wnSsUjayIw0IDK3ud6TQ' +
    '/Jabxoe87v/j/5raPr2rn0tuuLa1n//////53nGfvM0hVFvFTrwmMHiZAfC4JAEOCM6eCQwf1109RUiSZ1qAUQo1mxuOtbZLyNLD' +
    'JRKGpJtxSNTdkbP/+3LEhoEOvR9OTKR0Qfscquqw8ADy2BRF3hti8iIMQNZPPhbjLJ+soSlAGcIyUg5QeZ5oKdDlw1SpI73cRUJV' +
    'K6jbjGKeK9BXR1qtyZHBlZYlFmqfYost0qy333kBjUeYjJrKKazqTr2LJq942vbfm1LGj41hXNqJcFcxOUG9azxo1c1eRYTzbC8e' +
    '2/09gK1sb7vbUx971fcSnvvFs+/tv43vN/t98Wt8XxqFa1o8DEbU027J6gcAAACC9iIFKEAbmzB62zq9d0HLJUEUREF7HBiTLY0r' +
    '5hFlkTrhyhSzjDRIyp04dellVintUHYlWc6Aojbiz7UdNq1ruGG/529Kccbl8OnqSolBU6WBo2OKgr/HgFDWnhz+dWARMZJHQUeT' +
    'nDhdzEiGbnU/paUcNhAAQw9kmPToLduyVv/7cMSegBchi1r5h4AJ3xBqZ7GAAJJoN1EjiActkNRDdqXi/ExkOSlqOjZIswtLAOER' +
    'cFo1L07G4u4/BICUoF1pJiUwsGi4pXZjUr//j1oSI1WvGt+p1I59lWxHcwhyNf2+rujqoM5nu77fS05jpMLmbox6uoXphKVTW/hJ' +
    'h//r7+amxYYFAKTclEDqxxpamKFWZRUyAhCmXvBFpdFZbJF/JvyRlLkNOTRa0LBlUgijZtBqjDlvyLtTg1t6u+yIWWPukxUIZVaQ' +
    'IgJU75/9pOo5fTu/hUU7//557k7xwjiMRXhl/nkyzDVEZKIMbLCYFmkwiNWRENo+hjP6zgwQAAIACq5DBJWMHUehQl220CpRSoZo' +
    'V8EnaxAkMtZa6wKG2XLMBI0toYTXSoTfW5FaOIW6bDLHl6nmqSD/+3DEmAEPpRdKzKRUyduj6YmUjpB41JolhP1KufN/3V3Kcm9T' +
    'tcTgjrQEwRNBFCygXIfaZCpAckalj6k44ODiLyQeGsHaRVLH7JvTjXAEkJiAsTAKHNfOjODUDThfEz+QNnNjRlA28KC9ELMhnsma' +
    'QjmdnphxQYqOPEZeJmJH4GInPhjUg1ZQxOE9AIRjzkAkfzIrC1rUztjygUkDkuYyQAwIV94uBQhaZBMwEQkCYKVhHLZgoskbQRrC' +
    'Anwas156U9ioDEgdFbpIpHXnu5fMPMzKe7dm5ZD8Pw4xOTf2/jNZ87/YjKojSZbywznZ+xY/f5dtXI9zPeW9SqvyzrOvcpLExLKS' +
    '7lbmMOVrecuyyxx/KrKL1uarZ8xrV6W5vn4awz3vuWNzWX85l/9/8f7XteTNg2bFVQEE//tyxLAAD1B/TvWMAAOKsCgHN6ABAt67' +
    '5jq1OxIzvrdfoLBUwhhqS5V/SqeoZuLuRfdjpZUJXh4x0Ob5o0HUbNK+72My2+Nax9Y+seFBbG+kc6m/QwYSiEVCABT+xDGCQGQV' +
    '+MaFSQd3AcyMKhJAVAQLhIk+ZR9rwUAojOgAFNOyo0ki5YLgJVSYkxB0jQWawJJIqUP21OknlcMrSjJEGpCyzMEYiqMukTi5AJ1G' +
    'ylyT8kYGgEVPwlPLhHclCKZIBkH3Gcyv//Ip66bKhAIgyt9fTS1Q5mdHDv/v7+3V36j+WgVvOFmU62R/wPe5Ybo2X/tqApbqAggC' +
    '3HNKDKZTAtCmi8qdT/xlhar0d34fKHoagJ0W6QLGWTu25FicPRncb4+lyUcEqXvOaln8aiWbq///55CTO573CED/+3DEk4INNHtU' +
    '/YeAAeQdqQ2UimH2//p3Ju9foxNqEYoehflkcoNopHgyENEgtbMXwnHMqdj5aIeGEhwAah8biOiOn854Ke7QCBBAIVkGUIWhZ4X6' +
    'WQy1lj6iThexFqAY028RlUneCNvunUlrClAZZIz0CFGvtvXs1x6IeeSEIa/UKYhhEL/Judlk9s+IAglDOa3IiP/+8P6U8jyI/889' +
    'CSdiTq552mZqXxyBa10TOqZ5gcTC4sD3BkNBCpaRjznL1QAIAAOAaYQSUyHkLBq5T/eAOqg050ARt+HjuvrEG+awy4tcNy0ZL0jG' +
    'wWt9u358442a/Pm0YswgsNBaLwv/nx0r7jFdUV9eqeXfyv8/zJeZlk2z/0KRtD5sooI+0sLyMjLKt8JzObkGMezP+mErXElcH/al' +
    'UEOS//tyxLQADvVpTuwYconiLimpkw5RYBawJgQkmZfRTBlJEosKdrSs06mPRaDOcRUIR4/RVLV8YYbhC6LBdG9KTosukGXexRgV' +
    'IPeq6//9Jl3h5i4Ydj2rn6qP/j+f/7/f4rjfih1M62ui9zc//FV0W7llzb2WNEc9x9Q6swrN1D3sXLvO4ufrWpYII+CQkjCiw49e' +
    'aE0YMiUyNCVGi7m8zynE3AXRFDFJgd5yuzsbIkLm7diSERAORCuEthFZDV54rsHyiKoeHryu4WxtLVKpf/fDdyldzMutlD/yy6t2' +
    'XWY+FPXSQzyOLJzYtRqSdI2s8qknkEUkmn6oi1Codg6ciESkQ9CCqNTE7YpE1W1P7TUn2fLaXamBzhhkQQGdAlYFQZmwQ4ICETTY' +
    '62ZOWGXNZG/JeElANjQFqML/+3DEzgBOjX1JLDBwydowKRj0ohhq246v1pMqtbmgVCfGWK2Kg6DU4poRh6SvJMXBQfXr/MR/8zXF' +
    'm0cPJSVsoQlholdYqLXntYs1kc0Ypxo0RmXtKTXSnp9eS5lWeKLP2cjNFURsladvaWJQW+JlUlSEoadiXegfJ+Ijy0pw37HYK2XS' +
    'yKa1b+UACABASOAZ2SoNJ2AQxioEUelWBdEeizqvBhYgiZh503tgB3G0wfuMTlire1vvcKlJevxO3nuZU1bqDEdB76n//pohFtgm' +
    '3O5fzhcJrzTfOoQp7oCTkkXb1cmhN0dVRSSQgaRJvYk9jNx0mVdIql0DVEJXVGSDHZTNrm9tPtsdbu9FY87eZ0AlQzkHDEogqshk' +
    'c5B8ag6VhzjO9NTkFUUfiMqcZ2mnMuYk0dH0aL8c//tyxOqDUYVzQCw9KRpmL+aBpCaxtxOpa77TxNMeTKox1C5KjvWSQ9NoZWYp' +
    '8/Pr3cyavMSqGopn99VNTFUt3xcTtOtLUuWPUwhMZihwenDjiiiBEGGCyKqjRUconPKoOKcaMKFJYCDhQToa5A0p8Q6u0s6DRcVH' +
    'tj2VFTqGHsLj32rVAJUAAJo2nTvHno3yVR93WDvrDjZIpGIKswLAEzXh+T08B5QMw8snFnmqp3oZRjMRPPZHK2fDrtDH3NzWz7uP' +
    '5za7+MbF7+TW2+2mfnbL7Qm73p8NAyQg99m7VFJI4kqqqkjMmmvc2aXQ2ifGyJESE646IBV2gyCVh8EWTQvJucu4mW1NZmWoUMET' +
    'eehVudJLDA0ZkQAHAIz01WWKJ7EZhEBFtVybWUCS+LuLjUh7tx9uuMxJn1P/+3DE6gJQuYc3DAzZAl4yZqGWIlA70WprsRlpGQUF' +
    'RSOOCg4TBuEp1t7bjaRkjFPO0+f//Wrv83K5JtyZzHzvms0tzqdtZu6nlHlBOAIkOaqo4kmRRtuSg66Rry6JJ60kUqRRIRS5aTUJ' +
    'rEQqkFkSbKs1TPiZEn7deLkV539qAgAEgFQMGyGIIaafzcZtZuAUdmCwYkeHBwHAxItuDc3udBSk7UxC2IwDBJ2Vpwl7LBAczQXz' +
    'TSSVQtwj0SVVsfhgiHpIrzQP9MJ1aRjO1P4FYDe+dM5yKIyG12Qdv8ezMusyLUhgOcgS/f/7M9ttqh47fTkPZ2+d+d/23K3/vvz3' +
    '9iysdL4klYMFAOoedVSSBmMOPJM70AFVCwJvOxmL7yfrJhh8eAoMmHEyaZIhioYhYEIoKarCNaiL//tyxO0AUoGJNQwZM8Itq+Wh' +
    'gya5qyhU0QTGcNFVYAMEBGhdTR2HTbu0EWrzta1k+z7uo6y7YMk7uvpdlbatRwJDbK2r2LjrHVZ/uKqEPCYBRQTTQpsCouJVmvH7' +
    '6////qXjkvJWCJMlp9fK3xuv6//8spbUMNpoRH0KFI0S8igiVUehg0DxIREmZ19o+07VAArEgAtxwqhB5UsYrxj0efpiIh6jKao4' +
    'pILRbrEm1jaCKrSiKrqYpQQrHpD6NT//1upRUT2F7XqozScvdwLoXN/r/UvutS2m9a0JpOGHMyXp+k61JKhVHWwARXMGUTw5q1gz' +
    'MiNtM6kLM2AAxjB5JiMTsCEwdgRzC7E2MHIO4wWwCB4DUIAGGQB0mUL3VcbGZr02NemyrY1ostFKgaEnazWEVJLXygOSPNT/+3DE' +
    '74MS3TUezjzNwnUoZEnMJTjFggYF6gxzeOu12pJ5Kyl3HvUBaImMquhqgNTcXFPzSzhuzexlLech8snu+D6y37nzyRn3LxWiPtNE' +
    'YCKZjFMZla8y7ZE5EXqdtY/M263fr5sPe5LeGOIQIEvxiAFCxaDGlRJmY2o6VwSWMpUBQYGGqGmqUhGKE5GA7JHFApGKRFmDIwoT' +
    'x4dQUD4MAFusTdvr0RicPEkP0V0O4y+JcbBMBAsHd4IrDgFCheOYHwodK5cAAChOJZmJBYYWGEJLLaYSwbn9rHFf6tm+mlOv/f1J' +
    'f+9ptV96F/+puTubNY2M8MxGcQ8T+ABMZ4B7i7lvzt08P+9rpJ/v9/30eAIRGiSQAAAGBACAAAAY0NJnIGmkUcawJxrxmkYsMCgt' +
    'BKYQCo0ITBAI//tyxOcCCwyDK03lIxL0sKDZ7Bm5cUAg8wWAy1JgYQxB4zICMAAEgJDOJSIUJ1l50AyOpkG1HcnUcwMghIQ0AwLK' +
    'jBEN2aNv40d1z3pOuUIXcRTQ0AxW436lg0IQNGwV7yqQvVChEdY88uRFRVVWxnTXpS12WrCLUeCRtOYooG/0gRMLQL0dVsTlP9g7' +
    'KmsV7YmJlEdpbOGuQ4u9ib9u47k43Bp7hMhd2RZzMRTLehqZUEKAaFTdl81G43bt09vVzDPPCgf7HlF9rP7q7IdnJh/5bL5Zcxs9' +
    'wwwzz7zn4c//x53HLLLPHnfx/5fOdy/Pt/nbfSIAt3RQAAEBXwaB1NzSxft7HFk772ZB8MwzTzEasNRz8F+ZmftM7MW70njel7MG' +
    'hBVPDkWHSqOc2ZTQtp0J2KatuOdl37X/+3DE7oAR1N0WtdYADCUyZXc5kAFaMXvnLUt2wc1Qzb+LrLFi8styuPh0uw7CX5ZYO15+' +
    'hesBolAehF8/uvgWIbCmavt36dSLVx4nWCKcHB8PA6IZnunhfQ3k52tYRav+CKMnxq0m59uXo3GzhDjQ7djb138o5Fqvtx4GbzVQ' +
    '0GgAD1R4rDXI45TcHWfZlA7iEXkI0NoiEteiXnrdLzM3jnK/bb4h0v4Cql0Ik2ID9MrcPKE7lOO/18zIyzynCEKq5ZvecMkyA9jB' +
    'IPihS7IyrQrDEZxxckE7CLJ9duGoKzfdvU3J5WZO507rEIlDBg+F8/wwBF6o5q2MrgRMqZlIEAADhC1n+diWOk7lWpD3YmlYPFON' +
    'xlMdo3o2sSop/elfas29NqniUN0QWmZdMnvvdZEyYtr3oLxx//tyxLSAFV2PRb2GAAn/pGm5hiU4vVnb1zZ7Nn8odXO1hweRKISe' +
    'uHQyLx0qHjOWiWB9HCIZHOUE7NztGZsrTi6ViBlKOHAlE3SPAz091+6ebad7sRRk+Zm4ZUtJ9h+cZhkwPf/z9/+k7vVVTucwcALQ' +
    'Mx8dTYuzLSmE8sq4vKuZXs8SGvQ3j+F/6y1i1vHhdX0fmUinF5CRjYWlMm2RytWmxeMbc/sv/fRVjE7I46iVHBkxq7JKMNIJj44D' +
    'sBRJqKbI1NRLGb1o6yGCAMHxs0eZx5Vrt3KXGYGnwCTndxZLXNGj0NWuqhZpqpdkMAABbiYkiJwImyoQZJrKWqOURurMFyVsCkdl' +
    '8vzvGcWrS930KCvPj/MR+PBM6QA3cjzS6HYzURGG1cxi4kknxjK8zECClFlRSDaFgkX/+3DEsYDSLStPx7DVifylKnj0lyBQCNdk' +
    'nJgSG0CgnQxEBZlpH5RTD8noW4oWXAjFXV3QEYv01HNBQDRQyUGESZ9g4qmX0t+oTe6qZZTAKGSYu7sbasJQjCWKRPH+8NB4X9jW' +
    'Iuo7dGjxZdUivL3jR8YiZYnx5sQfKWRBoZRSWBbwSZadowMsRVszf8T8IQSjeyTI3QjolIOT0QBRmYSIh8fKlgsLMwiR2TpwVmko' +
    '3j3ygKYdtjc9RAYkAGAgfWKKNrIqGs2krh64dSO0JvoBVnqKdQAAAtL8hlk5IJSCmbvNArRZ0EyCOBIJ4muIrudNF8z8eMoz/pEN' +
    '4qDYbCcUz11CwRsW6bKlZe6uhaaj6vJxry8GsyPjJP7r67mjpcUExCdZSLk00Igs+ZQatVSYNILQ7svFKUGZ//tyxLsAkLkVUcek' +
    'eQIXIOp49I8gxitUJ00kUAiS7FSiESq/MmKU1gBIsuzCAAMwKwvwAgBRQSABQjTYWKLnaWJY0B5wnn9zqFunSz8stlcCcRtYVCS8' +
    'OIHSaMGFKvSTf/NuSMNhrYzXmNsqeq36/NmSO5qI4UU89MhTDkEZCgcJx3kzUlnJW3K8dHu1/nHbv37/veZzO2vPipj4qoFJQE8d' +
    'EIwrJNMFRli6AEWSaAAAABjwhR9b5nkt6bZrXjnPpEIGqOQ6mUzWd+hbRZDBAQErhAI1h8hOCo7EYP7iG4I62K6ShwtfLB5DDzJT' +
    'Zoe9MfWfZ3yV8/7fvLlRVLIIzPgu6mgoMeRHYss7pZzvJmJZTW58vN20Pm7+/+7vf7sYUxgAIJS+Xxe1cdFGvutAIGeAQBMsGct+' +
    'Jiv/+3DEx4CPnRFVzDErggqn6j2GGXD2YaCoQ5RiEIhqQN2g172lhBIKbMAhI9LCSspwyrV3KsdsOI7qyx4FVheFnY2ckJ1FlSr1' +
    '4k0G9RlGcyJ/erBiH6e+4pLQqGFUGHoJECXJWB9GWKCgxUno5ZLV6bTaqWZB8laZeYhHxeJ4uC5AfUBAUlBzHvrtDLI8AXdF9QAA' +
    'eaKsjRjDgTAGioaCj5bkLjruVoSPYAglVTUYgAuSmiySmQUz6bHX1kMbBbL2CcbFpQH54U34lyXzwViOQm2n0D+amkhsNj/1D/Hb' +
    '/VI3FVq1mbaBQGSUklRuqOQ1MlbHN9dcLUkSJIaRB8NvQgDCiGhSOGQ36p1pw+Mb9ogAEAZuCFIiYEPa4AEi0MwVHZN8xLRaYAXZ' +
    'QBQBnDefECjE9lZG5VL0//tyxNmAkGkrT6yw0oIgoOmVl6YauI6mZFg8X0ZXotqLaeM8lnLFWqe6pKRHTvFFG21skkNreR/vIAwE' +
    'olgHL2Yyzqw+KwEBBQgEAiPqAVVBUpBdnVQed1mVWBlJh7r1Y3isMK2UgITZBjpgShhzw1GJVgafV2bVcUKKaO0KAAAAMoRRYJvA' +
    'UaQyHAowJFYUi0B5nj+UFRoaZ1S2ohksRNlVAHC7I5aOYuh7oQ4B0HWGkXAKkqRbE4m5FShrPJCaYrQwoCrSlzFKBuM+eHBJK1H2' +
    'vnJeFWHBdYc4zIpYmvun+GKp3Ztp5z7NEiWZ6OJEiSWUdW1j/yB9U99LcNMPpctSWseOBAbNlU8gaGh1EoT7plgqxkDARW6FVrDs' +
    'swCIUeMqSzQQ0FBBoIWYQOiwxATzU0HEASrCFQn/+3DE5gIPxOdOTLDRAkUvqV2XjbgFCa6E3FF24voz5/KCH4esNdgZpz1RcLCQ' +
    'heRQuk2SgJhVQFjpCmDrRFEZbjnytsV1dd3KhgceQVHXOXoRf/+1HVo5R4kOBRcNOLkQ6ql9b2RrnYOOLq5yojK7qiRFTIUYVXs6' +
    'MMQapQQsn0D4agAgFwQuqk8IEHIavGHqSYJm4aJXZk5aPiQ4EG1JhkAcAhUKAA8LhYxIRUEA4KP1iiQw+y/4ZSrC3uR0HA5mWQUX' +
    'hKS5D/WS+KxP6VEGrMR4VAEApC3nXKd/7OoEUqJtPfbepGqDAe0jY1/pBAU5iHOujslrdP69HfRWAjgIsGAN1Ksd5+FJpC6iPL7/' +
    'vQw7X9g7AAn+3ulQpO0t2ReFIQsKVYgiOjEXsLws0JhuU4rc408cqkgl//twxPADkokBPG280YJWLigNtJbRXfXU1N0pQQuMqa6F' +
    'rPio4vEPCEoan5QYoGNTwTiEYHe27hASuYQ50vro7qRDql0eSuy83K5SHhhIDLiAy0gAlvBJ3YzcCKRIGTb5NBSeTQAVahCySbcA' +
    'kt6Ng4XoAEMGFmoYcGSQY8/AAWWEIAcwMgNHPDbhcztFNQIAQHjwECgN1Yo27zu64UharStwn2Z2FZndfCljdBAjX17vQlm+i9U7' +
    'hCEvG7zEkiZRRSWMVHFh21EZ7e6qKmIGYd8/2YRjixM92RTFIpCYxf8tn2cj3jbPRcO4bpvDxCdmNbu7d/uZjVLsznueVB7mUewu' +
    'wLm6SxLixgvcgcAvDFQCtNTMKthGBlKhvZhlDVAWRUNMaYazRacRoj9q3oeIcANzQORAVGAAcP/7csTtAxJBATpNvFNJyqFpzYSK' +
    'ICwgEQAGgHZKY4SbIcYEyTZFlEVLhalY4alEd5Jj0RchBPAowtZeLxcSmpukgTDr9dd9OzOtlspdZ6vqZF0kE0FGZ1BTrZbuzLXT' +
    'q/zhcNS+V2NE0EFm9BX10GWgzprUgtaK3oU6BmYKWeUbpsmggy03MC4owRM3AR49AIAADidpSAKbBFE264yzAJcmnGBVqbpCb8aD' +
    '0K2jiPgoHTDAgyLr0EpQNCi07UFzq5FhkJoPBNktV5COUJOipgYxZthOQseAmIKhXqX1CAS0qPIQQBm1L2rw/XfuHUvVBe2lMhQF' +
    'JxQ5nblxjfKHTdpbcvtJjKdE/hYlLz2b9JLO1KSUZz9yRxCWQ7Bb6u81q28ueuZ97hSUmNnHW6anxrUuWdaMwZMQtiEv//twxP0D' +
    'FXltOk2M3IqMMKjKszABuUkXt/3fZRhH5M9sCRGvb1rOs2ZBZBKpSp5/o1L4ch1nWcsq08spMMKSx3m+dijWIs/VPWmr26a7dxrV' +
    'k9VouZJJRJ52ls3KsSp5Vd////+oAAHBAAAYiwQAAJACQwV/Mo2NEDGqZnnIAJoqHEOmAEmOYA6WPK0hyJUjaCi6b6ABI9IqUhYb' +
    'bJhs0C4brSkqn/f5n690MAQwFAAWnOcJG0wALcGlpmYWvalajcDtzflAK0pTJuiXa/S7JMNI+WQxEqONMuptzNBDy6OdxmM5SsRi' +
    'EViDsYNer07QLNx9qSrGpNGZVQ35h+LeViNuW/XKXH8bvdVs6K/NRGXP9S22UKAMsafbz5/yt/9Rangqmnt2aXHkdXYivNvbI5+U' +
    'R+ZkkjZw1//7csTngB95mUT5rIADwDDo6zWAAR+JVKLH59ww5n8GSGl3zn/jvWX/8lj8Yjd/gf2pAAAxVKuwIIHA0NAQFYMEXNGV' +
    'CiBjZjwppCZANRECBACEkwNA80UZhYyGZGzcBPjIoXkn+1YCFLtWagemIjkz1hDLkkH+fBIsQhvXEkqVsFzobWWgU4qKimD+J1qb' +
    'tZguBJYu5IlfTorxZcl+sJDkWgxVJ3sf/Vtkn9/K9KH3Z7J1YJRSbtrRf2mh59u6idqexzn8LebvwXanX3xxxylUNVaV9cubu00O' +
    'TsjhyBLUXYg1ycu3bcYhx9mtOV+6uqam52Etnbyxu32WS+jkDOIosR1GXxuX0mGFP3vMIJmqaV0eOu//7//h+nsYXJgACACIWALl' +
    'EIGBEJUyCBEjQNNmMdyKHzNtD3Ri//twxIQAHXmFTbmsgAu5MOl/M6ABEiWMFJOg0wShCFGQ654UbbkKih7UWPIvjwJvCQAc88Zo' +
    '8QEDHD1Dizoc8QDy+XGAAmWQp5uFAJjAMrp4aCwSBQAEQUQgAIFZb+23FmlMmCveuhyFb16Jrz2FPIla2dWrl2ozev/4bo6R5HF7' +
    'UsSqOMvUxep1qbK5dl+dJK7uO4pCIAl9PEqstq3LUplUujW6Snoa0sqV6kXcOFRik5u5yV27t52pmls3L/OSqGpDfuV8Ncp87EXr' +
    'zlTO/l//+v/3e7Vpcsu7/n95z3/nb9Ja3LsAACAkbTQNIhDJ1jSiUsJkoNhfAdoE/MgE1w549JFJdacCB6TawKNlAgAREbm/rovw' +
    'wsma791kkokbOnIdxwVBBCll0ssomw5LIeVsjZbBrMILmP/7csQpABqlg1G5jAAKTLCsPx6AAbIeF+WIxJ23yjcQf5rj+u5e/D2S' +
    'xnn/jOw5/7zzmH2synCtelUPztS1f1WnKedl8ou77LJ2pUsYfjZylNn/ma1inobUspKvbD+SbKjzpK3ZyMZbltLhjvGzcl09Akvs' +
    '/Y7hbr3KS1he1rXOYf3L/gmml0ZvWr2OXMd8y3ZcSrfLaHoNAAIBS7IqEaEIspOe5tpLel4RgnxYg+yiAUj9NOMjHZoB8F+DCSaC' +
    'CMPwiD4F5RIdCMcLByZs4gCwNg/KBraCAAgKILiUUOB1KNJFjMXD8Pn/w6GX9hcdfPUDLfodT+y9mUlXEfVRFRZMSsWNl/e+DIKK' +
    '6r+aFkL7+L2iTzP4rzGu1n/+/DkwQxAJ05+vyGIMs9/VlQAE7ty5KQYXZZfCmVHE//twxAcAEil/W7mFgAomqCjzsvABiErEEzXS' +
    'wUiW+1I11xYIafDLKZYorbd0FFR5aPBMNlSkqHa40Gw1IFfH2Fhvt8LooDuG46NxDGiaJeCWbvPm47ydfTjRf96JPf7IlGK2thp+' +
    'YqrNnjve75ltImqn/T52f8Vsi6JSrWy2JNUFXOq+2c26n/VbGGu1rufn/73sv///OwhAABgAABICskDGif5gSidxed32NtNXw40t' +
    'ac5EatV4aiE5iGrAmaqSatFx5LPHzOqVepixEWaT5ijta1AWlxGXoSRqhs6cfIrs+5Pbdv//a17VtrXz6Wha3PjePb4//3j4+N/e' +
    'N4rmLJaS1tb1LhukfNzuFD2+xG1vVdf4+dVrXNsbk1uaKFW79LICAAAIAjvGEeA/EaawD1RkAysSsEOu9P/7csQLgJFxXUDtDNyC' +
    'Wiun5behuIGtX3nj7zTN9njcGwUUEbj24KykupLcm5JbfC29LxtNh8aDtyfyAp+ZfN6LT4WJdRQxPNEvv1ZaPnIcY/lw5+X7Z8Lu' +
    'COPsg8Pd+ZmZtx0FhoYhVaND4a8mfhIuS9e21u3//b/Hw3KhoPw297vjt9tTuCn+oAiAECXMYFLGriQI9AIHAlGHhgwUX9HSihDu' +
    '8bKYrGLSJAWamGan1g/3i7gsUNVQ1rm2YCkJGeQ1TTALi3J+EpiULZPqq90vuKKc3JWl1VigdmlldajjO//rm6cbEwh9SRavU6cS' +
    'bKZ2eMbHjLtS1abVxRSBwoLh4EI0RBcWg144S6nj1L5z0fNEPqy5qve5ofBMT08vFAAMAABAmNEGQKARraEUZJjaWGApiANCy7sV' +
    '//twxA0Cj/ULPy28Tco5IeWJ3CE4h2C2mOmsItqMpCChZ1iC8ix3rphgvZ5NHcwnYdpchPlC9dp1XXbVbFz7WrBityHR2V7EYXF9' +
    'sv/tMxHe4hXU1U6+WiacuYuhjOUoYUZwEB5ZBX+DeCuCuJXQkwVib4Kb4Ud///BoOCABjF+TDTYQTGfWTMoTTIwFAERQCJswEAkw' +
    'zBghAkMvFeKUpfkEBRRPGwOUOUEGbZXaUKkWFtJiqvWjq3LCLnVMhak8PREQQw5fJaKVTJoZZ6p6aKXsiV1GDjmDiyxk/RJRRbjh' +
    'EUITjxh6GiJI7E/M1rZaxlpX////xd8VNsKqdnTxKAZYuMdDiFtvHwIARAN4A0VA0kc0Im4ABjYQagNBUOLXlQPay/MAyGneNmSt' +
    'hc8AlAqYgZELhLmRKP/7csQYABBBUzj1toADDrFoKzTwAztLB2mo7kzcwIw/jgJFgV4do0mpEYnGTJMiipTKd1WdSSjxgfX/VWyD' +
    'KTmDmbHKv3pLazp6vv/atk7KddW6DLUqmxq63UpbLSQUtklopomy0TACDoCoSYuCMOJJAEKZzMGjMQjxDzKxAANNYqIhxMIcgDDH' +
    'Blhh0Ci4hBp6xol6qu3k5VQaBAkCZCFqQRsFwVUc4F2xsBbEOFqRKLOBVmquNSp8FMN0cxOAzVec6FtCf2r1u0KZW7Z2FzVEdQME' +
    'SROJdATOaoa3OysXCHMNLOBpoe5smb2g21jd5NOEZiY6VOA+WFGVdMjY6VkR5843bG9bpa+bX3EvC1fMejZuPK8klw3/////////' +
    '//////+P7x/PTQzqADw/+1u+s/5AJCAQDIbx//twxAeAEilvXbj0gAnuq+q3noADa3TtPFYmXA5DlZ8IaZzCk4KgJxOCTSCbeEf1' +
    'iC5IbAwSEq7TRnGF9kmhkTbtZu+Vlf6lcf/6q///P54ecaRt1K53JmMvyDHTn4ZDzk2oiRHrpubM+xIUMTQk+7FthGkwHxSURltU' +
    'LEszjTkqhCX171ED4QRz3//kRyad7snHN/dqXMEJ2tNIxgAA6D/QBBj6kUpKkuWpfUpETpd3yughlD5OUPCphRRhvzZGjI1Tm6fD' +
    'C0fcYzsMWZd///zpzRiHNQ7abi52viCZM77Nkoo0VcOoGDLEM0kkckCAcIyB6Kshqqs1XcH2aJVFZaaJVZSYGmmz9DVuDVbXolmI' +
    'e/cASbKIAdAAAzAMizoKPjLN2Gt++rttbh50ZQ4deV0JwEHN5aBWC//7csQTAA/RQUu1gwAK8zMo9zMQAhxa93v2pq0x85SoJYVa' +
    'Of/9twk0bn//9b/603wKCpZI1sqkuUaNaTgq0W9a2moilgqM6XiRuG4dLcFGgw9/JGenuvE4241VZKsynIoYo0KiuOO/KE/7e/ew' +
    'AAU3I0k5Nc5ACCQCQhFUcaC71KiAgFJkReWGYC0eNhoUHeNgk0wMLQgMg2E6BdISmF8gbBw7h1Ct3CyhAdw1xQQN5wuSMqTQY1Ie' +
    'RUdQEaK2H2XhkhZo5I4zxcZET0LmICLcQQmSI1rMWkmgpAig8Fsi49mlyGk6yLWv01mpsgkynSW1dLTdPVWtJbOktBZdIqsul23p' +
    'upreUTxXJ4dJoTKBukpaSVaKNFFT+2//l8xNS8kXjNJFMmjpoYqVSab/s0cluYrbbbYbEhRa//twxAeAEiV1Y7j1gBINKqj/npAB' +
    'riJw4xonDtQuA/I6HmGMYXRXN5xhNJZ8eTZeCuVSGPPVWYWRCRgvIoCWrZT//n7QYx7Em7Pt016k7jj/00z0qqecNCegcReyq/+y' +
    'UanjJ42DoJn/Nbn/NdR12Si2CDH8d5GPnEx42ultRcQ63vt/39f4IgI46ypJAdhsmbnDhwTTtQAAGsM4FVmAAA9GSqhXYpLSwo0/' +
    'VExbhTOcr1tRS5L7QoWauESL1dX//UY7OOZ4+Uffr3dLPnl///1/9Xjdoi7pEuRzvni/Xj0uQLXTUsTs2VNF2gbiypZ4meVQTVMt' +
    'COIdOyItpVmDWy2KBZCStG1ZVJpl0m4uVaPxjckSps2+Mc18iiAnZIlFUAACXwFQQ4lhJlygisM925myjlhjZmFDh//7csQPAA7x' +
    'W0u09YAS7CinNzTwAvVHQG4eCDNkVB/JRYqPrWnD//BobqWa3BPZMmv/89G5+f////2onUalp3pltrhh5u5sO/bH+5vxah521rXO' +
    'd2228PbHxxzVue2pfU07dLfqYmprVBVTyD9RkAAFKEoBJu2tsgkIAgAyJA0zYKFAGhRRISIYchap4CBTNfCP9cWBwKXQL0n2RgvJ' +
    'nHGMGELA9MwuMgwAEx40vwcBeIb4dKtkPgmCGFMUqFmsYo9BdzsRIbSaP9PuC6OBOQYMqsRB4z1+DSV7u9PdNG+MdPJOJ259vWdY' +
    'eQK4121dMcWNEcXavzr//G86hucVj8jyI/kQhxUyhdVxSPWrFrwvb/q9X5ThbFBPTHvu8woDwHOBKE9vmDJAPpoEJOSJJtWTWySS' +
    'RtpgI81C//twxAgAEbE/Vbj2ABIKsGl3sLABCpHiQs3zuczJhAY0Ce6OnbTnLmvXsnpweGNaQb7j7F3QFrcz/1G4Yau48ZjpMrow' +
    '/Jg+nz1JmZp0zNU5Fg2BnbLrbWt38nZ4qJIywtMlszM/bZ3pnpmm+etVhYO3z1NtYutatazPz/zP53SPRDKh0fiRQ+OSqVP/+SFm' +
    'aTjwCA/AbXLGQrmCkIgr3RsXahWwpkjkNxhZdyBnkgmB2uJGhLHUNgjjWZAsAoCPJcCCSyESVd8NXLUUXsdT4mrujtPpVjVpPVf/' +
    '/ex/1dXV/Hzxwv//f898XNOdPxxPPf8bv/b/e6/dKSG2OHnF7p3dW10Sucth86eSbWu10xVou/leU1VK2RByAQE+n6hQSBLUKDAJ' +
    'MROgUFQfKCqSERiXPu+j8NcVUf/7cMQRgw7hW0xssFMJyKVpjZSKYdgtZDUZoiWQc7Z/f2/rw7F4dn8awt3ZtlJueS0aXXGIFOP3' +
    '+p5DnVXsiBjsRm6WSqr7rf7quvdf3kSVyEIzTnOISrnWvTKUvlusSQbXXr9+dX+BmkGZYHMQyhGcOZVcWUQRmvkXWRua3CHpuSly' +
    'rDbQOqRYcFBM+d94pGFtZlh9SdLr1Pjq8kO6gNwTOXLRCtAnAZI0RIo///UpStqUvuv6zcpSlK+a5Fp//SbdHDOYinDEHCFgxmmz' +
    '67P57TVXzynav80zTaoCAAKTBk0ds6F2J0ngORFEEMaGcGqrLKQWl0BTNWaU6bjSMTHiylIMFxMMl9ILpX1VzQcBzIwNyqSi0izV' +
    'R2UqWWoiBRIYmv5B4mfb+c4fFzuEGJAwCAIBBJ8eAkn/+3LELoAO1LU87TCwwfwwa3Tymm/+AAQBAEGVBwEAfA6SY4EAx+tePQiM' +
    'xSl0YAQnIUgUU0VOOgzweB2uKaZ1FCaOo15hTkc/HEfKriN9ociijzorDXFxQIioicUL6fIVWW3/LD4xn00JW2lSlGO05+o1t7PU' +
    '97i6c7ksGg+Y75POdb92m62mdJu/7rzwTOWq1GlkAVO2m1lYsyIRP5A1ZAyatpuDc0y3xUSon+0CABaPKTQwsGC5GOAwkWYAiQgI' +
    'QExiEFdd59O03kOODImmAwYQDIoqZIBIPnCm2tqcF5YSVIfCAFzAUgUQRrujV6WW4qJGHCguHyEXougEFiq98zRAXEVf6UT2s/mo' +
    'unp33Z7tO6EIs56vdsqtSyOX/ioqKqIWR9rxjkRhy6aYMiAHtQMDQUGphMUM+f/7cMRGA49VWUDNsLKB0SUojaYWUCVJBjQmVRiW' +
    'wHJHtd4kFIaIYohKIv0/K06ZbU5EbF5XCKGQzEI/YYjlel3hJDDwDKwk5v6iRkdvmMZRYg16+ZNNSzP1Wn//3MlDOpWaKipx4MEz' +
    'hx9MpaZQC944q1RqOIoPWAgZABBsjtl6UaqBOlgDDY+rGp+ETbW1M4HgrKJv+PQfTcKcOeMOX0ji0kEGppGZsZplJAlCULiH/QLh' +
    'gXDRv6CmpF00cwat021rPl8xUiYHFLqQQr1NWm3TT96030E9SH1KUyN0iULyRmXXPpzNNJTIIOtBSK3dTHg8EFoue2og4L09oEEA' +
    'AEHRafshLJdhpowYxNKyFmhmoiTBkk4EAGZDgVqPCCEqBkbWzegzAAC4DckxGmAEBOVJFewdKgMjJF3/+3LEYIAQbVdTVYaAE7Sw' +
    'qKs1kAGZUqIwMpN0Rv4JdmXjQq5IEctf0MSGNoBVD5WFQktCzSLbSLrqvfFf5Ty1/ovnX/SwjH5Zd+onq82FfHG9AM/GZND7vu2y' +
    'F2nTjM7DVWmnsf+lp6a9hckFPTcl0OO211rzNGKMHpO01N3cSmqOl+9fpL0Xt57z6upkrT2XLlgJ7nEi8Vl1XCrV5LbNyXa5r+//' +
    '7z/n9//V49sakECyeWVPibSWvSGdk9NnauZfCBg6WkkUwoAAACwjUDnhqJwiOmlZgA2AhhnDghGFUkiaJHjpEhJSagiOggdbLjiJ' +
    'JdJIaXaABT8F1zyiGhUrzWRgpN1JJmzjva4bbx99ZMgljHY/1tYvUjbgNQldWXRhfk/UvzTeP3hjnuA4G5yNY0d6pSTlT6fv8//7' +
    'cMQ6gByRmUB5rIACgDCrKzCwAisUuWst6moxTuHPXJmFyyvPv46b9tLh53LkuppVfiNeW4SWL9iUORh1ncjD/RSbZa15vHsldufm' +
    'buFq19Bctb3t9LMMO09rE3RWO48HUEXr5c5v8/z33v/Ke81/7/8e//+wR54Ys9vdsYYWn8s0ksp+FWWqTklcaSRKaAHASsG5DDED' +
    'ESzAEKjAIBTKRipWbUcgd50J4MyUalIJwWAWBNaXkk+CwcaRTYdKx8rdRKMCWoW1DLJp26zkZ9pCsSs6lLYZb7hA+0lFTaj9AvPH' +
    'HvtJp2JarF/BsUnUjlvafhA0OJOfGkrVucbIwiVLopG3sembnT/DPhpqSUjZznG0t///j6fBw/G/3vvzZrTWC2AaAQBgR1ttlqZA' +
    'ADSHBlKxnwYdS0H/+3LECgASsW1NWYWACkqw6ecw0AHLVheliqmLwPs02abk/qnEIDEaSgSmRCDvAnOF4gjxS8lqAnEQ6gSB/Hab' +
    'H3JEgy1sEV6KLTZ6JmSHzSWpGpbvq49jT72qnmoxy11y3vqXvchTPk4ZlRudajXL2RFvuuoNDm//tMdxeQhq7j7l5xjP/Z5Mrf/G' +
    'zbqlpqw856l3NKDwAAAAPm/ywAEwbgOkj66wFUpcjOydhsCOmyJnEAurPpg0wxgrTxaLEcgbBUNgxxCnBJAATFAeTCDEYpFw0ErG' +
    'tIphcD6pJGI8Fu6QsTAyYnK/dVo41L179dBVq1rZGpJzFSR1BFn11MpDWfSMjEyNzy1JGRuXd9DQLh5ldFFmcurZkVqU60VJev//' +
    '9JzU3PomXO3VEmq7CLSsiyhrGGYJqFQL5v/7cMQIABGhaUgZiQACUzCqdx6wAcLc/xLbYV0qAmBkJ5FbkCIeGLgxiQgBxkFEGALW' +
    'DY0RxsblygQwmB2EWUQ4MvH3UnHomi4T5uXSZLro/k/TdpM0v/d/b6SV1sjN3sXJFyHmxUK5miiitReQNloUi+ZrT9mMkCYLBPld' +
    'NRgoyMmZdbNbX/9FI0Yvm47liTQVACJACJAGj1m01qBIDAC+RiyPRGSqXTZeCYH4bhYH4xEYnkUUlA8AiE0oJY7bIQPg6AHQD0tH' +
    'Ys4PA0EAA8KyUkNw3EOeVlo7Qdnh1ktGSa1Xqfs8O+zlsNdrfQg5fD0IZspdR0xG9zYmJRh/9S85L7rdd8PdzbaNUmtfXUM9lR/c' +
    'ww1fHaDv//4n6hjyZXX//EQbOCkAQnVeBkxty/bzRlINlDGEyhj/+3LECQASUW1RuPeAAlMm6Tcw8ACqGIh07wqIi6BvnEP0Q5FK' +
    'lIMgQYJDJAes7meZ9qCRodZxXbHk5M21tmkmv7sDDZXRWCNauJ4ma+rm5RY9oPv9/OPveLZ3JN7V3TFdYtauP/XXxS97Mj9/A17W' +
    'rX71X/OdWtev/+GCDh3re///a2f//rf1r////x9ujrc1BDr86WbcbZEBQEBjkkkhTbYILGRgwjYAkiCIOEW6KDIFDJodcxHpkACG' +
    'mI6sqQomBhEHVatEmL7BAIB1KVdOV1tyokmKRzQi+6wFqJeuE8u4EWM3Rn2/jXx+qK+9f/v//dvv0xXX1////q8OP/XN8evrLNqf' +
    'Xfx/m2Kalfx4jp+4ap9Pe2yJ6EyzvXtNX98xqEziZT5I6HWlVQABAQNCjIwIAAAQQtRehv/7cMQHgBJJi0NY+QAB8CxoK57QAdI0' +
    'AmFnOVPM8qQLpEQpmchFyxECIsW1hiYMajrEYk4fImmLKBUxKA9GRPFpRqcci7lUUuTqlPIIXzdkyPIwsl0yW7K6CdCTJOmzIv//' +
    'stTrOGtklmVJ1929E2LhQLJXUdSSZ5kkijXev/LhZTc0Ny+YMgmtJJNTof+r/8wMjNRNGpvk5VQAABkACbAboeWBaFqodjebhiq8' +
    '508UB2OalHIkTy8SB4hjgBVEMKMKmMcwPHjas3SLjHTMxNTJKm6CDJstPQQd2Te1b/WugymprofTUhf/dS3UpSadj7oKVPoJMxxF' +
    'J1rW9WnsnZl+ve+1VN0C4iXygdHufMC4RHdfudVLwAAHwBTC9LicZzD9ikAHB3AnZjn0OlSEgqhjArznLRC1oLT/+3LEEgEOpWE9' +
    'J4zZQb+r56j0jpEaAH40i3pNkmjVcJNMMZofn/O6LBdsd8UhU5vmRO0vcjn84T0qf/S///7lrZDDqMglbKL5ApMnbTyrwrS8R9lb' +
    '+7fWfP81neIDpLOwtwgbN8sNCAW4QVKHcYQda4IS1mQ1F4jmmdCoJWpS2NZoJdpRjeXtUDgEnJS2pdGGRXzyaZNkbkOLoxW+Hbi7' +
    'PcEiwxBzJvl0R1efN5jPCFES5lSv//9vsxPqsUv58+37/9Im9Svw4XdV4fcquxrRLCqzo/vZoAAoBCo3BYkr98nDYEibEGFEuY0o' +
    'DeHUwkCT7eX5JqxBDlPATor1Y7O9UJ5/AesEm3r6uoTknRS7VSq6NSYwv/+ZVjL2cm7KQErf/S2b//1S7OTN9h7uau5oEJB8jrqe' +
    'hcy8yf/7cMQyAQ6RRS7MPGnJ3qal2PCbkLOnthjHLBsFElvyT7H+j/2BgIgAL0kgDsISaBTnibp+pc8araBLozDwTbbHWG2Gzilh' +
    'XhMAvENP9PQGfSHzw7ZpJh4ySYxnGKahs9X8eSCh7tsQxVwNXkAx/jJIZIYCAEGo4PynmeY5Sa3tIpNKgYgep+z3h+lZuJNkv7T1' +
    'AawPj02S6FM0VOUqsssaQCLcrDZI4ocgiTSPJwQQKNPTp8wq+5cK/2PGX+97Gdn8okPPkuDoxcvgHJ90iAvosheWLNbavf5KiJev' +
    'usUk87V0cLhYXvnaviWJZnp5PXJx4yBYDAZIIwxAxE9MwzG5iBDLu75CH1u0McQQy7Ygg2doMhGIfr8P+6QBbBtbUfHMZuqoy7H/' +
    'rQgVMzhac93wQKGC+bLFzVL/+3LETYAPUUFNozDYyfwoKaQ2Jsjj0cgfJBKsMIDh+BtxH0avQLspQ1c8etshAQkUMtBkVCcogso2' +
    'FUCHcioccncS/IFjJu8YtIyOjQqtNVM000F5vpFF5KKZRX3IqFUlZljkjGym01bBIG1FzLoRrSii6qy5iqmGSQACJ+IWuQ3jgjmm' +
    'hxwrpaTiGlEVapMyjhJbYiR0eUu581qvhj2NtfMRXcKY0IFGm2NOTG66BckTXp5j/9V/56L8t0ox8MIp59qa/Zt0ZptS/BTR4Q3K' +
    'w6KAhJZiKmPo69tr/Yqsc1vnxcylngV3v7fdNb7FZjJmJlWNAABMQxjPiHUWw0UcZTcpWk9SDyJx8kPmEoJYkJ5jOGTdI6smgPqz' +
    'sMbJFNQ+H5koS5yOW487WhGEjJtPO/esZpyLjm5lsf/7cMRjAA9JMVHHsMvJ76OpuPMnUFT59EeeybFXUthifMyUi4u+hUoIE2F2' +
    'EVWeUtRiu+ceu+G9OmjZ4GCIQUmMAPvPd9Wqt5fVUgAABz+IIcLmMpCFATEviOqfKHjdQe2qTDW5OpvTfvuLNAdM0Jlw/YUA3IQZ' +
    'wmyncWjcDU13uI4I6qiQIV1jm5dXThcYH+OHh+Sxys65qkzXRiLxK9TwOkAdFFFlsSSV1b9LzUs8Iorj/kzsI3Pb5N8+VrqB3P5Q' +
    '7UW6tDohgAR2GR2BMciWDMEH0EjlJaYlNPaBuBeuo7Gezdm7134mkJxLsEBSm0W0g4hz5oT0Zl08jMJ0aWK6dDlPbzKoffO935ek' +
    'btWzGUgTZ9iqO6DzWdNSRiUBKB4uPaOoj4wpRSSIViK8UkC7BKbe2w8DgYP/+3LEeYCPpRVNx4zaigKlKTjHmsgtAYDWhdjpfHtb' +
    'rZqlaJhTAAACb240BtKAemyLMlDDrdK46rM6fYrSTteqRqZ1CxS0y3h9LZpaioOAv5up90eD1810gVeRiFLRDBRBesLScb6Rlasl' +
    'zUt/iL2fOUpbBPc2i3GyaZWoI6JxPXo5zddzNn6WESgbHAA+BGpBb8EjsUiJeKllMADQw6A6BgegCC4NgCEkpjsA5SOyTXaLrnz0' +
    'w1zNo5Hqlpe6ww5i5C4rhUEBYaMucxNxn0A6DuKz3Lr+ynXKMq9t5ICRmzPkDGLfxAdTQY1LEk4oACiwglihkCkBkQnuVgo7glOW' +
    'eG9lMuoWLF2UAeKKZ3Z4dWMAAAOEJQCFQYkITDJcHIeYIqUtpSu0cNH8w393L1W8zCfQ5JvUtCkxAv/7cMSNAI6xG03HjNqB16Tp' +
    'eMeOyIPwMGi081RXMR9vxxUaO4P6ek6C/kLB/GBQiHlYkYxgaSUPi+K2tsZlryCNCZODLSNWafVc3MZBZSQ4OLSRE84NAFTPXPQK' +
    '6KWJv3l2ZAAMlXI5UILsby4L2byqdtKHm7Akbt5bqxbZ8alJYeWKFElRKn1AVJ8HkdqnHPZnbmGJbNu/hhRhrjH22Z9Yj8z60doK' +
    '8RT5IqCsbotSkkq1JIaXx1U6aNDJlt8EYm8fP8xOv6yLk3b/Wb7j9XudWEqv3uLVv0vdiAAAHIoiRQmQ3E2iDrUB7x4OG5PK6zKx' +
    'SK68z+9IbE5OUBOqvqHawh7adpezTKIpgKwlJ0Ei0qQFmSilmYSzO+M/eUK2nUp/VdGcejml8naMloal0OPtxrpqChTxrsj/+3LE' +
    'qQCPAQNFxg08QdyjqDTxm1EaqK94c3fT69Prnjx88PSIqMlhGSSQes65d/Ut0ADs7wJ4yjiFsVq7ITdybUpKtKpgUWo0ilx6+DSG' +
    '1wVYtsrkwSxGrAC1Csq3V4EIoKpbOX8nqbG2Rdx5Egx8R287t5r7Gty2b9CvETJv28xgKpyJaF5ginB2K4eIGBAKjmPA3RJp+Q3t' +
    'mqkrzoidxU0F50GYuwU3ofXUV3t+iAAAABmsBWEw9nQ1kMdiSQCAHxCEsfSYxlk65mtvyWSTE9h1ezzMxMgSY0lUhEsZQO9Q4maS' +
    '26gsKCHTjFG7vVyTbKkFJihr3peGI2Au3ZXExrrFpoKAnjASauVywzV8llKgrEmzeVfxLrj0wI8Fv9H95/vWBRUJQHYHR8ApGCIi' +
    'gcLycxYJKRht6//7cMTDgI9tHz+HpNgB9iTnbPwayC4wTVo06qHUXHBdLBJbuOAcFxP6d8ZxCQLJ+E8cZVTAYYMjazCF4BRTqMSw' +
    'VvNysXV8Vn5sI01tLPdlSZjFKoTyGf+KhrXJeRChiZbSwiJlCZy7DzQVcsPFtR5S7PLTxX+pTZg6pZKVtCAyyZvi3dUnAATUPtxl' +
    '0WgnTvLCVdPNuHZJYd23Qz+UmzcWWW5e6ypi4yaaxFCqeAGdUj/ODEqteHGkDTUCUgjUTlNuPxKEXmpxV1pmdc2Pavf3GVkMf7Ql' +
    'j6FlnohVecsAwaRIckiTYnmwzxtXYeqLwmJSJH4ck5H2ASJEkJMag4lBWlaUFG1j55CSLnG1jwEUpUBa/2xtsDSUxmzwKh2LzBY6' +
    'SUqi0buyWGX3YbPTVqU2L8EQ8xJIVlj/+3DE2QCPARU3pjx2ShWnpNDHpsiB5fpCIIEm+vtarL4YU2j+KRrQXHLOjkjVRuxnQpWH' +
    'YDQ6NoS0ZFYyvZKp/dJKLLfNmeolPtdqz3sLs+tt6y61mXbexCurtawLi6TUV6z/VogyZKqcFUblQS2dNYi3qqONntIKnbVukWFh' +
    'zxKczcOqACKJkP1UqZyYVbpFCbUevYCu2xM1q1xbLC4Gk5xy+mwDmNdGkGP8cL9W6zjZ+iEnCIgNCacY5YpTEuFgsTSCwJEsNjKU' +
    'v7jnrSEzWGOlhSYlUswoCJ/4GFLM/gr6f8DH9VVUmOt5dAUZSonYGArOrSaq3DY1LwwEKqmCcgmENyxduNiCWIltBi78LWZaisAF' +
    'iJ4MELHDgrDS+GZNGuTMO6mYAb9BULgISDwy0Mhh1woDiluO//tyxOwA0fUxHKwk3EJPJWIBhhsgtduVYk8LcFfFqVtqha9VrXbN' +
    'yGoyS+KqFZNJJtlZqbNb/cUMEUyG8+Ks9WGItz0uAEhF5zlqJXaNf+i4z82ZKJUxxItABLNBbn0Wj5aTSLb5wskl6quUk1VpE5YK' +
    'RJbLVNOi8kUSqKMNyi9GhT+P+apMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgGorVaEBgPE' +
    'gmVZSbl400qgJirYpOG0K1+KsHq00rjSzkZNYfrLDKbUjlICBDgIIcTD5SY1h2jUCQH/+3DE7IMQZV8GZ6R4ioSuGUGEm1GgFGoI' +
    'ssiYkRhJtn/ZOLtVPCRqiQo9RJ5hI20StRq8qnynyvPltlv++VLbNPs/+YSBRY0GtE5MiSKWjTxs+W2cotEGAh4SdaJ710xBTUUz' +
    'LjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tyxK8D0H2YlsSM' +
    '1sAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVU=',
  'deposit-ok':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjQ0OjUxWjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOmE2ZDNhMzgzLWI0ZGUtNDczYi05NzI1LTZhYThiNDU4OWZlNzwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDphNmQzYTM4My1iNGRlLTQ3M2ItOTcyNS02YWE4YjQ1ODlmZTc8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAxAAA9OQAKCg8PFBQZGR4eIyMoKC4u' +
    'MzM4OD09QkJHR0xMUVFXV1xcYWFmZmtrcHB1dXp6f3+FhYWKio+PlJSZmZ6eo6OoqK6us7O4uL29wsLHx8zM0dHX19zc4eHm5uvr' +
    '8PD19fr6//8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAUcAAAAAAAAPTnkKFm8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw0VaGpEhRrKITRXhJSZOAQFppzcPaxKPBMSE6l+TLz7DcNz' +
    'YTn6uWbk5+rlFoybE5I3CflF70MAyMST///8gtoZGRtIZf5kbTSHEwrKPHmPHLUe8f/dU8TEso8eOPS0dJVlYkWD0IgQBACYQB+K' +
    'FkDYWWWWXV+dGAa7ZGAMnmUAAJFDpOQEkdUZDDKPVGF0jCCCBhRiM6RpEhcNt0mTmADD9xspOD04hydJs7PubGmIMQUDryGiInTJ' +
    'CHKIPtn7f8RB9ShbEIISTvLaHT9smUQzmABR6F7He7tDPe88HC8LJk099p+Msm2WDgBC+YAFRn5gQQiEMaGiPd/3bZ7tiaYAU0DR' +
    'Q9aPFjtY7UNygcRtIbUzUHZfF878ollaWYWK8vp42/8s5NtbADAOW/KgB1enZ+3/+3LEGYAVeaLsLDDVwkgjpOhsGjICA+MKzgmE' +
    'gmIYln8acQwbg3Ld8ODyBYsJAkCQeQksRBAEQwc1szf2dbMz++LD/6UpTs6kzPbf5bXv5zZ+xUwd84PKS2/ASCYs1evvLBws39X/' +
    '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' +
    'tGrz//ZZIi6NJQKaTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqq//twxKkDztmSrsYEzcgAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqg==',
  'withdraw-ok':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjQ0OjU0WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjQ1NDE0M2E1LWNmMGEtNGU4ZC04NDI3LWY3NDVmYjZlNGI2MjwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDo0NTQxNDNhNS1jZjBhLTRlOGQtODQyNy1mNzQ1ZmI2ZTRiNjI8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA6AABIPgAIDQ0RERUaGh4eIiInKysv' +
    'LzQ4ODw8QUFFSUlOTlJSVltbX19jaGhsbHBwdXl5fX2ChoaKio+Pk5eXnJygoKSpqa2tsba2urq+vsPHx8vL0NDU2Njd3eHl5erq' +
    '7u7y9/f7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAXCAAAAAAAASD5o99v8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw3BfmpEiT0KJLHXSJQY4QEBKUZRky0yfNkiNRNJCaMGDbE4' +
    'Thdbl1fzc//9XuZdXSayE+bEhOgLnFUR482xNnZyE9CuzOQ6KjO/dnYcWQ6f+imZjkVFRndv1VGe7HRLs7Ozu3yuOIOn826VWQmh' +
    'wcJ0C6iaUXvgsk/dNISkAFJm1GCMVhc2gpDKc99z5cQwX0aT8Js6d6QQeHsxC7bIYghbEIjWyyexEbD6Qw8mUFlEMMCEP+YhZSDl' +
    'BG/lk1giH2GjP+7kyae3bRdpmBCFk7ghIDSQFj4cnbEJAadyDpk04IYeQQiHYgQwwAAAIiIhtwmnsFgNMHC9e9BAxN/2eyYXaGYe' +
    '2tmqQYIhCBDEoT8NWLmFbTogACAADpCZ2ODyMkA0JhCD1kAGAydk7ZA8AIOeTJn/+3LEFgITPaLwR7DFQjSw31qeYAEyd//uemxA' +
    'BgMmxAhBhAmTJ7HMVcAhDDwGn273Z6d6YAyZO/4iCabEIjP//EOTJ296YCBGPcPsewdMxMwAABQOTJrJk04IQeFp+IiH1oT0wgg9' +
    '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' +
    'cMTfgI7xUSKsGHcCTyejVYYa4V6GKkRXhA7W5JEpfK4lKubL2nYL6bjGM18JmFiTPSXaEJtIxC1VCz3ChF6k4Kjqo9lSpFGBuPSg' +
    'IkUioOixnj+FRBxYdD4pgqRu7uLJAzn0xSkRt0yUzUvA3YlNzyUN/M0rPxVTyH1cIQAjoCzXYT5b1PRKFKhCamO0heENslQGMAaH' +
    'IxQDImvK+daho3FlzvQFWmJRcgJrjptGAiBI4bLNs+CSlNXUiXzn5B4NExAtWtwIREImbmqQsqjhTZqoWThcCcMkRE9GTpagTX2T' +
    'b7D6qD3kECGJDsDBDrISgkjnFztTPolXYvB/Qsn8UPycirVU/tMIYOA+eOgEKtDxLTIbDAIDgAJlTeF/n8RzRiKwtFRLY811DB73' +
    '+mh48aWa7jNJp/j/+3LE64BROVEczCTQykUsotmEjxloqVQhAakV2lh0xHwC4DQBSqY4amhiIlHvxxSZFtEVLTs0WQJ79jTRkZRG' +
    'LDk2aXNGS07V0iZRsIbq5o86yOJwS4hGNWJ6fbXGOJJBygUEhYoDVSm0gCIdsndy9eJizrdLu82KB2koGhyYyqqCK37KQFuoYIGo' +
    'oEYmoLxaSWVAB1io2L7Y8uxgzYAUIqkFptCbghiCc1CqGqFDpY3kvEENNQFgmTJORiJOUZ5kRELqYzOcGGj5TMVTjAbJBpYke+Rh' +
    'c2caaYbNKjgdDL2EmiZzKs13Rv5JNjP9qKjSzsnqj6bS6mtSWQ/vU8mmqXSaGsxrcyTIvW87VzkNmONgOj3Nd/2QAEYuoKUjgjyP' +
    'PQQ46idKY9SYAxjBRiiYlUMIrgho6T+WmP/7cMTwgBNFUxCsJHeCRieiGYYOOVlhRbb9dZXAtysMpygzPrxcNTzlbM0SSNROSmJx' +
    'nljQmCJRIsiKChIS6Jw4FCTrw1FtIwSSCnGq5lM+rnyARqTGomo1UmMgozHV6oUT7NVJVJjq/VWNl0MKMF/LIKSsRksoLLYFhUxB' +
    'TUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVSQAAgRqjPQgeaLAMY0BQtzYUeolFRCsVOF1FG41PGiE' +
    'RDQ2QIxILiUEgFBUQTQXlScc8XmzRpZlxuJGnFHxeblO7bm5Rpz/+3LE7IMSUSEMLD0wiiGrn8jzDxlR8Xm/////5TPG5UnGgZia' +
    'lokgUUBHoJ5s1LxublGlFXm5RpxZZl5uf/07f//c31NGlFWZBYWFzOBQkLKQ8WaLf+LcUbrFtYo3FUxBTUUzLjEwMFVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7cMS1g9IBWqcsJMfAAAA0gAAABFVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=',
  'deposit-reject':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjQ0OjU3WjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOjkwMGU1M2JmLTcwYzItNDlhMS1iNWVmLTRmMTYxOTNkYWYyNDwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDo5MDBlNTNiZi03MGMyLTQ5YTEtYjVlZi00ZjE2MTkzZGFmMjQ8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAABBAABQ0QAHCwsPExMXGxsfIiImKiou' +
    'MjI2Ojo+PkFFRUlNTVFVVVldXWBkZGhsbHBwdHh4fH9/g4eHi4+Pk5eXm5+foqKmqqqusrK2urq+wcHFycnN0dHV1dnd3eDk5Ojs' +
    '7PD09Pj8/P8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAMlAAAAAAAAUNHf/sDFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAg7ZYFwjJZeB5THYGCGZOQKqamiI4MFhaFw7TuRbf/7/8tn2' +
    'LnYLpKrEo8HRIToJ5Jk+fPPc0yfPGzZI3X+wndZueMmTx9htz2G2ITrJqJyPOky057JocHCdAjUTk6d1///cZO3Ni0ZMmzDcZITQ' +
    '4MB3Jh2xDA7G/TZmZr/9/frS02NkStx+ANV+LnQjH6QAEIUJNCsACgvsABHX/6+7np+CCERFxJPfd/ngMne+IT38/YzWwnRhAhkW' +
    '9tB4Om6B6dIPWeiGftl/sYQxoISom2GBDk6AazCDlECEMCAAhjRn73ZNef9su7Jg6ZZNMEAE2Yh3T/z3ugiD+2xibTPtowEACsoK' +
    'gcDCN8NWJmhb85xbBCBDAo7KmZ/OLDBRhxFAfwLIT+3HZPPFhgebLb/UYODA8WP/+3LEGgIU/Yzqx72BAkoznwqYkAGUphw5t217' +
    '7Bmf3xY4cLJYMIrzN2HJbXv45LHMLDAwc1szP3NbfxY4cGD+MLFjCw8qYOUpTr+2YHixw7EtWcOfhIJjjfnB58yw5jDm007M15mZ' +
    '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' +
    'yIGf342sCamBPY3SW3Cfp2Yzln4/+Fx+K5SxsyfWJtIg+JZxgxrNKUiI1rmtsZWoZ///IVDaKMY3TR3R9nd3MtXcqozlJSivuyV+' +
    '9FlTmO0wWk1VC4Zd/9ULPF2mBC3k3l9vA/goFCU+aYq9S8yUSYr8xp63ltT/+3LEgIINdH0QzCU0AdutoQmEitGmItdpGJpWL1L+' +
    'sVh7KGpLRS6mH2TTyGRTDBVjGGhwDKjscVMo67mdSrqr0cs+jlQ1NSPVJ1fIUjIlt2ZaZmE5EoHWap3mLo5HxEOJpHNxacIIgJoa' +
    '3nQZSiARhc+qS7Ba5+o2qVqgYSpvqDJeCwkFc3tLWouxCU4yKr2s+jSvd0KSw6SqTbH8FbcDClVaQY2ZWY+bGoogzgMYzbvDZZ6l' +
    'KUrRqnhgJVUmjcXlLgEPfVZVKeqlsxXZmoktj9f9mY4GFHCisip4UVx37f8FVUbjJsSQrU021LQZKwY9GcSLRo682TkpI0aqmpMb' +
    'GpBnVYpcZZ/8MKsaNVgoKJYuHykxTqrGW5r5SmvYao09SZ1nsaw8tf4eFOrGOrCMukyhkNVJnXLz5f/7cMShg47pJPwMFNdBzi0d' +
    'SZeM+V//z9c/peqBnEwkpVV2NAcRGS+IeoFeyOcTX3W0GHEHAQwMILGb2WOR/rLLLZZY5f8sMpDJpi1aP/tWh0umUoaNS+mUoaNR' +
    'lQeKh0EolFB5rOaLByIIgC5gnEUWDkQhAPNFiYeuY66ZShhaPVq0z8TTLEf//////3TElDC0eJYkoYWgeNP6hdJMQU1FMy4xMDCq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/+3LE' +
    'vgMM5YTMTBhlyeMyUYDxobiqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqg==',
  'withdraw-reject':
    'SUQzBAAAAAAIJUNPTU0AAAASAAADZW5nAEFJIEdlbmVyYXRlZABQUklWAAAHXAAAWE1QADw/eHBhY2tldCBiZWdpbj0nJyBpZD0n' +
    'VzVNME1wQ2VoaUh6cmVTek5UY3prYzlkJz8+Cjx4OnhtcG1ldGEgeG1sbnM6eD0nYWRvYmU6bnM6bWV0YS8nPgo8cmRmOlJERiB4' +
    'bWxuczpyZGY9J2h0dHA6Ly93d3cudzMub3JnLzE5OTkvMDIvMjItcmRmLXN5bnRheC1ucyMnPgo8cmRmOkRlc2NyaXB0aW9uIHJk' +
    'ZjphYm91dD0nJyB4bWxuczpJcHRjNHhtcEV4dD0naHR0cDovL2lwdGMub3JnL3N0ZC9JcHRjNHhtcEV4dC8yMDA4LTAyLTI5Lycg' +
    'eG1sbnM6ZGM9J2h0dHA6Ly9wdXJsLm9yZy9kYy9lbGVtZW50cy8xLjEvJyB4bWxuczp4bXA9J2h0dHA6Ly9ucy5hZG9iZS5jb20v' +
    'eGFwLzEuMC8nIHhtbG5zOnhtcE1NPSdodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vJz4KPElwdGM0eG1wRXh0OkRpZ2l0' +
    'YWxTb3VyY2VUeXBlPmh0dHA6Ly9jdi5pcHRjLm9yZy9uZXdzY29kZXMvZGlnaXRhbHNvdXJjZXR5cGUvdHJhaW5lZEFsZ29yaXRo' +
    'bWljTWVkaWE8L0lwdGM0eG1wRXh0OkRpZ2l0YWxTb3VyY2VUeXBlPgo8ZGM6cHVibGlzaGVyPjxyZGY6QmFnPjxyZGY6bGk+TWV0' +
    'YTwvcmRmOmxpPjwvcmRmOkJhZz48L2RjOnB1Ymxpc2hlcj4KPElwdGM0eG1wRXh0OkFJU3lzdGVtVXNlZD5NdXNlPC9JcHRjNHht' +
    'cEV4dDpBSVN5c3RlbVVzZWQ+CjxJcHRjNHhtcEV4dDpBSVN5c3RlbVZlcnNpb25Vc2VkPjE8L0lwdGM0eG1wRXh0OkFJU3lzdGVt' +
    'VmVyc2lvblVzZWQ+Cjx4bXA6Q3JlYXRlRGF0ZT4yMDI2LTEyLTI3VDA3OjQ1OjAwWjwveG1wOkNyZWF0ZURhdGU+CjxkYzppZGVu' +
    'dGlmaWVyPnVybjp1dWlkOmQzZTdlN2NjLWM2YTgtNGNjYy04YjJjLTY1ZDVmN2YwM2E0NjwvZGM6aWRlbnRpZmllcj4KPHhtcE1N' +
    'Okluc3RhbmNlSUQ+eG1wLmlpZDpkM2U3ZTdjYy1jNmE4LTRjY2MtOGIyYy02NWQ1ZjdmMDNhNDY8L3htcE1NOkluc3RhbmNlSUQ+' +
    'CjwvcmRmOkRlc2NyaXB0aW9uPjwvcmRmOlJERj48L3g6eG1wbWV0YT4KPD94cGFja2V0IGVuZD0ndyc/PlRTU0UAAAAPAAADTGF2' +
    'ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//twxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAA/AABOXgAHCwsPExMXGxsfHyMnJysv' +
    'LzMzNzs7P0RER0tLT09TV1dbX19jY2dra29zc3d3e4CAg4iIi4+Pk5OXm5ufo6Onp6uvr7O3t7u7v8TEx8vLz9PT19fb39/j5+fr' +
    '6+/z8/f7+/8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAaEAAAAAAAATl6/GgMiAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/7cMQAAw19fnBAoTeKOzFXiJMmOAUVqmmmhjILAMgtppgMgpgPNpf8' +
    'Kw4cPNY04VEYKAgEYeFpNXVWk//N1f90OdHiWUePMdJhbRJiurp3hbq6ahx6T/9XV1af///m+rWZPmDDeSVWJR4SCQnYnm5OFR3N' +
    'jJk+bMNw/k572By3rggSoGIpGEbahJ5rtwRtQnNNGuj/jNMCFXemABCP+ZhOoKUDj4hsJhBBDH2MtA8np6cOTw+2gsL09A+iDkwv' +
    'ch7cmUgeTxR7Bd6mQbgm9QuCb0Dd7iN6BhMkxdGjNqZ51aOsnUNi9BlQhnnt7BdtAK0ZGbr1Dwy0aMnrKmuKyco6a5Oxk1GEckDg' +
    'fHg+H/z6AFPgKtPOTiNiQEEDgOo7DzsAU0IhXPgEAYhSg3RkgmLTNpxZQ4MDF6r/+3LEFIIT3YzwLDErCjow4FmDJXEYIBIdBMNt' +
    'IHLoBQKHLo0goYUFBIxc+oKA22ogYttRikDGeF6geoxaNvrtz1AgxGjR7PaUQMXvnPa/XbqUMXbKAgY/rIZpQMZBAgUQRFZvqQ9Q' +
    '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' +
    'RsAYbjvtlhYlkjJSV2eoNZ5VicjoEkKF+wm+pMVcqVSJjb4xWl5+KjTKUwMLpYlXVtkanhgr4fegebtion/ggQ5m4DoeSgh6x9Uh' +
    'AAMYgI8rIzo29MLtwyQWDNkTMyuk6w9zOBONFKcy0CzB40JikYSB4UGRiQdm2BUdbmR+qZjpgSSMIdHm4sdM8rMICMeKLus0nqtF' +
    'LqGIyGq/stxt4x6X51OYVJdrt50orZu34nVsxHKc7brWb8unbePNUnKTfZ6SPZWszUIhxssNNBvTEVnpNKKXCUWOXJutFKW/lS2u' +
    'UmqS5b7yV1sJ2MxGJbmLNLat1u3qtqdm5dIX4hbfX7Mkj8M0//tyxOsCFUlfCk2w2om/nGNdhIow19hiuEB65H4mmhuGqonw7qKi' +
    'mkMNrADOIKhUTbvB7xxzKGYMdycdB1WptTza5LXie15J6HG6Q7fj1LLqDGtVxuIAB0MESWMw/asAABhRDDGQAQISExGVaBAYWYAx' +
    'iwiwmLwFkYeQWBpdA1mHcFOZGAMBgKAPGBYAaPAxGCsGqYmgewMA1MHoGs18vGjM4ShOZNAxXNeIUrK/RYZp740C0GV7fPyx/DeW' +
    'sctVKWj/uGPMfuf2tasVsK+so1umywt85jnbrvpEH6fiV57lta5a1/blS5zctrWf1/LWeP91/8sc5U5//9fK5u3/3c5Q2W8zzeu6' +
    'z3ljHcpr//XamFWzNSWMLklLzWpXm7bwN7Ny+PU/WTO8sNKqOnlNLbiUcpqv/J6kcjH/+3DE8AAgnZkEVc0AC62yYgc9sADLOsqW' +
    'rVsGxxkVYn/x7f/71TCbIvNEMy0xGgODDWEIMD8K0xwxNjEvD3HhfDIdEUBAJxg6BSAYAEwTgVDAkA2ME0GYHADF2jAMAON1NTMS' +
    'MFCBy5kZOVt5I289iTu5oOSOe7/dY48/mf/rfea3Z1ux+vy7rLPv/Y3Z7l/Nf3L9dl/yOnp+Yyqghntb9461rnP1z96nP53/x/Km' +
    'xzy///8c9YfqpST8EK4TXcP872VPfv32ctrDW6fPGhi8ptv+4kEsTgNgcXksDQdSP5LKPWVzTAqrvV2VLud92nefaUulIst00Re6' +
    'noMHkl9efrz+F/CUAH/5Eqz/7RwAf+kAwwUTNc2MeWQ3OBg1lm0WWYyF5n4MA4whQDN3THGAoYiDhggQJdCw//tyxImAHP2ZFBnt' +
    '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' +
    '3ijDz0LFmOe0R0/ImpWpSLCQjACgNfHAskFLVDhgnIMNcjnSpys5SHQX5lYkWpG3ncn0ip2jsJvQkStmMQxkVaNU3PZ6S6EwlqES' +
    'fIaxY//7cMRZgA604R0sMFbBrBVi2PwySD7lVQjFo8i3puxrrLTdWv2vQ1gQ4AKVb/kDJkirhpI39uJrMl0hrQC7ioqKOOpAYgIY' +
    'FnjOBDmglLsgkS7SRiun3aY4bNGhvs370QXWp5TJlNkMV2tPGmFyVOhMcAkQgkSinyjPyLmkSZRFI6A7BxCltHAdAlhQ/nqbRB9Y' +
    '/bWuuEmt4WOEFMWrATELC5yQNuNkhQgDwlW6eE4ls6kky5mAgVboAQAmosACYGKSQW8oRWiNgckMaZpmBXPD+YC5Mbx3VdtDGUdx' +
    'pEWfJ/oz3VDnTX/1MHNKDwWisA1ILD0YPX2/0ZbftYms2uaKZYNi1pnHJRVr3JvTNNTC9R/dzUcUQ8Ay35ffH8P7F3/bU91QCrGN' +
    'q2LZz0UEufho0cwKoTJLHKT/+3LEewMOwLMILCR0wc6hIQj8IkmkTVjMokTUaCwJIfUpIhUGiofDIVDJLlxvqv9UmZm1Vm9VVVL/' +
    '1531hqpc9m/lVVEqSsRnnV/P+hSO8/VS9mZlL9V+lrqq0gwrVSPaxf4406C0qewNXim9d2bv/wMADBJVoOUAVYLqAswUSFXClQoC' +
    'qxmYozMzNWDNr91CqUZv9mOhVLZmP/gYUdVSiqAgK7MyqpM0bDATdVS437f1SjN/+2qqrdUBUoyrs3syrswYCAjZmPvQE1VVXVWD' +
    'ATUBAV1VSgYCOSnlAqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/7cMSYgA0JVQJHpGmJsLFcpMEMAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq' +
    'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqgBzTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+3LEbgPAPAIAB4AAIAAANIAAAARVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV' +
    'VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ=='
};
app.get('/voice-:name.mp3', (req, res) => {
  const b64 = ACTION_VOICES[req.params.name];
  if (!b64) return res.status(404).end();
  const buf = Buffer.from(b64, 'base64');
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
  await notify(req.user.id, 'join', '🎮 ম্যাচে জয়েন করেছেন / You have joined the match', t.name, t.id);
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
