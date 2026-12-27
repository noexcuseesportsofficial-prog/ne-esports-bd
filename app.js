'use strict';
const $ = s => document.querySelector(s);
let lang = localStorage.getItem('lang') || 'bn';
let token = localStorage.getItem('token') || '';
let me = null, state = null, page = 'home', otpCtx = null, deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });

const T = {
  bn: { home:'হোম', tournaments:'টুর্নামেন্ট', ranking:'র‍্যাংকিং', wallet:'ওয়ালেট', profile:'প্রোফাইল', login:'লগইন', register:'রেজিস্ট্রেশন',
    download:'অ্যাপ ডাউনলোড করুন', join:'টুর্নামেন্টে জয়েন করুন', leaderboard:'লিডারবোর্ড দেখুন', how:'কীভাবে খেলবেন',
    step1:'অ্যাপ ইনস্টল করুন', step1d:'উপরের বাটনে চাপ দিয়ে APK ডাউনলোড করে ফোনে ইনস্টল করুন।',
    step2:'অ্যাকাউন্ট খুলুন', step2d:'নাম, ইউজারনেম, Gmail আর মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলুন, Gmail-এর কোড দিয়ে verify করুন।',
    step3:'টাকা যোগ করুন', step3d:'চালু পেমেন্ট মেথডে টাকা পাঠিয়ে TrxID দিন, অ্যাডমিন যাচাই করে ওয়ালেটে যোগ করবেন।',
    step4:'ম্যাচ খেলুন ও জিতুন', step4d:'টুর্নামেন্টে জয়েন করুন, রুম আইডি পেয়ে খেলুন, জিতলে প্রাইজ ওয়ালেটে যাবে।',
    modes:'টুর্নামেন্ট মোড', featured:'চলমান টুর্নামেন্ট', winners:'সাম্প্রতিক বিজয়ী', players:'রেজিস্টার্ড প্লেয়ার',
    totalT:'মোট টুর্নামেন্ট', prizePaid:'মোট প্রাইজ দেওয়া হয়েছে', entry:'এন্ট্রি ফি', prize:'প্রাইজ', perKill:'প্রতি কিল',
    slots:'স্লট', joinBtn:'জয়েন করুন', joined:'জয়েন করেছেন', full:'স্লট শেষ', closed:'বন্ধ',
    name:'নাম', username:'ইউজারনেম', gmail:'Gmail', mobile:'মোবাইল নম্বর', password:'পাসওয়ার্ড', confirm:'কনফার্ম পাসওয়ার্ড',
    mobileHint:'আপনার যে নম্বরে WhatsApp বা Telegram খোলা আছে, সেই নম্বর দিলে সবচেয়ে ভালো হবে।',
    userOrEmail:'ইউজারনেম বা ইমেইল', forgot:'পাসওয়ার্ড ভুলে গেছেন?', code:'OTP কোড', verify:'Verify করুন', resend:'আবার কোড পাঠান',
    codeHint:'Gmail-এ কোড পাঠানো হয়েছে। Inbox-এ না পেলে Spam ফোল্ডার দেখুন।',
    balance:'ওয়ালেট ব্যালেন্স', deposit:'ডিপোজিট', withdraw:'উইথড্র', amount:'পরিমাণ (৳)', sender:'আপনার নম্বর', trxid:'TrxID',
    method:'পেমেন্ট মেথড', yourNumber:'আপনার পেমেন্ট নম্বর', submit:'সাবমিট', history:'লেনদেনের হিস্ট্রি',
    admin:'অ্যাডমিন প্যানেল', logout:'লগআউট', support:'সাপোর্ট', rules:'নিয়মকানুন', help:'হেল্প সেন্টার',
    comingSoon:'Android অ্যাপ (APK) ডাউনলোড করে ফোনে ইনস্টল করুন। ইনস্টলের সময় ফোন "অজানা অ্যাপ" বলে সতর্ক করতে পারে — Settings থেকে Allow করে Install চাপুন।',
    install:'অ্যাপ ডাউনলোড করুন (APK)', faq:'সাধারণ প্রশ্ন', rank:'র‍্যাংক', winnings:'Verified জয়', level:'লেভেল' },
  en: { home:'Home', tournaments:'Tournaments', ranking:'Ranking', wallet:'Wallet', profile:'Profile', login:'Login', register:'Register',
    download:'Download the App', join:'Join Tournament', leaderboard:'View Leaderboard', how:'How to Play',
    step1:'Install the app', step1d:'Tap the button above to download the APK and install it on your phone.',
    step2:'Create account', step2d:'Register with name, username, Gmail and mobile, then verify with the Gmail code.',
    step3:'Add money', step3d:'Send money via an available payment method, submit the TrxID, admin verifies and credits your wallet.',
    step4:'Play & win', step4d:'Join a tournament, get the room ID, play, and prizes go to your wallet.',
    modes:'Tournament Modes', featured:'Tournaments', winners:'Recent Winners', players:'Registered Players',
    totalT:'Total Tournaments', prizePaid:'Total Prize Paid', entry:'Entry Fee', prize:'Prize', perKill:'Per Kill',
    slots:'Slots', joinBtn:'Join', joined:'Joined', full:'Full', closed:'Closed',
    name:'Name', username:'Username', gmail:'Gmail', mobile:'Mobile Number', password:'Password', confirm:'Confirm Password',
    mobileHint:'It is best to use the number where your WhatsApp or Telegram is open.',
    userOrEmail:'Username or Email', forgot:'Forgot password?', code:'OTP Code', verify:'Verify', resend:'Resend code',
    codeHint:'Code sent to your Gmail. If not in Inbox, check the Spam folder.',
    balance:'Wallet Balance', deposit:'Deposit', withdraw:'Withdraw', amount:'Amount (৳)', sender:'Your number', trxid:'TrxID',
    method:'Payment Method', yourNumber:'Your payment number', submit:'Submit', history:'Transaction History',
    admin:'Admin Panel', logout:'Log out', support:'Support', rules:'Rules', help:'Help Center',
    comingSoon:'Download the Android app (APK) and install it on your phone. Your phone may warn about an "unknown app" — allow it in Settings and tap Install.',
    install:'Download App (APK)', faq:'FAQ', rank:'Rank', winnings:'Verified Winnings', level:'Level' }
};

/* Map options per mode: BR / CS / Lone Wolf each have their own maps */
const BR_MAPS=['Bermuda','Purgatory','Kalahari','Alpine','NeXTerra','Solara'];
const CS_MAPS=['Bermuda','Purgatory','Kalahari','Alpine','NeXTerra'];
const LONE_WOLF_MAPS=['Lone Wolf Arena','Iron Cage','Lone Wolf - Bermuda','Lone Wolf - Kalahari','Lone Wolf - Purgatory','Desert Arena'];
function mapsForMode(mode){
  const aliases={'Solo BR':'BR Solo','Duo BR':'BR Duo','Lone Wolf':'Lone Wolf 1 vs 1','CS Solo':'CS 1 vs 1','CS Duo':'CS 2 vs 2','CS Squad':'CS 4 vs 4','Clash Squad':'CS 4 vs 4','CS Headshot':'Headshot CS 1 vs 1','Lose 2 Win':'Lose To Win'};
  const m=aliases[mode]||mode;
  if(m.startsWith('Lone Wolf')) return LONE_WOLF_MAPS;
  if(m.startsWith('CS ')||m.startsWith('Headshot CS')||m==='Lose To Win'||m==='Last Win') return CS_MAPS;
  return BR_MAPS;
}
function mapOptionsHtml(mode,selected){
  const maps=[...mapsForMode(mode)];
  if(selected && !maps.includes(selected)) maps.unshift(selected); /* keep legacy map visible in edit form */
  return maps.map(m=>`<option ${m===selected?'selected':''}>${esc(m)}</option>`).join('');
}
function onAdminModeChange(){
  const mode=($('#a_mode')||{}).value; const sel=$('#a_map');
  if(sel) sel.innerHTML=mapOptionsHtml(mode, mapsForMode(mode)[0]);
}

const t = k => (T[lang] && T[lang][k]) || T.en[k] || k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* Boot loader: shown while data loads / server wakes; index.html has same placeholder inline. */
function loadingHtml() {
  return `<div class="bootLoader" id="bootLoader">
    <div class="neLogo lg"><span class="neBig">NE</span><span class="neSub">ESPORTS BD</span></div>
    <div class="bootSpin"></div>
    <p class="bootMsg">কিছুক্ষণ অপেক্ষা করুন, ওয়েবসাইটটি নতুনভাবে রিফ্রেশ হয়ে আসছে...</p>
    <p class="bootMsgEn">Please wait a moment, the website is refreshing and loading...</p>
  </div>`;
}
function bootDone() { if (window.__bootTimer) { clearTimeout(window.__bootTimer); window.__bootTimer = null; } }
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.style.display = 'block'; setTimeout(() => el.style.display = 'none', 4500); }
async function api(path, opts = {}) {
  const r = await fetch(path, { method: opts.method || 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Error');
  return data;
}

/* Push notifications: Android app passes FCM token via bridge */
let pushTokenSent='';
async function registerPushToken(tok){
  if(!tok||!token||tok===pushTokenSent) return;
  try{ await api('/api/push-token',{method:'POST',body:{token:tok,platform:'android'}}); pushTokenSent=tok; }catch(e){}
}
window.onPushToken=function(tok){ registerPushToken(tok); };
function initPush(){
  try{
    if(window.AndroidPush){
      if(window.AndroidPush.requestPermission) window.AndroidPush.requestPermission();
      const tok=window.AndroidPush.getToken&&window.AndroidPush.getToken();
      if(tok) registerPushToken(tok);
    }
  }catch(e){}
}
function setLang(l) { lang = l; localStorage.setItem('lang', l); render(); }
$('#langBn').onclick = () => setLang('bn'); $('#langEn').onclick = () => setLang('en');

function navHtml() {
  const items = [['modes', 'Modes'], ['tournaments', t('tournaments')], ['ranking', t('ranking')]];
  if (me) items.push(['wallet', t('wallet')], ['profile', t('profile')]);
  if (me && (me.user.role === 'admin' || me.user.role === 'owner')) items.push(['admin', t('admin')]);
  if (!me) items.push(['login', t('login')], ['register', t('register')]);
  return items.map(([p, label]) => `<button class="${page === p ? 'on' : ''}" onclick="showPage('${p}')">${label}</button>`).join('');
}
function showPage(p) { page = p; render(); window.scrollTo(0, 0); }

async function refreshRoom() {
  await load();
  toastOk(L('আপডেট হয়েছে', 'Refreshed'));
}
function roomBoxHtml(entry) {
  const rid = entry && entry.room_id ? String(entry.room_id) : '';
  const rpass = entry && entry.room_pass ? String(entry.room_pass) : '';
  const cell = (label, val, copyLabel) => `<div class="roomCell"><small>${label}</small>
    <div class="roomVal ${val ? '' : 'waiting'}">${val ? esc(val) : 'Waiting...'}</div>
    ${val ? `<button class="roomCopy" title="Copy" onclick="copyText('${esc(val)}','${copyLabel}')">⧉</button>` : '<span class="roomCopy ghost">⧉</span>'}</div>`;
  return `<div class="roomBox">
    <div class="roomGrid">${cell('ROOM ID:', rid, 'Room ID')}${cell('PASSWORD:', rpass, 'Password')}</div>
    ${rid ? '' : `<button class="roomRefresh" onclick="refreshRoom()">⟳ ${L('রিফ্রেশ', 'Refresh')}</button>
    <div class="roomNote">${L('ম্যাচের ৪-৫ মিনিট আগে আইডি ও পাসওয়ার্ড দেওয়া হবে', 'Room ID & password will be given 4-5 minutes before the match')}</div>`}
  </div>`;
}
function tournamentCard(x) {
  const myEntry = me && me.myEntries.find(e => e.tournament_id === x.id);
  const joined = !!myEntry;
  return `<div class="card"><span class="badge">${esc(x.mode)}</span><span class="badge">${esc(x.status)}</span>
    <h3>${esc(x.name)}</h3>
    <p>${t('entry')}: <b>৳${x.entry_fee}</b> · ${t('prize')}: <b>৳${x.prize1}/${x.prize2}/${x.prize3}</b> · ${t('perKill')}: <b>৳${x.per_kill}</b></p>
    <p class="muted">${t('slots')}: ${x.joined}/${x.slots} · ${esc(x.starts_at || '')}</p>
    ${x.rules ? `<p class="muted">${esc(x.rules)}</p>` : ''}
    ${joined ? `<span class="badge">${t('joined')}</span>` :
      x.status !== 'open' ? `<span class="badge">${t('closed')}</span>` :
      x.joined >= x.slots ? `<span class="badge">${t('full')}</span>` :
      `<button class="btn small" onclick="joinTournament(${x.id})">${t('joinBtn')}</button>`}
  </div>`;
}
async function joinTournament(id) {
  if (!me) return showPage('register');
  try { await api('/api/join', { method: 'POST', body: { tournamentId: id } }); toast('✅'); await load(); }
  catch (e) { toast(e.message); }
}
async function installApp() {
  if (deferredInstall) { deferredInstall.prompt(); }
  else toast(lang === 'bn' ? 'ব্রাউজারের মেনু থেকে "Add to Home Screen" চাপুন' : 'Use browser menu: Add to Home Screen');
}
function homePage() {
  const c = state.counters;
  return `<section class="hero"><div class="tag">YOUR SKILL. YOUR GLORY. YOUR LEGACY.</div>
    <h1 class="neLogo md"><span class="neBig">NE</span><span class="neSub">ESPORTS BD</span></h1>
    <p>${lang === 'bn' ? 'Free Fire টুর্নামেন্ট খেলুন, প্রাইজ জিতুন — প্রতিদিন ম্যাচ, প্রতি কিলে রিওয়ার্ড।' : 'Play Free Fire tournaments and win prizes — daily matches, per-kill rewards.'}</p>
    <button class="btn" onclick="showPage('tournaments')">${t('join')}</button>
    <button class="btn ghost" onclick="showPage('ranking')">${t('leaderboard')}</button></section>
  <section class="card" style="text-align:center;margin-top:16px"><h2>📱 ${t('download')}</h2>
    <p class="muted">${t('comingSoon')}</p>
    <a class="btn" href="/NE%20ESPORTS%20BD%20App.apk" download style="display:inline-block;text-decoration:none">${t('install')}</a></section>
  <div class="grid">
    <div class="card"><div class="big">${c.players}</div>${t('players')}</div>
    <div class="card"><div class="big">${c.tournaments}</div>${t('totalT')}</div>
    <div class="card"><div class="big">৳${c.prizePaid}</div>${t('prizePaid')}</div>
  </div>
  ${state.announcements.map(a => `<div class="card"><h3>📢 ${esc(a.title)}</h3><p>${esc(a.body)}</p></div>`).join('')}
  <h2>${t('how')}</h2><div class="steps">
    ${[1,2,3,4].map(i => `<div class="card"><div class="stepNum">${i}</div><h3>${t('step' + i)}</h3><p class="muted">${t('step' + i + 'd')}</p></div>`).join('')}
  </div>
  <h2>${t('modes')}</h2><div class="modeGrid">${state.modes.slice(0,10).map(m => `<button class="modeCard" onclick="openMode('${m}')">${modeArt(m)}<div class="modeName">${m.toUpperCase()}</div><div class="modeCount">${(state.modeCounts && state.modeCounts[m]) || 0} ${lang==='bn'?'টা ম্যাচ আছে':'matches available'}</div></button>`).join('')}</div>
  <p style="text-align:center"><button class="btn ghost" onclick="showPage('modes')">${lang==='bn'?'সব মোড দেখুন':'View All Modes'}</button></p>
  <h2>${t('featured')}</h2><div class="grid">${state.tournaments.slice(0, 6).map(tournamentCard).join('') || '<p class="muted">—</p>'}</div>
  <h2>${t('winners')}</h2><div class="card">${state.winners.length ? `<table>${state.winners.map(w => `<tr><td>${esc(w.username)}</td><td>${esc(w.tournament)}</td><td>#${w.position} · ${w.kills} kills</td></tr>`).join('')}</table>` : '<p class="muted">—</p>'}</div>
  <h2>${t('faq')}</h2>
  <details><summary>${lang === 'bn' ? 'টাকা কীভাবে যোগ করবো?' : 'How do I add money?'}</summary><p class="muted">${t('step3d')}</p></details>
  <details><summary>${lang === 'bn' ? 'রুম আইডি কোথায় পাবো?' : 'Where is the room ID?'}</summary><p class="muted">${lang === 'bn' ? 'জয়েন করা প্লেয়াররা প্রোফাইলে রুম আইডি ও পাসওয়ার্ড দেখতে পাবেন।' : 'Joined players see room ID & password in their profile.'}</p></details>
  <details><summary>${lang === 'bn' ? 'OTP কোড আসছে না কেন?' : 'OTP code not arriving?'}</summary><p class="muted">${t('codeHint')}</p></details>`;
}
function togglePass(btn) {
  const i = btn.parentElement.querySelector('input'); if (!i) return;
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  btn.classList.toggle('off', !show);
  btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  i.focus();
}
function authPage(mode) {
  if (mode === 'register') return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('register')}</h2>
    <label>${t('name')}</label><input id="f_name">
    <label>${t('username')}</label><input id="f_username" autocomplete="username">
    <label>${t('gmail')}</label><input id="f_email" type="email" autocomplete="email">
    <label>${t('mobile')}</label><input id="f_phone" type="tel"><div class="hint">${t('mobileHint')}</div>
    <label>${t('password')}</label><span class="passWrap"><input id="f_pass" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <label>${t('confirm')}</label><span class="passWrap"><input id="f_confirm" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <button class="btn" style="width:100%" onclick="doRegister()">${t('register')}</button></div>`;
  return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('login')}</h2>
    <label>${t('userOrEmail')}</label><input id="f_id" autocomplete="username">
    <label>${t('password')}</label><span class="passWrap"><input id="f_pass" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <button class="btn" style="width:100%" onclick="doLogin()">${t('login')}</button>
    <p><a href="#" onclick="doForgot();return false">${t('forgot')}</a></p></div>`;
}
function otpPage() {
  return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('code')}</h2><p class="muted">${t('codeHint')}</p>
    <input id="f_code" inputmode="numeric" maxlength="6" placeholder="123456">
    ${otpCtx.purpose === 'reset' ? `<label>${t('password')}</label><span class="passWrap"><input id="f_newpass" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span><label>${t('confirm')}</label><span class="passWrap"><input id="f_newconfirm" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>` : ''}
    <button class="btn" style="width:100%" onclick="doVerify()">${t('verify')}</button>
    <p><a href="#" onclick="doResend();return false">${t('resend')}</a></p></div>`;
}
async function doRegister() {
  try { const r = await api('/api/signup', { method: 'POST', body: { name: $('#f_name').value, username: $('#f_username').value,
    email: $('#f_email').value, phone: $('#f_phone').value, password: $('#f_pass').value, confirm: $('#f_confirm').value } });
    otpCtx = { userId: r.userId, purpose: 'register' }; page = 'otp'; render(); toast(r.message);
  } catch (e) { toast(e.message); }
}
async function doLogin() {
  try { const r = await api('/api/login', { method: 'POST', body: { identifier: $('#f_id').value, password: $('#f_pass').value } });
    otpCtx = { userId: r.userId, purpose: r.purpose }; page = 'otp'; render(); toast(r.message);
  } catch (e) { toast(e.message); }
}
async function doForgot() {
  const id = $('#f_id').value; if (!id) return toast(t('userOrEmail'));
  try { const r = await api('/api/forgot', { method: 'POST', body: { identifier: id } });
    otpCtx = { userId: r.userId, purpose: 'reset' }; page = 'otp'; render(); toast(r.message);
  } catch (e) { toast(e.message); }
}
async function doVerify() {
  try {
    if (otpCtx.purpose === 'reset') {
      await api('/api/reset', { method: 'POST', body: { userId: otpCtx.userId, code: $('#f_code').value, password: $('#f_newpass').value, confirm: $('#f_newconfirm').value } });
      page = 'login'; render(); toast('✅'); return;
    }
    const r = await api('/api/verify-otp', { method: 'POST', body: { userId: otpCtx.userId, purpose: otpCtx.purpose, code: $('#f_code').value } });
    token = r.token; localStorage.setItem('token', token); await load(false); page = (typeof ADMIN_ROUTE !== 'undefined' && ADMIN_ROUTE) ? 'admin' : 'modes'; render();
  } catch (e) { toast(e.message); }
}
async function doResend() {
  try { await api('/api/resend-otp', { method: 'POST', body: otpCtx }); toast('✅'); } catch (e) { toast(e.message); }
}
async function doLogout() { try { await api('/api/logout', { method: 'POST' }); } catch {} token = ''; localStorage.removeItem('token'); me = null; page = 'login'; render(); }

function walletPage() {
  const methods = state.paymentMethods || [];
  return `<h2>${t('wallet')}</h2><div class="card"><div class="big">৳${me.user.balance}</div>${t('balance')}</div>
  <div class="grid"><div class="card"><h3>${t('deposit')}</h3>
    ${methods.map(m => `<p><b>${esc(m.name)}:</b> ${esc(m.number)} <span class="muted">${esc(m.instructions)}</span></p>`).join('') || '<p class="muted">—</p>'}
    <label>${t('method')}</label><select id="d_method">${methods.map(m => `<option>${esc(m.name)}</option>`).join('')}</select>
    <label>${t('amount')}</label><input id="d_amount" type="number">
    <label>${t('sender')}</label><input id="d_sender">
    <label>${t('trxid')}</label><input id="d_trxid">
    <button class="btn" onclick="doDeposit()">${t('submit')}</button></div>
  <div class="card"><h3>${t('withdraw')}</h3>
    <label>${t('method')}</label><select id="w_method">${methods.map(m => `<option>${esc(m.name)}</option>`).join('')}</select>
    <label>${t('amount')}</label><input id="w_amount" type="number">
    <label>${t('yourNumber')}</label><input id="w_number">
    <button class="btn" onclick="doWithdraw()">${t('submit')}</button></div></div>
  <div class="card"><h3>${t('history')}</h3><table>${me.transactions.map(x => `<tr><td>${esc(x.type)}</td><td>৳${x.amount}</td><td>${esc(x.status)}</td><td class="muted">${esc((x.created_at || '').slice(0, 10))}</td></tr>`).join('')}</table></div>`;
}
async function doDeposit() { try { await api('/api/deposit', { method: 'POST', body: { method: depositMethod, amount: $('#d_amount').value, sender: $('#d_sender').value, trxid: $('#d_trxid').value } }); toast('✅'); await load(); } catch (e) { toast(e.message); } }
async function doWithdraw() { try { await api('/api/withdraw', { method: 'POST', body: { method: $('#w_method').value, amount: $('#w_amount').value, number: $('#w_number').value } }); toast('✅'); await load(); } catch (e) { toast(e.message); } }

function profilePage() {
  const u = me.user;
  return `<div class="card"><h2>${esc(u.name)} <span class="badge ${u.role}">${u.role}</span></h2>
    <p class="muted">${u.playerId} · @${esc(u.username)} · ${esc(u.email)} · ${esc(u.phone)}</p>
    <div class="grid">
      <div class="card"><div class="big">৳${u.balance}</div>${t('balance')}</div>
      <div class="card"><div class="big">${me.globalRank ? '#' + me.globalRank : '—'}</div>${t('rank')}</div>
      <div class="card"><div class="big">${u.level}</div>${t('level')} · ${u.xp} XP</div>
      <div class="card"><div class="big">৳${u.verifiedWinnings}</div>${t('winnings')}</div>
      <div class="card"><div class="big">${u.matches}</div>Matches</div>
      <div class="card"><div class="big">${u.kills}</div>Kills</div>
      <div class="card"><div class="big">${u.wins}</div>Wins (Booyah)</div>
    </div>
    <p>${me.achievements.map(a => `<span class="badge">🏆 ${a}</span>`).join(' ')}</p>
    <label>Free Fire UID</label><input id="p_ff" value="${esc(u.ffUid || '')}">
    <button class="btn small" onclick="saveProfile()">${t('submit')}</button>
    ${(u.role === 'admin' || u.role === 'owner') ? `<button class="btn small" onclick="showPage('admin')">${t('admin')}</button>` : ''}
    <button class="btn small danger" onclick="doLogout()">${t('logout')}</button></div>
  <div class="card"><h3>${t('tournaments')}</h3><table>
    ${me.myEntries.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.mode)}</td><td>${e.room_id ? 'Room: <b>' + esc(e.room_id) + '</b> / ' + esc(e.room_pass) : '<span class="muted">Room ID শীঘ্রই</span>'}</td><td>${e.position ? '#' + e.position + ' · ' + e.kills + ' kills' : esc(e.tstatus)}</td></tr>`).join('')}
  </table></div>
  <div class="card"><h3>${t('support')}</h3>
    <select id="s_kind"><option value="payment">Payment</option><option value="tournament">Tournament</option><option value="refund">Refund</option><option value="general">General</option></select>
    <textarea id="s_msg" rows="3"></textarea>
    <button class="btn small" onclick="sendTicket()">${t('submit')}</button></div>`;
}
async function saveProfile() { try { await api('/api/profile', { method: 'POST', body: { ffUid: $('#p_ff').value } }); toast('✅'); await load(); } catch (e) { toast(e.message); } }
async function sendTicket() { try { await api('/api/ticket', { method: 'POST', body: { kind: $('#s_kind').value, message: $('#s_msg').value } }); toast('✅'); } catch (e) { toast(e.message); } }

let adminState = null;
let adminTab = 'dashboard';
function setAdminTab(tab) {
  adminTab = tab;
  document.querySelectorAll('[data-admin-tab]').forEach(b => b.classList.toggle('on', b.dataset.adminTab === tab));
  document.querySelectorAll('[data-admin-section]').forEach(s => { s.style.display = s.dataset.adminSection === tab ? '' : 'none'; });
  const wrap = document.querySelector('.adminWrap');
  if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function auditActionLabel(action) {
  const map = {
    signup: ['নতুন অ্যাকাউন্ট', 'New account'], gift: ['গিফট', 'Gift'],
    create_tournament: ['ম্যাচ তৈরি', 'Match created'], update_tournament: ['ম্যাচ আপডেট / রুম সেট', 'Match updated / room set'],
    delete_tournament: ['ম্যাচ মুছে ফেলা', 'Match deleted'], results: ['রেজাল্ট ও প্রাইজ', 'Results & prizes'],
    deposit_approve: ['ডিপোজিট অনুমোদন', 'Deposit approved'], deposit_reject: ['ডিপোজিট বাতিল', 'Deposit rejected'],
    withdraw_paid: ['উইথড্র পরিশোধ', 'Withdrawal paid'], withdraw_reject: ['উইথড্র বাতিল', 'Withdrawal rejected'],
    payment_method: ['পেমেন্ট মেথড সেভ', 'Payment method saved'], payment_method_remove: ['পেমেন্ট মেথড রিমুভ', 'Payment method removed'],
    customize: ['সাজানো / কাস্টমাইজ সেভ', 'Customize saved'], support_config: ['সাপোর্ট সেটিং', 'Support setting'],
    role_admin: ['অ্যাডমিন করা হয়েছে', 'Promoted to Admin'], role_player: ['অ্যাডমিন সরানো হয়েছে', 'Admin removed'],
    adjust_balance: ['ব্যালেন্স অ্যাডজাস্ট', 'Balance adjusted'], player_status: ['প্লেয়ার স্ট্যাটাস বদল', 'Player status changed']
  };
  const m = map[action];
  return m ? L(m[0], m[1]) : String(action || '').replace(/_/g, ' ');
}
function auditDetailHtml(detail) {
  const raw = String(detail || '').trim();
  if (!raw) return '';
  /* Customize audit rows store a JSON blob — show readable lines, never raw JSON. */
  if (raw.startsWith('{')) {
    try {
      const obj = JSON.parse(raw);
      const labels = {
        supportEnabled: ['সাপোর্ট বাটন', 'Support button'], leaderboardEnabled: ['লিডারবোর্ড', 'Leaderboard'],
        referEnabled: ['রেফার ও আয়', 'Refer & Earn'], giftEnabled: ['গিফট', 'Gift'],
        announcementsEnabled: ['ঘোষণা', 'Announcements'], maintenance: ['মেইনটেন্যান্স', 'Maintenance'],
        maintenanceMessage: ['মেইনটেন্যান্স বার্তা', 'Maintenance message'],
        statDownloads: ['ডাউনলোড কার্ড', 'Downloads card'], statPlayers: ['প্লেয়ার কার্ড', 'Players card'],
        statSupport: ['সাপোর্ট কার্ড', 'Support card'], statModes: ['মোড কার্ড', 'Modes card'],
        headlineBn: ['বড় লেখা (বাংলা)', 'Headline (Bengali)'], headlineEn: ['বড় লেখা (English)', 'Headline (English)'],
        taglineBn: ['ট্যাগলাইন (বাংলা)', 'Tagline (Bengali)'], taglineEn: ['ট্যাগলাইন (English)', 'Tagline (English)'],
        downloadTextBn: ['ডাউনলোড বাটন (বাংলা)', 'Download button (Bengali)'], downloadTextEn: ['ডাউনলোড বাটন (English)', 'Download button (English)'],
        rulesText: ['নিয়মকানুনের লেখা', 'Rules text'], disabledModes: ['বন্ধ মোড', 'Disabled modes']
      };
      const lines = Object.entries(obj).map(([k, v]) => {
        const lab = labels[k] ? L(labels[k][0], labels[k][1]) : k.replace(/([A-Z])/g, ' $1');
        let val;
        if (v === true) val = L('চালু ✅', 'On ✅');
        else if (v === false) val = L('বন্ধ ❌', 'Off ❌');
        else if (Array.isArray(v)) val = v.length ? v.join(', ') : L('কোনোটা না', 'None');
        else val = String(v == null ? '' : v) || L('(খালি)', '(empty)');
        if (val.length > 140) val = val.slice(0, 140) + '…';
        return `<div class="adminKv"><span>${esc(lab)}</span><b>${esc(val)}</b></div>`;
      }).join('');
      return `<div class="auditDetail">${lines}</div>`;
    } catch (e) {
      /* Detail may be truncated JSON (server caps length) — read key:value pairs. */
      const pairs = [...raw.matchAll(/"([A-Za-z]+)":\s*(true|false|"([^"]*)"|\[[^\]]*\])/g)];
      if (pairs.length) {
        const labels2 = {
          supportEnabled: ['সাপোর্ট বাটন', 'Support button'], leaderboardEnabled: ['লিডারবোর্ড', 'Leaderboard'],
          referEnabled: ['রেফার ও আয়', 'Refer & Earn'], giftEnabled: ['গিফট', 'Gift'],
          announcementsEnabled: ['ঘোষণা', 'Announcements'], maintenance: ['মেইনটেন্যান্স', 'Maintenance'],
          maintenanceMessage: ['মেইনটেন্যান্স বার্তা', 'Maintenance message'],
          statDownloads: ['ডাউনলোড কার্ড', 'Downloads card'], statPlayers: ['প্লেয়ার কার্ড', 'Players card'],
          statSupport: ['সাপোর্ট কার্ড', 'Support card'], statModes: ['মোড কার্ড', 'Modes card'],
          headlineBn: ['বড় লেখা (বাংলা)', 'Headline (Bengali)'], headlineEn: ['বড় লেখা (English)', 'Headline (English)'],
          taglineBn: ['ট্যাগলাইন (বাংলা)', 'Tagline (Bengali)'], taglineEn: ['ট্যাগলাইন (English)', 'Tagline (English)'],
          downloadTextBn: ['ডাউনলোড বাটন (বাংলা)', 'Download button (Bengali)'], downloadTextEn: ['ডাউনলোড বাটন (English)', 'Download button (English)'],
          rulesText: ['নিয়মকানুনের লেখা', 'Rules text'], disabledModes: ['বন্ধ মোড', 'Disabled modes']
        };
        const lines = pairs.map(m => {
          const lab = labels2[m[1]] ? L(labels2[m[1]][0], labels2[m[1]][1]) : m[1].replace(/([A-Z])/g, ' $1');
          let val = m[2] === 'true' ? L('চালু ✅', 'On ✅') : m[2] === 'false' ? L('বন্ধ ❌', 'Off ❌')
            : m[2].startsWith('[') ? (m[2].replace(/[\[\]"]/g, '').trim() || L('কোনোটা না', 'None'))
            : (m[3] || L('(খালি)', '(empty)'));
          if (val.length > 140) val = val.slice(0, 140) + '…';
          return `<div class="adminKv"><span>${esc(lab)}</span><b>${esc(val)}</b></div>`;
        }).join('');
        return `<div class="auditDetail">${lines}</div>`;
      }
    }
  }
  return `<div class="auditDetailPlain">${esc(raw)}</div>`;
}
function adminDate(v) {
  if (!v) return '';
  const d = new Date(String(v).replace(' ', 'T') + (String(v).includes('Z') || String(v).includes('+') ? '' : 'Z'));
  if (isNaN(d)) return String(v).slice(0, 16);
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
async function adminPage() {
  if (!adminState) { try { adminState = await api('/api/admin/state'); } catch (e) { return `<p>${esc(e.message)}</p>`; } }
  const a = adminState, isOwner = me.user.role === 'owner';
  const pendDep = a.deposits.filter(d => d.status === 'pending').length;
  const pendWd = a.withdrawals.filter(w => w.status === 'pending').length;
  const openTickets = (a.tickets || []).filter(x => x.status !== 'closed').length;
  const tabs = [
    ['dashboard', '🏠 ' + L('ড্যাশবোর্ড', 'Dashboard')],
    ['tournaments', '🏆 ' + L('ম্যাচ', 'Tournaments')],
    ['deposits', '💰 ' + L('ডিপোজিট', 'Deposits') + (pendDep ? ` (${pendDep})` : '')],
    ['withdrawals', '💸 ' + L('উইথড্র', 'Withdrawals') + (pendWd ? ` (${pendWd})` : '')],
    ['players', '👥 ' + L('প্লেয়ার', 'Players')],
    ['customize', '🎛 ' + L('সাজানো', 'Customize')],
    ['payment', '💳 ' + L('পেমেন্ট', 'Payment')],
    ['support', '🆘 ' + L('সাপোর্ট', 'Support') + (openTickets ? ` (${openTickets})` : '')],
    ['announcement', '📢 ' + L('ঘোষণা', 'Announcement')]
  ];
  if (isOwner) tabs.push(['audit', '📜 ' + L('অডিট লগ', 'Audit Log')]);
  if (!tabs.some(([k]) => k === adminTab)) adminTab = 'dashboard';
  const sec = (key, inner) => `<section class="adminSection" data-admin-section="${key}" style="display:${adminTab === key ? '' : 'none'}">${inner}</section>`;
  const empty = msg => `<p class="muted adminEmpty">${msg}</p>`;
  const statusBadge = s => `<span class="badge adminStatus ${esc(s)}">${esc(s)}</span>`;

  const dashboard = `
  <div class="adminStats">
    <button class="card adminStat" onclick="setAdminTab('players')"><div class="big">${a.players.length}</div>${L('প্লেয়ার', 'Players')}</button>
    <button class="card adminStat" onclick="setAdminTab('deposits')"><div class="big">${pendDep}</div>${L('পেন্ডিং ডিপোজিট', 'Pending Deposits')}</button>
    <button class="card adminStat" onclick="setAdminTab('withdrawals')"><div class="big">${pendWd}</div>${L('পেন্ডিং উইথড্র', 'Pending Withdrawals')}</button>
    <button class="card adminStat" onclick="setAdminTab('tournaments')"><div class="big">${a.tournaments.length}</div>${L('ম্যাচ', 'Tournaments')}</button>
  </div>
  <div class="card"><h3>${L('দ্রুত কাজ', 'Quick Actions')}</h3>
    <div class="adminBtnRow">
      <button class="btn small" onclick="setAdminTab('tournaments')">🏆 ${L('নতুন ম্যাচ / রুম আইডি', 'New Match / Room ID')}</button>
      <button class="btn small" onclick="setAdminTab('deposits')">💰 ${L('ডিপোজিট যাচাই', 'Review Deposits')}</button>
      <button class="btn small" onclick="setAdminTab('withdrawals')">💸 ${L('উইথড্র যাচাই', 'Review Withdrawals')}</button>
      <button class="btn small" onclick="setAdminTab('customize')">🎛 ${L('সাজানো / মেইনটেন্যান্স', 'Customize / Maintenance')}</button>
      <button class="btn small" onclick="setAdminTab('announcement')">📢 ${L('ঘোষণা দিন', 'Announcement')}</button>
    </div>
    <p class="muted">${L('উপরের ট্যাব থেকে যেকোনো অংশে যান — সবকিছু আলাদা আলাদা সাজানো আছে।', 'Use the tabs above — everything is organized in its own section.')}</p>
  </div>`;

  const tournaments = `
  <div class="card"><h3>${L('নতুন ম্যাচ তৈরি', 'Create Tournament')}</h3>
    <label>${L('ম্যাচের নাম', 'Match name')}</label>
    <input id="a_name" placeholder="${L('ম্যাচের নাম', 'Name')}">
    <label>${L('মোড', 'Mode')}</label>
    <select id="a_mode" onchange="onAdminModeChange()">${state.modes.map(m => `<option>${m}</option>`).join('')}</select>
    <div class="adminFormGrid">
      <div><label>${L('এন্ট্রি ফি (৳)', 'Entry fee (৳)')}</label><input id="a_entry" type="number" placeholder="0"></div>
      <div><label>${L('স্লট', 'Slots')}</label><input id="a_slots" type="number" placeholder="48" value="48"></div>
      <div><label>${L('১ম প্রাইজ (৳)', '1st prize (৳)')}</label><input id="a_p1" type="number" placeholder="0"></div>
      <div><label>${L('২য় প্রাইজ (৳)', '2nd prize (৳)')}</label><input id="a_p2" type="number" placeholder="0"></div>
      <div><label>${L('৩য় প্রাইজ (৳)', '3rd prize (৳)')}</label><input id="a_p3" type="number" placeholder="0"></div>
      <div><label>${L('প্রতি কিল (৳)', 'Per kill (৳)')}</label><input id="a_kill" type="number" placeholder="0"></div>
    </div>
    <label>${L('ম্যাচ শুরুর তারিখ ও সময় (কাউন্টডাউন এই সময় পর্যন্ত চলবে)', 'Match start date & time (countdown runs until this time)')}</label>
    <input id="a_start" type="datetime-local" required>
    <label>${L('ম্যাপ', 'Map')}</label>
    <select id="a_map">${mapOptionsHtml(state.modes[0] || 'Solo BR', mapsForMode(state.modes[0] || 'Solo BR')[0])}</select>
    <label>${L('নিয়ম (খালি রাখলে ডিফল্ট নিয়ম)', 'Rules (empty = default rules)')}</label>
    <textarea id="a_rules" placeholder="${L('নিয়ম', 'Rules')}" rows="2"></textarea>
    <button class="btn adminFullBtn" onclick="adminCreate()">${L('ম্যাচ তৈরি করুন', 'Create Match')}</button></div>
  <div class="card"><h3>${L('সব ম্যাচ / রুম / রেজাল্ট', 'Tournaments / Room / Results')}</h3>
    ${a.tournaments.length ? a.tournaments.map(x => `<details class="adminMatch"><summary><span class="adminMatchTitle"><b>${esc(x.name)}</b><span class="muted">${esc(x.mode)} · ${x.entries.length}/${x.slots} ${L('জন', 'joined')}</span></span>${statusBadge(x.status)}</summary>
      <label>${L('ম্যাচ শুরুর তারিখ ও সময় (কাউন্টডাউন)', 'Match start date & time (countdown)')}</label>
      <input id="start_${x.id}" type="datetime-local" value="${dhakaInputValue(x.starts_at)}">
      <label>${L('ম্যাপ', 'Map')} (${esc(x.mode)})</label>
      <select id="map_${x.id}">${mapOptionsHtml(x.mode, x.map || mapsForMode(x.mode)[0])}</select>
      <div class="adminFormGrid">
        <div><label>Room ID</label><input id="room_${x.id}" placeholder="Room ID" value="${esc(x.room_id || '')}"></div>
        <div><label>Room Password</label><input id="rpass_${x.id}" placeholder="Room Password" value="${esc(x.room_pass || '')}"></div>
      </div>
      <label>${L('ম্যাচের অবস্থা', 'Match status')}</label>
      <select id="rstatus_${x.id}">${[['open',L('open — জয়েন চালু','open — join open')],['closed',L('closed — জয়েন বন্ধ (Close)','closed — join closed')],['live','live'],['completed','completed'],['cancelled',L('cancelled — ম্যাচ বাতিল, টাকা ফেরত','cancelled — match cancelled, fees refunded')]].map(([s,label]) => `<option value="${s}" ${x.status === s ? 'selected' : ''}>${label}</option>`).join('')}</select>
      <div class="adminBtnRow">
        <button class="btn small" onclick="adminUpdate(${x.id})">${L('রুম / অবস্থা সেভ', 'Save Room/Status')}</button>
        <button class="btn small danger" onclick="adminDeleteMatch(${x.id})">🗑 ${L('ম্যাচ মুছুন', 'Delete Match')}</button>
      </div>
      <p class="muted">${L('Close করলে শুধু জয়েন বন্ধ হবে, ম্যাচ থাকবে। Cancel করলে জয়েন করা সবার এন্ট্রি ফি ফেরত যাবে, ম্যাচ থাকবে। Delete করলে ম্যাচ পুরোপুরি মুছে যাবে — যেন কখনো ছিলই না; জয়েন করা থাকলে আগে সবার এন্ট্রি ফি ওয়ালেটে ফেরত যাবে। রুম আইডি/পাসওয়ার্ড সেভ করলেই জয়েন করা প্লেয়ারদের কাছে নোটিফিকেশন যাবে।','Close only stops joining, the match stays. Cancel refunds all entry fees, the match stays. Delete removes the match completely as if it never existed; joined players get their entry fees refunded first. Saving Room ID/Password notifies joined players.')}</p>
      <h4 class="adminSubHead">${L('জয়েন করা প্লেয়ার ও রেজাল্ট', 'Joined players & results')} (${x.entries.length})</h4>
      ${x.entries.length ? x.entries.map(e => `<div class="adminItem">
        <div class="adminItemHead"><b>${esc(e.player_id)}</b><span>@${esc(e.username)}</span></div>
        <div class="muted adminWrapText">${e.team_size===4?'Squad':e.team_size===2?'Duo':'Solo'}: ${esc(String(e.game_names||'').split('\n').join(', '))} · ৳${e.entry_total||x.entry_fee}</div>
        <div class="adminFormGrid">
          <div><label>${L('পজিশন', 'Position')}</label><input id="pos_${x.id}_${e.user_id}" type="number" placeholder="Pos" value="${e.position || ''}"></div>
          <div><label>${L('কিল', 'Kills')}</label><input id="kill_${x.id}_${e.user_id}" type="number" placeholder="Kills" value="${e.kills || 0}"></div>
        </div></div>`).join('') : empty(L('এখনো কেউ জয়েন করেনি।', 'No one has joined yet.'))}
      ${x.entries.length ? `<button class="btn adminFullBtn" onclick="adminResults(${x.id},[${x.entries.map(e => e.user_id).join(',')}])">${L('রেজাল্ট যাচাই ও প্রাইজ দিন', 'Verify Results & Pay')}</button>` : ''}
    </details>`).join('') : empty(L('এখনো কোনো ম্যাচ তৈরি হয়নি। উপরে থেকে প্রথম ম্যাচ তৈরি করুন।', 'No matches yet. Create the first match above.'))}</div>`;

  const deposits = `<div class="card"><h3>💰 ${L('ডিপোজিট রিকোয়েস্ট', 'Deposit Requests')}</h3>
    ${a.deposits.length ? a.deposits.map(d => `<div class="adminItem">
      <div class="adminItemHead"><b>${esc(d.player_id)}</b><span>@${esc(d.username)}</span>${statusBadge(d.status)}</div>
      <div class="adminKv"><span>${L('মেথড ও পরিমাণ', 'Method & amount')}</span><b>${esc(d.method)} · ৳${d.amount}</b></div>
      <div class="adminKv"><span>${L('পাঠানো নম্বর', 'Sender number')}</span><b>${esc(d.sender)}</b></div>
      <div class="adminKv"><span>TrxID</span><b class="adminBreak">${esc(d.trxid)}</b></div>
      ${d.created_at ? `<div class="adminKv"><span>${L('সময়', 'Time')}</span><b>${esc(adminDate(d.created_at))}</b></div>` : ''}
      ${d.status === 'pending' ? `<div class="adminBtnRow"><button class="btn small" onclick="reviewDep(${d.id},'approve')">✅ ${L('অনুমোদন', 'Approve')}</button><button class="btn small danger" onclick="reviewDep(${d.id},'reject')">❌ ${L('বাতিল', 'Reject')}</button></div>` : ''}
    </div>`).join('') : empty(L('কোনো ডিপোজিট রিকোয়েস্ট নেই।', 'No deposit requests.'))}</div>`;

  const withdrawals = `<div class="card"><h3>💸 ${L('উইথড্র রিকোয়েস্ট', 'Withdrawal Requests')}</h3>
    ${a.withdrawals.length ? a.withdrawals.map(w => `<div class="adminItem">
      <div class="adminItemHead"><b>${esc(w.player_id)}</b><span>@${esc(w.username)}</span>${statusBadge(w.status)}</div>
      <div class="adminKv"><span>${L('মেথড ও পরিমাণ', 'Method & amount')}</span><b>${esc(w.method)} · ৳${w.amount}</b></div>
      <div class="adminKv"><span>${L('টাকা পাঠানোর নম্বর', 'Send money to')}</span><b class="adminBreak">${esc(w.number)}</b></div>
      ${w.created_at ? `<div class="adminKv"><span>${L('সময়', 'Time')}</span><b>${esc(adminDate(w.created_at))}</b></div>` : ''}
      ${w.status === 'pending' ? `<div class="adminBtnRow"><button class="btn small" onclick="reviewWd(${w.id},'approve')">✅ ${L('টাকা পাঠানো হয়েছে', 'Paid')}</button><button class="btn small danger" onclick="reviewWd(${w.id},'reject')">❌ ${L('বাতিল', 'Reject')}</button></div>` : ''}
    </div>`).join('') : empty(L('কোনো উইথড্র রিকোয়েস্ট নেই।', 'No withdrawal requests.'))}</div>`;

  const players = `
  ${isOwner ? `<div class="card"><h3>${L('অ্যাডমিন ম্যানেজমেন্ট (শুধু Owner)', 'Admin Management (Owner only)')}</h3>
    <label>${L('প্লেয়ার আইডি বা ইউজারনেম', 'Player ID or username')}</label>
    <input id="role_pid" placeholder="Player ID (NE-100002) or username">
    <div class="adminBtnRow">
      <button class="btn small" onclick="setRole('promote')">${L('অ্যাডমিন করুন', 'Make Admin')}</button>
      <button class="btn small danger" onclick="setRole('remove')">${L('অ্যাডমিন সরান', 'Remove Admin')}</button>
    </div></div>` : ''}
  <div class="card"><h3>👥 ${L('সব প্লেয়ার', 'All Players')} (${a.players.length})</h3>
    ${a.players.length ? a.players.map(p => `<div class="adminItem">
      <div class="adminItemHead"><b>${esc(p.player_id)}</b><span>@${esc(p.username)}</span><span class="badge ${esc(p.role)}">${esc(p.role)}</span></div>
      ${p.name ? `<div class="adminKv"><span>${L('নাম', 'Name')}</span><b>${esc(p.name)}</b></div>` : ''}
      <div class="adminKv"><span>${L('ব্যালেন্স', 'Balance')}</span><b>৳${p.balance}</b></div>
      <div class="adminKv"><span>${L('অবস্থা', 'Status')}</span><b>${esc(p.status)}</b></div>
    </div>`).join('') : empty(L('কোনো প্লেয়ার নেই।', 'No players.'))}</div>`;

  const payment = isOwner ? `<div class="card"><h3>💳 ${L('পেমেন্ট মেথড (bKash / Nagad / Rocket)', 'Payment Methods (bKash / Nagad / Rocket)')}</h3>
    <p class="muted">${L('যে মেথডে নম্বর দিয়ে চালু (Active) করবেন, শুধু সেটাই প্লেয়াররা দেখবে। নম্বর না দিলে বা বন্ধ/রিমুভ করলে প্লেয়ারদের কাছে দেখাবে না, পরে আবার যোগ করা যাবে।', 'Players only see methods that have a number and are Active. No number, inactive or removed = hidden from players; you can add it again anytime.')}</p>
    ${['bKash','Nagad','Rocket'].map(slot => { const m = (a.paymentMethods || []).find(x => x.name === slot) || { number: '', instructions: '', active: 0 }; const key = slot.toLowerCase(); return `
    <div class="pmSlot">
      <div class="pmSlotHead"><b>${slot}</b>
        <label class="pmToggle"><input type="checkbox" id="pm_active_${key}" ${m.active ? 'checked' : ''} onchange="savePm('${slot}')">
        <span class="pmSlider"></span><span>${L('চালু', 'Active')}</span></label></div>
      <label>${slot} ${L('নম্বর', 'Number')}</label>
      <input id="pm_number_${key}" placeholder="${slot} Number" value="${esc(m.number || '')}">
      <label>${L('নির্দেশনা', 'Instructions')}</label>
      <input id="pm_inst_${key}" placeholder="Instructions (Send Money)" value="${esc(m.instructions || '')}">
      <div class="adminBtnRow">
        <button class="btn small" onclick="savePm('${slot}')">${m.number ? L('আপডেট', 'Update') : L('সেভ', 'Save')}</button>
        <button class="btn small danger" onclick="removePm('${slot}')">${L('রিমুভ', 'Remove')}</button>
      </div>
      <span class="badge">${m.active && m.number ? L('প্লেয়াররা দেখছে', 'Visible to players') : L('প্লেয়ারদের কাছে লুকানো', 'Hidden from players')}</span>
    </div>`; }).join('')}
    <h3>${L('টেস্ট ইমেইল', 'Test Email')}</h3>
    <button class="btn small" onclick="testEmail()">${L('আমাকে টেস্ট ইমেইল পাঠান', 'Send test email to me')}</button></div>`
    : `<div class="card"><h3>💳 ${L('পেমেন্ট মেথড', 'Payment Methods')}</h3><p class="muted">${L('পেমেন্ট মেথড শুধু Owner বদলাতে পারবেন।', 'Only the Owner can change payment methods.')}</p></div>`;

  const customize = `<div class="card"><h3>🎛 ${L('সাজানো / কাস্টমাইজ (সব অপশনাল)', 'Customize (everything optional)')}</h3>
    <p class="muted">${L('যা চালু রাখবেন প্লেয়াররা শুধু সেটাই দেখবে। বন্ধ করলে লুকিয়ে যাবে, পরে আবার চালু করা যাবে — কিছুই আটকে থাকবে না। পেমেন্ট মেথড পেমেন্ট ট্যাবে, সাপোর্ট লিংক সাপোর্ট ট্যাবে আছে।', 'Players only see what you keep ON. Turn anything off to hide it, turn it back on anytime — nothing is stuck. Payment methods are in the Payment tab, support link in the Support tab.')}</p>
    ${(() => { const c = a.customize || {}; const tg = (k, label) => `<label class="czToggle"><input type="checkbox" id="cz_${k}" ${c[k] === false ? '' : 'checked'}> ${label}</label>`;
      const tgOff = (k, label) => `<label class="czToggle"><input type="checkbox" id="cz_${k}" ${c[k] ? 'checked' : ''}> ${label}</label>`;
      return `<div class="czGrid">
      ${tg('supportEnabled', L('সাপোর্ট বাটন', 'Support button'))}
      ${tg('leaderboardEnabled', L('লিডারবোর্ড', 'Leaderboard'))}
      ${tg('referEnabled', L('রেফার ও আয়', 'Refer & Earn'))}
      ${tg('giftEnabled', L('গিফট', 'Gift'))}
      ${tg('announcementsEnabled', L('ঘোষণা', 'Announcements'))}
      ${tg('statDownloads', L('ওয়েবসাইটে ডাউনলোড সংখ্যা কার্ড', 'Website Downloads card'))}
      ${tg('statPlayers', L('ওয়েবসাইটে প্লেয়ার সংখ্যা কার্ড', 'Website Players card'))}
      ${tg('statSupport', L('ওয়েবসাইটে ২৪/৭ সাপোর্ট কার্ড', 'Website 24/7 Support card'))}
      ${tg('statModes', L('ওয়েবসাইটে মোড সংখ্যা কার্ড', 'Website Modes card'))}
      ${tgOff('maintenance', '🛠 ' + L('মেইনটেন্যান্স মোড (প্লেয়ারদের জন্য অ্যাপ বন্ধ)', 'Maintenance mode (app closed for players)'))}
      </div>
      <label>${L('মেইনটেন্যান্স বার্তা', 'Maintenance message')}</label><input id="cz_maintenanceMessage" value="${esc(c.maintenanceMessage || '')}" placeholder="${L('কিছুক্ষণ পর আবার চেষ্টা করুন', 'Please try again later')}">
      <label>${L('ওয়েবসাইটের বড় লেখা (বাংলা)', 'Website headline (Bengali)')}</label><input id="cz_headlineBn" value="${esc(c.headlineBn || '')}">
      <label>${L('ওয়েবসাইটের বড় লেখা (English)', 'Website headline (English)')}</label><input id="cz_headlineEn" value="${esc(c.headlineEn || '')}">
      <label>${L('ট্যাগলাইন (বাংলা)', 'Tagline (Bengali)')}</label><input id="cz_taglineBn" value="${esc(c.taglineBn || '')}">
      <label>${L('ট্যাগলাইন (English)', 'Tagline (English)')}</label><input id="cz_taglineEn" value="${esc(c.taglineEn || '')}">
      <label>${L('ডাউনলোড বাটনের লেখা (বাংলা)', 'Download button text (Bengali)')}</label><input id="cz_downloadTextBn" value="${esc(c.downloadTextBn || '')}">
      <label>${L('ডাউনলোড বাটনের লেখা (English)', 'Download button text (English)')}</label><input id="cz_downloadTextEn" value="${esc(c.downloadTextEn || '')}">
      <label>${L('নিয়মকানুনের লেখা (খালি রাখলে ডিফল্ট নিয়ম দেখাবে)', 'Rules text (empty = default rules)')}</label>
      <textarea id="cz_rulesText" rows="4">${esc(c.rulesText || '')}</textarea>
      <div class="menuLabel">${L('মোড চালু/বন্ধ (বন্ধ মোড প্লেয়াররা দেখবে না)', 'Modes on/off (disabled modes are hidden from players)')}</div>
      <div class="czGrid">${(a.allModes || []).map((m, i) => `<label class="czToggle"><input type="checkbox" id="cz_mode_${i}" data-mode="${esc(m)}" ${(c.disabledModes || []).includes(m) ? '' : 'checked'}> ${esc(m)}</label>`).join('')}</div>
      <button class="btn adminFullBtn" onclick="saveCustomize()">${L('সাজানো সেভ করুন', 'Save Customize')}</button>`; })()}
  </div>`;

  const support = `
  <div class="card"><h3>${L('সাপোর্ট অপশন (অপশনাল)', 'Support Option (optional)')}</h3>
    <p class="muted">${L('এখানে টেলিগ্রাম গ্রুপের লিংক সেভ করলে নিচের সাপোর্টে চাপ দিলেই প্লেয়াররা সরাসরি টেলিগ্রাম গ্রুপে চলে যাবে। লিংক না দিলে সাপোর্ট পেজ খুলবে।', 'Save your Telegram group link here and tapping Support at the bottom takes players straight to the Telegram group. With no link, the Support page opens.')}</p>
    <label>${L('বাটনের লেখা', 'Button label')}</label>
    <input id="sup_label" placeholder="${L('বাটনের লেখা (যেমন: Telegram Support)', 'Button label (e.g. Telegram Support)')}" value="${esc((a.support && a.support.label) || '')}">
    <label>${L('সাপোর্ট লিংক', 'Support link')}</label>
    <input id="sup_url" placeholder="https://t.me/+yourgroupinvite" value="${esc((a.support && a.support.url) || '')}">
    <div class="adminBtnRow">
      <button class="btn small" onclick="saveSupport()">${L('সেভ', 'Save')}</button>
      <button class="btn small danger" onclick="saveSupport(true)">${L('রিমুভ', 'Remove')}</button>
    </div>
    <span class="badge">${(a.support && a.support.url) ? L('প্লেয়াররা দেখছে', 'Visible to players') : L('প্লেয়ারদের কাছে লুকানো', 'Hidden from players')}</span></div>
  <div class="card"><h3>🆘 ${L('সাপোর্ট টিকিট', 'Support Tickets')}</h3>
    ${(a.tickets || []).length ? a.tickets.map(x => `<details class="adminMatch"><summary><span class="adminMatchTitle"><b>@${esc(x.username)}</b><span class="muted">${esc(x.kind)}</span></span>${statusBadge(x.status)}</summary>
      <p class="adminWrapText">${esc(x.message)}</p>
      ${x.reply ? `<p class="muted adminWrapText">${L('আপনার উত্তর', 'Your reply')}: ${esc(x.reply)}</p>` : ''}
      <label>${L('উত্তর লিখুন', 'Write reply')}</label>
      <input id="rep_${x.id}" placeholder="${L('উত্তর', 'Reply')}">
      <button class="btn small" onclick="replyTicket(${x.id})">${L('উত্তর পাঠান', 'Reply')}</button></details>`).join('')
      : empty(L('কোনো সাপোর্ট টিকিট নেই।', 'No support tickets.'))}</div>`;

  const announcement = `<div class="card"><h3>📢 ${L('ঘোষণা', 'Announcement')}</h3>
    <label>${L('শিরোনাম', 'Title')}</label>
    <input id="ann_t" placeholder="${L('শিরোনাম', 'Title')}">
    <label>${L('বিস্তারিত', 'Details')}</label>
    <textarea id="ann_b" rows="3"></textarea>
    <button class="btn adminFullBtn" onclick="postAnn()">${L('ঘোষণা প্রকাশ করুন', 'Publish')}</button>
    ${(a.announcements || []).length ? `<h4 class="adminSubHead">${L('আগের ঘোষণা', 'Previous announcements')}</h4>` +
      a.announcements.slice(0, 10).map(n => `<div class="adminItem"><div class="adminItemHead"><b>${esc(n.title || '')}</b></div>
        <div class="muted adminWrapText">${esc(n.body || '')}</div>
        ${n.created_at ? `<div class="muted">${esc(adminDate(n.created_at))}</div>` : ''}</div>`).join('') : ''}
  </div>`;

  const audit = isOwner ? `<div class="card"><h3>📜 ${L('অডিট লগ (শুধু Owner)', 'Audit Log (Owner only)')}</h3>
    <p class="muted">${L('কে কখন কী করেছে তার রেকর্ড, নতুনগুলো আগে।', 'Record of who did what and when, newest first.')}</p>
    ${(a.audit || []).length ? a.audit.slice(0, 50).map(x => `<div class="adminItem auditItem">
      <div class="adminItemHead"><b>${esc(auditActionLabel(x.action))}</b><span class="muted">${esc(adminDate(x.created_at))}</span></div>
      ${auditDetailHtml(x.detail)}
    </div>`).join('') : empty(L('এখনো কোনো রেকর্ড নেই।', 'No records yet.'))}</div>` : '';

  return `<div class="adminWrap">
  <h2 class="adminTitle">🛡 ${t('admin')}</h2>
  <div class="adminTabs">${tabs.map(([k, label]) => `<button class="adminTabBtn ${adminTab === k ? 'on' : ''}" data-admin-tab="${k}" onclick="setAdminTab('${k}')">${label}</button>`).join('')}</div>
  ${sec('dashboard', dashboard)}
  ${sec('tournaments', tournaments)}
  ${sec('deposits', deposits)}
  ${sec('withdrawals', withdrawals)}
  ${sec('players', players)}
  ${sec('customize', customize)}
  ${sec('payment', payment)}
  ${sec('support', support)}
  ${sec('announcement', announcement)}
  ${isOwner ? sec('audit', audit) : ''}
  </div>`;
}
async function refreshAdmin() { adminState = null; await load(false); render(); }
async function adminCreate() { if (!$('#a_start').value) return toastErr(L('ম্যাচ শুরুর তারিখ ও সময় সিলেক্ট করুন', 'Please select the match start date & time')); try { await api('/api/admin/tournament', { method: 'POST', body: { name: $('#a_name').value, mode: $('#a_mode').value,
  entryFee: $('#a_entry').value, slots: $('#a_slots').value, prize1: $('#a_p1').value, prize2: $('#a_p2').value, prize3: $('#a_p3').value,
  perKill: $('#a_kill').value, startsAt: $('#a_start').value, rules: $('#a_rules').value, map: ($('#a_map')||{}).value || mapsForMode($('#a_mode').value)[0] } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function adminUpdate(id) { try { await api('/api/admin/tournament/update', { method: 'POST', body: { id, startsAt: ($('#start_' + id) || {}).value || '', roomId: $('#room_' + id).value, roomPass: $('#rpass_' + id).value, status: $('#rstatus_' + id).value, map: ($('#map_' + id) || {}).value || '' } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function adminDeleteMatch(id) {
  const x = ((adminState && adminState.tournaments) || []).find(t => t.id === id);
  const entries = x ? x.entries : [];
  const refund = x && x.status !== 'cancelled' ? entries.reduce((s, e) => s + (e.entry_total > 0 ? e.entry_total : x.entry_fee * (e.team_size || 1)), 0) : 0;
  const msg = L(`"${x ? x.name : id}" ম্যাচটি পুরোপুরি মুছে ফেলবেন?\n\nজয়েন করা প্লেয়ার: ${entries.length} জন${refund > 0 ? `\nমোট ৳${refund} এন্ট্রি ফি তাদের ওয়ালেটে ফেরত যাবে।` : ''}\nম্যাচটি এমনভাবে মুছে যাবে যেন কখনো ছিলই না। এই কাজ ফেরানো যাবে না।`,
    `Delete match "${x ? x.name : id}" completely?\n\nJoined players: ${entries.length}${refund > 0 ? `\nTotal ৳${refund} entry fees will be refunded to their wallets.` : ''}\nThe match will be removed as if it never existed. This cannot be undone.`);
  if (!confirm(msg)) return;
  try { const r = await api('/api/admin/tournament/delete', { method: 'POST', body: { id } });
    toastOk(L('ম্যাচ মুছে ফেলা হয়েছে', 'Match deleted') + (r.refunded > 0 ? L(` · ৳${r.refunded} ফেরত দেওয়া হয়েছে`, ` · ৳${r.refunded} refunded`) : ''));
    refreshAdmin(); } catch (e) { toastErr(e.message); }
}
async function adminResults(tid, userIds) { try { await api('/api/admin/results', { method: 'POST', body: { tournamentId: tid,
  results: userIds.map(uid => ({ userId: uid, position: $('#pos_' + tid + '_' + uid).value, kills: $('#kill_' + tid + '_' + uid).value })) } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function reviewDep(id, action) { try { await api('/api/admin/review-deposit', { method: 'POST', body: { id, action } }); refreshAdmin(); } catch (e) { toast(e.message); } }
async function reviewWd(id, action) { try { await api('/api/admin/review-withdraw', { method: 'POST', body: { id, action } }); refreshAdmin(); } catch (e) { toast(e.message); } }
async function setRole(action) { try { const r = await api('/api/admin/role', { method: 'POST', body: { playerId: $('#role_pid').value, action } }); toast(r.playerId + ' → ' + r.role); refreshAdmin(); } catch (e) { toast(e.message); } }
async function savePm(slot) { const key = slot.toLowerCase();
  try { await api('/api/admin/payment-method', { method: 'POST', body: { slot, number: $('#pm_number_' + key).value, instructions: $('#pm_inst_' + key).value, active: $('#pm_active_' + key).checked } });
    toastOk(slot + L(' সেভ হয়েছে', ' saved')); refreshAdmin(); } catch (e) { toastErr(e.message); refreshAdmin(); } }
async function removePm(slot) {
  try { await api('/api/admin/payment-method', { method: 'POST', body: { slot, action: 'remove' } });
    toastOk(slot + L(' রিমুভ হয়েছে', ' removed')); refreshAdmin(); } catch (e) { toastErr(e.message); } }
async function testEmail() { try { await api('/api/admin/test-email', { method: 'POST', body: {} }); toast('✅'); } catch (e) { toast(e.message); } }
async function saveCustomize() {
  const body = {};
  for (const k of ['supportEnabled','leaderboardEnabled','referEnabled','giftEnabled','announcementsEnabled','maintenance','statDownloads','statPlayers','statSupport','statModes'])
    body[k] = $('#cz_' + k).checked;
  for (const k of ['maintenanceMessage','headlineBn','headlineEn','taglineBn','taglineEn','downloadTextBn','downloadTextEn','rulesText'])
    body[k] = $('#cz_' + k).value;
  body.disabledModes = [...document.querySelectorAll('[id^="cz_mode_"]')].filter(x => !x.checked).map(x => x.dataset.mode);
  try { await api('/api/admin/customize', { method: 'POST', body }); toastOk(L('সাজানো সেভ হয়েছে', 'Customize saved')); refreshAdmin(); }
  catch (e) { toastErr(e.message); }
}
async function saveSupport(remove) {
  try { await api('/api/admin/support', { method: 'POST', body: remove ? { action: 'remove' } : { label: $('#sup_label').value, url: $('#sup_url').value } });
    toastOk(remove ? L('সাপোর্ট রিমুভ হয়েছে', 'Support removed') : L('সাপোর্ট সেভ হয়েছে', 'Support saved')); refreshAdmin(); } catch (e) { toastErr(e.message); } }
async function postAnn() { try { await api('/api/admin/announcement', { method: 'POST', body: { title: $('#ann_t').value, body: $('#ann_b').value } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function replyTicket(id) { try { await api('/api/admin/reply-ticket', { method: 'POST', body: { id, reply: $('#rep_' + id).value } }); refreshAdmin(); } catch (e) { toast(e.message); } }

function staticPage(p) {
  const bn = lang === 'bn';
  const bodies = {
    rulesCustom: cz().rulesText || '',
    rules: bn ? 'প্রতিটি টুর্নামেন্টের নিয়ম ম্যাচ কার্ডে দেওয়া থাকবে। হ্যাক/চিট ব্যবহার করলে অ্যাকাউন্ট ব্যান হবে। রুম আইডি শুধু জয়েন করা প্লেয়ারদের জন্য।' : 'Each tournament rules are on its card. Hacking/cheating = ban. Room ID is only for joined players.',
    privacy: bn ? 'আপনার ইমেইল, নম্বর ও ওয়ালেটের তথ্য শুধু আপনার অ্যাকাউন্টের জন্য ব্যবহার হয়, অন্য প্লেয়াররা দেখতে পায় না।' : 'Your email, phone and wallet data are private to your account.',
    terms: bn ? 'টুর্নামেন্টে অংশ নিলে এই নিয়ম মেনে চলতে হবে। ভুল TrxID দিলে ডিপোজিট যোগ হবে না।' : 'By joining tournaments you accept these terms. Wrong TrxID deposits will not be credited.',
    help: bn ? 'সমস্যা হলে প্রোফাইল থেকে সাপোর্ট টিকিট খুলুন।' : 'Open a support ticket from your profile for help.'
  };
  return `<div class="card"><h2>${p}</h2><p style="white-space:pre-line">${esc(p === 'rules' && bodies.rulesCustom ? bodies.rulesCustom : (bodies[p] || ''))}</p></div>`;
}
async function load(rerender = true) {
  state = await api('/api/state'); bootDone();
  if (token) { try { me = await api('/api/me'); } catch { me = null; token = ''; localStorage.removeItem('token'); } }
  if (rerender) render();
}
async function render() {
  document.documentElement.lang = lang;
  $('#langBn').className = lang === 'bn' ? 'on' : ''; $('#langEn').className = lang === 'en' ? 'on' : '';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  $('#mainNav').innerHTML = navHtml(); $('#bottomNav').innerHTML = navHtml();
  $('#userChip').textContent = me ? `${me.user.playerId} · ৳${me.user.balance}` : '';
  if (!state) { $('#app').innerHTML = loadingHtml(); return; }
  let html = '';
  if (page === 'home') html = homePage();
  else if (page === 'tournaments') html = `<h2>${t('tournaments')}</h2><div class="grid">${state.tournaments.map(tournamentCard).join('') || '<p class="muted">—</p>'}</div>`;
  else if (page === 'ranking') html = `<h2>${t('ranking')}</h2><div class="card"><table><tr><th>#</th><th>${t('username')}</th><th>${t('winnings')}</th><th>Wins</th></tr>
    ${state.leaderboard.map((u, i) => `<tr><td>${i + 1}</td><td>@${esc(u.username)}</td><td>৳${u.verified_winnings}</td><td>${u.wins}</td></tr>`).join('')}</table></div>`;
  else if (page === 'login' || page === 'register') html = authPage(page);
  else if (page === 'otp') html = otpPage();
  else if (page === 'wallet' && me) html = walletPage();
  else if (page === 'profile' && me) html = profilePage();
  else if (page === 'admin' && me) html = await adminPage();
  else if (['rules','privacy','terms','help'].includes(page)) html = staticPage(page);
  else html = homePage();
  $('#app').innerHTML = html;
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
load().catch(e => { $('#app').innerHTML = loadingHtml(); });

/* ===== UI v2: Games-Club-style structure, original NE ESPORTS BD branding ===== */
let selectedMode = '', stmtFilter = 'all', stmtSearch = '', depositStep = 1, depositAmount = '', withdrawChannel = 'bKash', referTab = 'info', rankTab = 'weekly';
const L = (bn, en) => lang === 'bn' ? bn : en;
const cz = () => (state && state.customize) || {};
const money = n => '৳' + Number(n || 0).toFixed(2).replace(/\.00$/, '');
/* --- Toast / popup notifications --- */
function showToast(title, msg, kind) {
  let box = document.getElementById('toastBox');
  if (!box) { box = document.createElement('div'); box.id = 'toastBox'; document.body.appendChild(box); }
  const el = document.createElement('div');
  el.className = 'toastPop ' + (kind || 'success');
  el.innerHTML = '<div class="toastIcon">' + (kind === 'error' ? '!' : '✓') + '</div><div><div class="toastTitle"></div><div class="toastMsg"></div></div>';
  el.querySelector('.toastTitle').textContent = title;
  el.querySelector('.toastMsg').textContent = msg || '';
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 350); }, 3200);
}
const toastOk = msg => showToast(L('সফল', 'Success'), msg, 'success');
const toastErr = msg => showToast(L('সমস্যা হয়েছে', 'Error'), msg, 'error');
function toast(msg) { // override old toast: errors contain / or known words
  if (/ভুল|কম|নেই|বন্ধ|শেষ|Error|Wrong|Invalid|Insufficient|closed|full|taken|already|Wait|expired|not found|suspended/i.test(msg)) toastErr(msg);
  else toastOk(msg);
}
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  showToast(L('সফল', 'Success'), (label || 'UID') + L(' কপি হয়েছে', ' copied to clipboard'), 'success');
}
/* --- Select Mode --- */
/* Realistic battle-royale artwork per mode (original AI-generated, no copyrighted images) */
const MODE_IMG = {
  'BR Solo':'mode-thumb/br-solo.jpg?v=1', 'BR Duo':'mode-thumb/br-duo.jpg?v=1', 'BR Squad':'mode-thumb/br-squad.jpg?v=1', 'Pro League':'mode-thumb/pro-league.jpg?v=1', 'Survival':'mode-thumb/survival.jpg?v=1', 'CS 4 vs 4':'mode-thumb/cs-4-vs-4.jpg?v=1', 'CS 2 vs 2':'mode-thumb/cs-2-vs-2.jpg?v=1', 'CS 1 vs 1':'mode-thumb/cs-1-vs-1.jpg?v=1', 'Headshot CS 4 vs 4':'mode-thumb/headshot-cs-4-vs-4.jpg?v=1', 'Headshot CS 2 vs 2':'mode-thumb/headshot-cs-2-vs-2.jpg?v=1', 'Headshot CS 1 vs 1':'mode-thumb/headshot-cs-1-vs-1.jpg?v=1', 'Lone Wolf 1 vs 1':'mode-thumb/lone-wolf-1-vs-1.jpg?v=1', 'Lone Wolf 2 vs 2':'mode-thumb/lone-wolf-2-vs-2.jpg?v=1', 'Lone Wolf Headshot 1 vs 1':'mode-thumb/lone-wolf-headshot-1-vs-1.jpg?v=1', 'Lone Wolf Headshot 2 vs 2':'mode-thumb/lone-wolf-headshot-2-vs-2.jpg?v=1', 'Free Match':'mode-thumb/free-match.jpg?v=1', 'Lose To Win':'mode-thumb/lose-to-win.jpg?v=1',
  'Solo BR':'mode-thumb/br-solo.jpg?v=1', 'Duo BR':'mode-thumb/br-duo.jpg?v=1', 'Lone Wolf':'mode-thumb/lone-wolf-1-vs-1.jpg?v=1', 'CS Solo':'mode-thumb/cs-1-vs-1.jpg?v=1', 'CS Duo':'mode-thumb/cs-2-vs-2.jpg?v=1', 'CS Squad':'mode-thumb/cs-4-vs-4.jpg?v=1', 'Clash Squad':'mode-thumb/cs-4-vs-4.jpg?v=1', 'CS Headshot':'mode-thumb/headshot-cs-1-vs-1.jpg?v=1', 'Lose 2 Win':'mode-thumb/lose-to-win.jpg?v=1', 'Last Win':'mode-thumb/lose-to-win.jpg?v=1'
};
function modeArt(m) {
  const img = MODE_IMG[m] || 'mode-thumb/br-solo.jpg?v=1';
  return `<img class="modeSvg modeImg" src="/${img}" alt="${esc(m)}" loading="lazy">`;
}
let allModesOpen = false;
function openAllModes() { allModesOpen = true; render(); window.scrollTo(0, 0); }
function modesPage() {
  if (!allModesOpen) return `<button class="allModesGate" onclick="openAllModes()" aria-label="NE ESPORTS BD ALL MODES - Tap to open"><img src="/all-modes-box.jpg?v=1" alt="NE ESPORTS BD ALL MODES"></button>`;
  return `<div class="modeGrid">${state.modes.map(m => `<button class="modeCard" onclick="openMode('${m.replace(/'/g, "\\'")}')">${modeArt(m)}
    <div class="modeName">${esc(m.toUpperCase())}</div>
    <div class="modeCount">${(state.modeCounts && state.modeCounts[m]) || 0} ${L('টা ম্যাচ আছে', 'matches available')}</div></button>`).join('')}</div>`;
}
function openMode(m) { selectedMode = m; showPage('tournaments'); }
function tournamentsPage() {
  const list = selectedMode ? state.tournaments.filter(x => x.mode === selectedMode) : state.tournaments;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')">←</button><h2>${esc(selectedMode || t('tournaments'))}</h2></div>
  ${selectedMode ? `<button class="chip" onclick="selectedMode='';render()">${L('সব মোড', 'All modes')}</button>` : ''}
  <div class="grid">${list.map(tournamentCard).join('') || `<p class="muted">${L('এই মোডে এখন কোনো ম্যাচ নেই।', 'No matches in this mode right now.')}</p>`}</div>`;
}
/* --- Profile --- */
function menuRow(icon, label, pageName, badge) {
  return `<button class="menuRow" onclick="showPage('${pageName}')"><span class="menuIcon">${icon}</span><span>${label}</span>${badge ? `<span class="newBadge">${badge}</span>` : ''}<span class="chev">›</span></button>`;
}
function profilePage() {
  const u = me.user;
  return `<div class="profileHead"><div class="avatar">${esc((u.name || 'N').slice(0, 1).toUpperCase())}</div>
    <div><h2>${esc(u.name)} <span class="badge ${u.role}">${u.role}</span></h2>
    <div class="muted">${esc(u.phone || '')}</div><div class="muted">${esc(u.email)}</div>
    <div class="uidRow"><span>UID: ${esc(u.playerId)}</span>
      <button class="iconBtn" onclick="copyText('${esc(u.playerId)}','UID')" title="Copy">⧉</button>
      <button class="editBtn" onclick="document.getElementById('editBox').style.display='block'">✎ ${L('এডিট', 'Edit')}</button></div></div></div>
  <div id="editBox" class="card" style="display:none">
    <label>${t('name')}</label><input id="p_name" value="${esc(u.name)}">
    <label>${t('mobile')}</label><input id="p_phone" value="${esc(u.phone || '')}">
    <label>Free Fire UID</label><input id="p_ff" value="${esc(u.ffUid || '')}">
    <button class="btn small" onclick="saveProfile2()">${t('submit')}</button></div>
  <div class="balanceCard"><div class="muted">▣ ${L('উপলব্ধ ব্যালেন্স', 'AVAILABLE BALANCE')}</div>
    <div class="balanceRow"><div class="balanceBig">BDT ${Number(u.balance || 0).toFixed(2)}</div>
    <button class="addBtn" onclick="depositStep=1;showPage('deposit')">+ ADD</button></div>
    <div class="statRow"><span class="winPill">${L('জয়', 'Winning')}: <b>${Number(u.winningBalance || 0).toFixed(0)}</b></span>
    <span>✦ <b>${u.matches}</b><small>MATCHES</small></span>
    <span>👥 <b>${me.referrals || 0}</b><small>REFERRALS</small></span>
    <span>🏆 <b>${Number(u.verifiedWinnings || 0).toFixed(0)}</b><small>WINNINGS</small></span></div></div>
  <div class="menuLabel">ACCOUNT</div>
  ${menuRow('🔔', L('নোটিফিকেশন', 'Notifications') + (unreadCount() ? ' (' + unreadCount() + ')' : ''), 'notifications', unreadCount() ? String(unreadCount()) : '')}
  ${menuRow('👛', L('আমার ওয়ালেট', 'My Wallet'), 'wallet')}
  ${menuRow('⇄', L('সব স্টেটমেন্ট', 'All Statements'), 'statements')}
  ${cz().referEnabled === false ? '' : menuRow('🎁', L('রেফার ও আয়', 'Refer & Earn'), 'refer', 'NEW')}
  <div class="menuLabel">GAME CENTER</div>
  ${cz().leaderboardEnabled === false ? '' : menuRow('🏆', L('লিডারবোর্ড', 'Leaderboard'), 'ranking', 'NEW')}
  ${menuRow('🎮', L('মোড সিলেক্ট করুন', 'Select Mode'), 'modes')}
  <div class="menuLabel">MORE</div>
  ${menuRow('ℹ', L('শর্তাবলী', 'Terms and Conditions'), 'terms')}
  ${(state.support && state.support.url) ? `<a class="menuRow" href="${esc(state.support.url)}" target="_blank" rel="noopener" style="text-decoration:none"><span class="menuIcon">🎧</span><span>${esc(state.support.label || L('সাপোর্ট', 'Support'))}</span><span class="chev">›</span></a>` : ''}
  ${menuRow('✉', L('সাপোর্ট টিকিট', 'Support Ticket'), 'support')}
  <button class="menuRow" onclick="shareApp()"><span class="menuIcon">↗</span><span>${L('অ্যাপ শেয়ার করুন', 'Share App')}</span><span class="chev">›</span></button>
  ${(u.role === 'admin' || u.role === 'owner') ? menuRow('🛡', t('admin'), 'admin') : ''}
  <button class="menuRow dangerRow" onclick="doLogout()"><span class="menuIcon">⎋</span><span>${t('logout')}</span><span class="chev">›</span></button>
  <div class="card"><h3>${L('আমার ম্যাচ', 'My Matches')}</h3><table>
    ${me.myEntries.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.mode)}</td><td>${e.room_id ? 'Room: <b>' + esc(e.room_id) + '</b> / ' + esc(e.room_pass) : '<span class="muted">' + L('রুম আইডি শীঘ্রই', 'Room ID soon') + '</span>'}</td><td>${e.position ? '#' + e.position + ' · ' + e.kills + ' kills' : esc(e.tstatus)}</td></tr>`).join('') || '<tr><td class="muted">—</td></tr>'}
  </table><p>${me.achievements.map(a => `<span class="badge">🏆 ${a}</span>`).join(' ')}</p>
  <p class="muted">${t('level')}: ${u.level} · ${u.xp} XP · ${t('rank')}: ${me.globalRank ? '#' + me.globalRank : '—'}</p></div>`;
}
async function saveProfile2() {
  try { await api('/api/profile', { method: 'POST', body: { name: $('#p_name').value, phone: $('#p_phone').value, ffUid: $('#p_ff').value } });
    toastOk(L('প্রোফাইল আপডেট হয়েছে', 'Profile updated')); await load(); } catch (e) { toastErr(e.message); }
}
const SITE_URL = 'https://ne-esports-bd.onrender.com/';
async function nativeShare(title, text, url) {
  // Inside Android app: native share sheet via bridge (WhatsApp/Messenger/Facebook/Telegram...)
  if (window.AndroidShare && typeof AndroidShare.share === 'function') {
    try { AndroidShare.share(text, url); return true; } catch {}
  }
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return true; }
    catch (e) { if (e && e.name === 'AbortError') return true; }
  }
  return false;
}
async function shareApp() {
  const text = L('NE ESPORTS BD-তে Free Fire টুর্নামেন্ট খেলো এবং জিতো!', 'Play Free Fire tournaments on NE ESPORTS BD and win!');
  if (!(await nativeShare('NE ESPORTS BD', text, SITE_URL))) copyText(SITE_URL, L('লিংক', 'Link'));
}
function supportPage() {
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')">←</button><h2>🎧 ${t('support')}</h2></div>
  ${(state.support && state.support.url) ? `<a class="btn" href="${esc(state.support.url)}" target="_blank" rel="noopener" style="display:block;text-align:center;text-decoration:none">🎧 ${esc(state.support.label || L('সাপোর্টে যোগাযোগ করুন', 'Contact Support'))}</a>` : ''}
  <div class="card"><select id="s_kind"><option value="payment">Payment</option><option value="tournament">Tournament</option><option value="refund">Refund</option><option value="general">General</option></select>
  <textarea id="s_msg" rows="4" placeholder="${L('আপনার সমস্যা লিখুন', 'Describe your problem')}"></textarea>
  <button class="btn" onclick="sendTicket2()">${t('submit')}</button></div>`;
}
async function sendTicket2() { try { await api('/api/ticket', { method: 'POST', body: { kind: $('#s_kind').value, message: $('#s_msg').value } }); toastOk(L('সাপোর্ট টিকিট পাঠানো হয়েছে', 'Support ticket sent')); } catch (e) { toastErr(e.message); } }
/* --- Wallet / statements --- */
const TX_LABEL = { deposit:['ডিপোজিট','Deposit'], withdrawal:['উত্তোলন','Withdrawal'], entry:['ম্যাচ এন্ট্রি','Match entry'], prize:['জয়ের প্রাইজ','Winning Prize'], kill:['কিল রিওয়ার্ড','Kill Reward'], refund:['রিফান্ড','Refund'], gift_in:['গিফট পেয়েছেন','Gift received'], gift_out:['গিফট পাঠিয়েছেন','Gift sent'], referral:['রেফারেল কমিশন','Referral commission'], admin_adjustment:['অ্যাডমিন অ্যাডজাস্টমেন্ট','Admin adjustment'] };
function txRow(x) {
  const lbl = TX_LABEL[x.type] ? L(TX_LABEL[x.type][0], TX_LABEL[x.type][1]) : x.type;
  const plus = Number(x.amount) >= 0;
  const statusTxt = { completed: L('সম্পন্ন','Received'), pending: L('অপেক্ষমাণ','Pending'), rejected: L('বাতিল','Rejected'), refunded: L('রিফান্ড হয়েছে','Refunded') }[x.status] || x.status;
  return `<div class="txRow"><div class="txIcon ${plus ? 'plus' : 'minus'}">${plus ? '+' : '−'}</div>
    <div class="txMain"><div>${esc(lbl)}${x.note ? ' · ' + esc(x.note) : ''}${x.ref && !String(x.ref).startsWith('referral-') ? ' (' + esc(x.ref) + ')' : ''}</div>
    <div class="muted">${esc((x.created_at || '').replace('T', ' ').slice(0, 16))}</div>
    <div class="txStatus ${x.status}">${esc(statusTxt)}</div></div>
    <div class="txAmt ${plus ? 'plus' : 'minus'}">${plus ? '+' : ''}${Number(x.amount).toFixed(2)}</div></div>`;
}
function walletPage() {
  const u = me.user;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('profile')">←</button><h2>${L('ওয়ালেট', 'Wallet')}</h2></div>
  <div class="walletCard"><div class="muted" style="letter-spacing:2px">${L('উপলব্ধ ব্যালেন্স', 'AVAILABLE BALANCE')}</div>
    <div class="walletBig">${Number(u.balance || 0).toFixed(2)}</div>
    <span class="winPill dark">${L('জয়ের ব্যালেন্স', 'Winning Balance')} <b>${Number(u.winningBalance || 0).toFixed(0)}</b></span>
    <div class="walletBtns">
      <button class="wBtn green" onclick="depositStep=1;showPage('deposit')">+ ${L('ডিপোজিট', 'DEPOSIT')}</button>
      <button class="wBtn red" onclick="showPage('withdraw')">▣ ${L('উত্তোলন', 'WITHDRAW')}</button>
      ${cz().giftEnabled === false ? '' : `<button class="wBtn blue" onclick="showPage('gift')">🎁 ${L('গিফট', 'GIFT')}</button>`}
    </div></div>
  <div class="card"><h3 style="text-align:center">${L('মিনি স্টেটমেন্ট', 'Mini Statements')}</h3>
    ${me.transactions.slice(0, 5).map(txRow).join('') || '<p class="muted">—</p>'}
    <p style="text-align:center"><a href="#" onclick="showPage('statements');return false">${L('সব দেখুন...', 'See all...')}</a></p></div>`;
}
function statementsPage() {
  const cats = { all: null, deposit: ['deposit'], withdraw: ['withdrawal'], participation: ['entry', 'refund'], prize: ['prize', 'kill', 'referral', 'gift_in', 'gift_out'] };
  let list = me.transactions.filter(x => !cats[stmtFilter] || cats[stmtFilter].includes(x.type));
  if (stmtSearch) list = list.filter(x => JSON.stringify(x).toLowerCase().includes(stmtSearch.toLowerCase()));
  const chips = [['all', L('সব','All')], ['deposit', L('ডিপোজিট','Deposit')], ['withdraw', L('উত্তোলন','Withdraw')], ['participation', L('অংশগ্রহণ','Participation')], ['prize', L('প্রাইজ','Prize')]];
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('wallet')">←</button><h2>${L('সব স্টেটমেন্ট', 'All Statements')}</h2></div>
  <input class="searchBox" placeholder="${L('লেনদেন খুঁজুন...', 'Search transactions...')}" value="${esc(stmtSearch)}" oninput="stmtSearch=this.value;render();const i=document.querySelector('.searchBox');i.focus();i.setSelectionRange(i.value.length,i.value.length)">
  <div class="chipRow">${chips.map(([k, label]) => `<button class="chip ${stmtFilter === k ? 'on' : ''}" onclick="stmtFilter='${k}';render()">${label}</button>`).join('')}</div>
  <div class="card">${list.map(txRow).join('') || '<p class="muted">—</p>'}</div>`;
}
/* --- Deposit / Withdraw / Gift --- */
const PAY_LOGO = { bKash: '/pay-logo-bkash.jpg?v=1', Nagad: '/pay-logo-nagad.jpg?v=1' };
const PAY_COLOR = { bKash: '#e2136e', Nagad: '#f6921e', Rocket: '#7b1fa2' };
let depositMethod = '';
function payLogoImg(name, cls) { return PAY_LOGO[name] ? `<img class="${cls || 'payLogoImg'}" src="${PAY_LOGO[name]}" alt="${esc(name)}">` : ''; }
function depositPage() {
  const methods = state.paymentMethods || [];
  if (depositStep === 1) return `<div class="pageHead"><button class="backBtn" onclick="showPage('wallet')">←</button><h2>${L('ডিপোজিট', 'Deposit')}</h2></div>
  <div class="card formCard"><label>${L('পরিমাণ', 'Amount')}</label><input id="d_amount" type="number" placeholder="Amount" value="${esc(depositAmount)}">
  <button class="btn bigBtn" onclick="depositNext()">${L('এগিয়ে যান', 'CONTINUE')}</button>
  <p class="muted" style="text-align:center">${methods.length ? L('কিভাবে টাকা ডিপোজিট করবেন? ' + methods.map(m => m.name).join('/') + '-এ Send Money করে TrxID দিন, অ্যাডমিন যাচাই করে ওয়ালেটে যোগ করবেন।', 'How to deposit? Send Money via ' + methods.map(m => m.name).join('/') + ', submit TrxID, admin verifies and credits your wallet.') : L('এখন কোনো পেমেন্ট মেথড চালু নেই, পরে আবার চেষ্টা করুন।', 'No payment method is available right now, please try later.')}</p></div>`;
  if (methods.length && !methods.some(m => m.name === depositMethod)) depositMethod = methods[0].name;
  return `<div class="pageHead"><button class="backBtn" onclick="depositStep=1;render()">←</button><h2>${L('ডিপোজিট', 'Deposit')} · ৳${esc(depositAmount)}</h2></div>
  <div class="card formCard">
    <label>${t('method')}</label>
    <div class="payLogoRow">${methods.map(m => `<button class="payLogoCard ${depositMethod === m.name ? 'on' : ''}" style="border-color:${PAY_COLOR[m.name] || '#2563eb'}" onclick="depositMethod='${esc(m.name)}';render()">${payLogoImg(m.name) || `<span class="payLogoName">${esc(m.name)}</span>`}${depositMethod === m.name ? `<span class="chanCheck" style="background:${PAY_COLOR[m.name] || '#2563eb'}">✓</span>` : ''}</button>`).join('') || `<p class="muted">${L('এখন কোনো পেমেন্ট মেথড চালু নেই।', 'No payment method is available right now.')}</p>`}</div>
    ${methods.map(m => `<div class="payNumRow"><span class="payLogoChip">${payLogoImg(m.name) || `<b>${esc(m.name)}</b>`}</span><span class="payNumText"><b>${esc(m.name)}</b><span>${esc(m.number)}</span>${m.instructions ? `<small class="muted">${esc(m.instructions)}</small>` : ''}</span><button class="iconBtn" onclick="copyText('${esc(m.number)}','${esc(m.name)}')">⧉</button></div>`).join('')}
    <label>${t('sender')}</label><input id="d_sender">
    <label>${t('trxid')}</label><input id="d_trxid">
    <button class="btn bigBtn" onclick="doDeposit2()">${t('submit')}</button></div>`;
}
function depositNext() {
  depositAmount = $('#d_amount').value;
  if (!(Number(depositAmount) > 0)) return toastErr(L('সঠিক পরিমাণ দিন', 'Enter a valid amount'));
  depositStep = 2; render();
}
async function doDeposit2() {
  try { await api('/api/deposit', { method: 'POST', body: { method: depositMethod, amount: depositAmount, sender: $('#d_sender').value, trxid: $('#d_trxid').value } });
    toastOk(L('ডিপোজিট রিকোয়েস্ট পাঠানো হয়েছে, অ্যাডমিন যাচাই করবেন', 'Deposit request sent, admin will verify')); depositStep = 1; await load(); showPage('wallet');
  } catch (e) { toastErr(e.message); }
}
function withdrawPage() {
  const u = me.user;
  const chanStyle = { bKash: ['#e2136e', 'b'], Nagad: ['#f6921e', 'ন'], Rocket: ['#7b1fa2', 'র'] };
  const chans = (state.paymentMethods || []).map(m => [m.name, ...(chanStyle[m.name] || ['#2563eb', m.name.slice(0, 1)])]);
  if (chans.length && !chans.some(c => c[0] === withdrawChannel)) withdrawChannel = chans[0][0];
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('wallet')">←</button><h2>${L('উত্তোলন', 'Withdraw')}</h2></div>
  <div class="card formCard"><p class="muted" style="text-align:center">${L('পেমেন্ট চ্যানেল বেছে নিন', 'Choose your payment channel')}</p>
    <div class="chanRow">${chans.map(([name, color, glyph]) => `<button class="chanCard ${withdrawChannel === name ? 'on' : ''}" onclick="withdrawChannel='${name}';render()">
      ${PAY_LOGO[name] ? payLogoImg(name, 'chanLogoImg') : `<span class="chanLogo" style="background:${color}">${glyph}</span><span>${name}</span>`}${withdrawChannel === name ? '<span class="chanCheck">✓</span>' : ''}</button>`).join('') || `<p class="muted">${L('এখন কোনো পেমেন্ট মেথড চালু নেই।', 'No payment method is available right now.')}</p>`}</div>
    <label>${L('আপনার ওয়ালেট নম্বর', 'Enter your Wallet Number:')}</label><input id="w_number" type="tel">
    <label>${L('পরিমাণ', 'Amount')}</label><input id="w_amount" type="number">
    <button class="btn bigBtn redBtn" onclick="doWithdraw2()">${L('উত্তোলন করুন', 'WITHDRAW')}</button>
    <div class="noteBox blue">${L('আপনার উত্তোলনযোগ্য ব্যালেন্স', 'Your Withdrawal Balance is')}: ${Number(u.winningBalance || 0).toFixed(0)}</div>
    <div class="noteBox green"><b style="color:#f87171">${L('উত্তোলন সময়: সকাল ১০টা থেকে রাত ১২টা পর্যন্ত।', 'Withdrawal time: 10 AM to 12 AM.')}</b>
    <p>${L('সর্বনিম্ন উত্তোলন পরিমাণ ১০০ টাকা এবং সর্বোচ্চ উত্তোলন পরিমাণ ২৫,০০০ টাকা।', 'Minimum withdrawal 100 BDT and maximum 25,000 BDT.')}</p>
    <p>${L('একজন ব্যবহারকারী প্রতিদিন সর্বোচ্চ ২ বার উত্তোলন করতে পারবেন।', 'A user can withdraw maximum 2 times per day.')}</p></div></div>`;
}
async function doWithdraw2() {
  try { await api('/api/withdraw', { method: 'POST', body: { method: withdrawChannel, amount: $('#w_amount').value, number: $('#w_number').value } });
    toastOk(L('উত্তোলন রিকোয়েস্ট পাঠানো হয়েছে', 'Withdrawal request sent')); await load(); showPage('wallet');
  } catch (e) { toastErr(e.message); }
}
function giftPage() {
  const u = me.user;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('wallet')">←</button><h2>${L('গিফট', 'Gift')}</h2></div>
  <div class="card formCard"><div class="giftArt">🎁</div>
    <label>${L('ওয়ালেট নম্বর বা Player ID দিন', 'Enter Wallet Number or UID:')}</label><input id="g_to" placeholder="NE-100002 / username / mobile">
    <label>${L('পরিমাণ', 'Amount')}</label><input id="g_amount" type="number">
    <button class="btn bigBtn" onclick="doGift()">${L('গিফট পাঠান', 'SEND GIFT')}</button>
    <div class="noteBox blue">${L('আপনার জয়ের ব্যালেন্স', 'Your Winning Balance is')}: ${Number(u.winningBalance || 0).toFixed(0)}</div>
    <div class="noteBox green">${L('আপনি সহজেই বন্ধুদের সাথে আপনার জয়ের প্রাইজ শেয়ার করতে পারবেন।', 'You can share your Winning Prize with your friends easily.')}</div></div>`;
}
async function doGift() {
  try { const r = await api('/api/gift', { method: 'POST', body: { to: $('#g_to').value, amount: $('#g_amount').value } });
    toastOk(L('গিফট পাঠানো হয়েছে', 'Gift sent') + ' → ' + r.to); await load(); showPage('wallet');
  } catch (e) { toastErr(e.message); }
}
/* --- Refer & Earn --- */
function referPage() {
  const u = me.user;
  const tabs = `<div class="tabRow">
    <button class="${referTab === 'info' ? 'on' : ''}" onclick="referTab='info';render()">🎁 ${L('রেফার তথ্য', 'REFER INFO')}</button>
    <button class="${referTab === 'board' ? 'on' : ''}" onclick="referTab='board';render()">🏆 ${L('লিডারবোর্ড', 'LEADERBOARD')}</button></div>`;
  if (referTab === 'board') {
    const list = state.referLeaderboard || [];
    const myIdx = list.findIndex(x => x.username === u.username);
    return `<div class="pageHead"><button class="backBtn" onclick="showPage('profile')">←</button><h2>${L('রেফার ও আয়', 'Refer & Earn')}</h2></div>${tabs}
    <div class="card rankCard"><div class="rankHead"><span>RANK</span><span>PLAYER</span><span>REFERRALS</span></div>
    ${list.map((x, i) => `<div class="rankRow"><span class="rankNum r${i + 1}">${i + 1}</span><span class="rankName">${esc(x.username)}</span><b>${x.referrals}</b></div>`).join('') || '<p class="muted">—</p>'}</div>
    <div class="yourRank"><span class="rankNum">${myIdx >= 0 ? myIdx + 1 : '999+'}</span><div><small>YOUR RANK</small><div><b>${esc(u.name)}</b></div></div><span class="yourVal">👥 ${me.referrals || 0}</span></div>`;
  }
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('profile')">←</button><h2>${L('রেফার ও আয়', 'Refer & Earn')}</h2></div>${tabs}
  <div class="referHero"><span class="badge">🎮 ${L('বন্ধুদের আমন্ত্রণ করুন', 'INVITE FRIENDS')}</span>
    <h2>${L('বন্ধুদের আমন্ত্রণ করুন', 'Invite your Friends')}</h2>
    <p>${L('বন্ধুরা যত গেম খেলবে, প্রতিটি গেম থেকে আজীবন ১% কমিশন পাবেন!', 'Earn lifetime 1% commission from every game they play!')}</p></div>
  <div class="menuLabel">${L('আপনার রেফারেল কোড', 'YOUR REFERRAL CODE')}</div>
  <div class="referCode"><b>${esc(u.referralCode || '')}</b>
    <button onclick="copyText('${esc(u.referralCode || '')}','${L('রেফারেল কোড', 'Referral code')}')">⧉ ${L('কপি করুন', 'TAP TO COPY')}</button></div>
  <button class="shareBtn" onclick="shareReferral()">↗ ${L('বন্ধুদের সাথে শেয়ার করুন', 'SHARE WITH FRIENDS')}</button>
  <div class="card statRow" style="justify-content:space-around">
    <span>💲<b>${Number(me.referralEarned || 0).toFixed(2)}</b><small>${L('মোট আয়', 'TOTAL EARNED')}</small></span>
    <span>👥<b>${me.referrals || 0}</b><small>${L('মোট রেফারেল', 'TOTAL REFERRALS')}</small></span></div>
  <div class="card"><h3>ℹ ${L('কিভাবে কাজ করে', 'How it works')}</h3>
    <p><b>1. ${L('কোড শেয়ার করুন', 'Share your code')}</b><br><span class="muted">${L('বন্ধুদের সাথে আপনার ইউনিক রেফার কোড শেয়ার করুন', 'Share your unique referral code with friends')}</span></p>
    <p><b>2. ${L('গেমে জয়েন', 'Join the game')}</b><br><span class="muted">${L('বন্ধুরা রেফার কোড দিয়ে রেজিস্ট্রেশন করে গেম খেলবে', 'Friends register with your code and play')}</span></p>
    <p><b>3. ${L('কমিশন উপার্জন করুন', 'Earn commission')}</b><br><span class="muted">${L('বন্ধুর প্রতিটি ম্যাচের এন্ট্রি ফির ১% আপনার ওয়ালেটে যাবে', '1% of every match entry fee goes to your wallet')}</span></p></div>`;
}
async function shareReferral() {
  const code = me.user.referralCode || '';
  const text = L('NE ESPORTS BD-তে Free Fire টুর্নামেন্ট খেলো! আমার রেফারেল কোড: ', 'Play Free Fire tournaments on NE ESPORTS BD! My referral code: ') + code;
  if (!(await nativeShare('NE ESPORTS BD', text, SITE_URL))) copyText(text + ' ' + SITE_URL, L('রেফারেল লিংক', 'Referral link'));
}
/* --- Leaderboard --- */
function rankingPage() {
  const list = rankTab === 'weekly' ? (state.leaderboardWeekly || []) : rankTab === 'monthly' ? (state.leaderboardMonthly || []) : (state.leaderboardLifetime || []);
  const top = list[0];
  const myIdx = me ? list.findIndex(x => x.username === me.user.username) : -1;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')">←</button><h2>${L('লিডারবোর্ড', 'Leaderboard')}</h2></div>
  <div class="tabRow pill">
    <button class="${rankTab === 'weekly' ? 'on' : ''}" onclick="rankTab='weekly';render()">📅 ${L('সাপ্তাহিক', 'WEEKLY')}</button>
    <button class="${rankTab === 'monthly' ? 'on' : ''}" onclick="rankTab='monthly';render()">🗓 ${L('মাসিক', 'MONTHLY')}</button>
    <button class="${rankTab === 'lifetime' ? 'on' : ''}" onclick="rankTab='lifetime';render()">🏆 ${L('সর্বকালের', 'LIFETIME')}</button></div>
  ${top ? `<div class="topPlayer"><span class="badge">🔥 ${L('সেরা প্লেয়ার', 'TOP PLAYER')}</span>
    <h2>${esc(top.username)}</h2><div class="statRow">
    <span>🎮<b>${top.matches}</b><small>MATCHES</small></span>
    <span>🏆<b>৳${Number(top.earnings || 0).toFixed(0)}</b><small>EARNINGS</small></span></div></div>` : ''}
  <div class="card rankCard"><div class="rankHead"><span>RANK</span><span>PLAYER</span><span>MATCHES</span></div>
  ${list.map((x, i) => `<div class="rankRow"><span class="rankNum r${i + 1}">${i + 1}</span><span class="rankName">${esc(x.username)}</span><b>${x.matches}</b></div>`).join('') || '<p class="muted">—</p>'}</div>
  ${me ? `<div class="yourRank"><span class="rankNum">${myIdx >= 0 ? myIdx + 1 : '999+'}</span><div><small>YOUR RANK</small><div><b>${esc(me.user.name)}</b></div></div><span class="yourVal">✦ ${myIdx >= 0 ? list[myIdx].matches : (rankTab === 'weekly' ? (me.weeklyMatches || 0) : rankTab === 'monthly' ? (me.monthlyMatches || 0) : me.user.matches)}</span></div>` : ''}`;
}
/* --- Auth with referral + toast feedback (overrides) --- */
function authPage(mode) {
  if (mode === 'register') return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('register')}</h2>
    <label>${t('name')}</label><input id="f_name">
    <label>${t('username')}</label><input id="f_username" autocomplete="username">
    <label>${t('gmail')}</label><input id="f_email" type="email" autocomplete="email">
    <div class="hint">${L('একটা Gmail দিয়ে একটাই অ্যাকাউন্ট খোলা যাবে।', 'One Gmail = one account.')}</div>
    <label>${t('mobile')}</label><input id="f_phone" type="tel"><div class="hint">${t('mobileHint')}</div>
    <label>${L('রেফারেল কোড (যদি থাকে)', 'Referral Code (optional)')}</label><input id="f_ref">
    <label>${t('password')}</label><span class="passWrap"><input id="f_pass" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <label>${t('confirm')}</label><span class="passWrap"><input id="f_confirm" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <button class="btn" style="width:100%" onclick="doRegister()">${t('register')}</button></div>`;
  return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('login')}</h2>
    <label>${t('userOrEmail')}</label><input id="f_id" autocomplete="username">
    <label>${t('password')}</label><span class="passWrap"><input id="f_pass" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
    <button class="btn" style="width:100%" onclick="doLogin()">${t('login')}</button>
    <p><a href="#" onclick="doForgot();return false">${t('forgot')}</a></p></div>`;
}
async function doRegister() {
  try { const r = await api('/api/signup', { method: 'POST', body: { name: $('#f_name').value, username: $('#f_username').value,
    email: $('#f_email').value, phone: $('#f_phone').value, password: $('#f_pass').value, confirm: $('#f_confirm').value, referralCode: $('#f_ref').value } });
    otpCtx = { userId: r.userId, purpose: 'register' }; page = 'otp'; render(); toastOk(r.message);
  } catch (e) { toastErr(e.message); }
}
async function doLogin() {
  try { const r = await api('/api/login', { method: 'POST', body: { identifier: $('#f_id').value, password: $('#f_pass').value } });
    otpCtx = { userId: r.userId, purpose: r.purpose }; page = 'otp'; render(); toastOk(r.message);
  } catch (e) { toastErr(e.message); }
}
async function doVerify() {
  try {
    if (otpCtx.purpose === 'reset') {
      await api('/api/reset', { method: 'POST', body: { userId: otpCtx.userId, code: $('#f_code').value, password: $('#f_newpass').value, confirm: $('#f_newconfirm').value } });
      page = 'login'; render(); toastOk(L('পাসওয়ার্ড বদলানো হয়েছে', 'Password changed')); return;
    }
    const r = await api('/api/verify-otp', { method: 'POST', body: { userId: otpCtx.userId, purpose: otpCtx.purpose, code: $('#f_code').value } });
    token = r.token; localStorage.setItem('token', token); await load(false); page = (typeof ADMIN_ROUTE !== 'undefined' && ADMIN_ROUTE) ? 'admin' : 'modes'; render();
    toastOk(L('লগইন সফল, স্বাগতম!', 'Login successful, welcome!'));
  } catch (e) { toastErr(e.message); }
}
async function joinTournament(id) {
  if (!me) return showPage('register');
  try { await api('/api/join', { method: 'POST', body: { tournamentId: id } });
    toastOk(L('ম্যাচে জয়েন সফল হয়েছে', 'Successfully joined the match')); await load(); }
  catch (e) { toastErr(e.message); }
}
/* --- Nav / render (overrides) --- */
function navHtml() {
  const items = [['modes', L('মোড', 'Modes')]];
  if (cz().leaderboardEnabled !== false) items.push(['ranking', t('ranking')]);
  if (me) items.push(['wallet', t('wallet')], ['profile', t('profile')]);
  if (me && (me.user.role === 'admin' || me.user.role === 'owner')) items.push(['admin', t('admin')]);
  if (!me) items.push(['login', t('login')], ['register', t('register')]);
  return items.map(([p, label]) => `<button class="${page === p ? 'on' : ''}" onclick="showPage('${p}')">${label}</button>`).join('');
}
function bottomNavHtml() {
  const items = me ? [['modes', '🎮', L('মোড', 'Modes')], ['profile', '👤', t('profile')]]
                   : [['modes', '🎮', L('মোড', 'Modes')], ['login', '👤', t('login')], ['register', '📝', t('register')]];
  return items.map(([p, icon, label]) => `<button class="${page === p ? 'on' : ''}" onclick="showPage('${p}')"><span class="bIcon">${icon}</span>${label}</button>`).join('');
}
async function render() {
  document.documentElement.lang = lang;
  $('#langBn').className = lang === 'bn' ? 'on' : ''; $('#langEn').className = lang === 'en' ? 'on' : '';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  $('#mainNav').innerHTML = navHtml(); $('#bottomNav').innerHTML = bottomNavHtml();
  $('#userChip').innerHTML = me ? `<button class="chipBalance" onclick="showPage('wallet')">৳ ${Number(me.user.balance || 0).toFixed(2)}</button>` : '';
  if (!state) { $('#app').innerHTML = loadingHtml(); return; }
  let html = '';
  if (page === 'home') html = homePage();
  else if (page === 'modes') html = modesPage();
  else if (page === 'tournaments') html = tournamentsPage();
  else if (page === 'matchDetail') html = matchDetailPage();
  else if (page === 'ranking') html = rankingPage();
  else if (page === 'login' || page === 'register') html = authPage(page);
  else if (page === 'otp') html = otpPage();
  else if (page === 'wallet' && me) html = walletPage();
  else if (page === 'statements' && me) html = statementsPage();
  else if (page === 'deposit' && me) html = depositPage();
  else if (page === 'withdraw' && me) html = withdrawPage();
  else if (page === 'gift' && me) html = giftPage();
  else if (page === 'refer' && me) html = referPage();
  else if (page === 'support' && me) html = supportPage();
  else if (page === 'profile' && me) html = profilePage();
  else if (page === 'admin' && me) html = await adminPage();
  else if (['rules','privacy','terms','help'].includes(page)) html = staticPage(page);
  else html = homePage();
  $('#app').innerHTML = html;
}

/* ===== v3: Website = landing/download only · Android App = full UI =====
   The APK WebView sends User-Agent suffix "NEESPORTSBD-APP/1.0".
   Normal browsers never get login/register/tournament/wallet UI. */
const IS_APP = /NEESPORTSBD-APP/.test(navigator.userAgent || '');
/* Dedicated Admin Panel link: /admin (also #admin deep link in app).
   Not linked anywhere on the public website/player UI. */
const IS_ADMIN_APP = /NEESPORTSBD-ADMIN/.test(navigator.userAgent || '');
const ADMIN_ROUTE = /^\/admin\/?$/.test(location.pathname || '') || location.hash === '#admin' || IS_ADMIN_APP;
const isAdminRole = () => !!(me && (me.user.role === 'admin' || me.user.role === 'owner'));
function adminBlockedHtml() {
  return `<section class="hero" style="margin-top:40px"><div style="font-size:54px">🔒</div>
    <h1>${L('অ্যাডমিন প্যানেল', 'Admin Panel')}</h1>
    <p>${L('এই পেজটি শুধু Owner/Admin-এর জন্য। আপনার অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।', 'This page is for Owner/Admin only. Your account does not have admin permission.')}</p>
    <button class="btn ghost" onclick="doLogout()">${t('logout')}</button></section>`;
}
function adminLoginHtml() {
  return `<section style="max-width:520px;margin:24px auto 0;text-align:center">
    <div style="font-size:44px">🛡</div><h1 style="margin:6px 0">${L('অ্যাডমিন প্যানেল', 'Admin Panel')}</h1>
    <p class="muted">${L('শুধু Owner/Admin লগইন করতে পারবেন।', 'Owner/Admin login only.')}</p></section>` + authPage('login');
}
const LANDING_PAGES = ['home', 'rules', 'privacy', 'terms', 'help'];
const APP_PUBLIC_PAGES = ['login', 'register', 'otp', 'rules', 'privacy', 'terms', 'help'];

function bnNum(n) {
  const s = Number(n || 0).toLocaleString('en-IN');
  return lang === 'bn' ? s.replace(/[0-9]/g, d => '০১২৩৪৫৬৭৮৯'[d]) : s;
}
function landingPage() {
  const c = (state && state.counters) || { players: 0, tournaments: 0, prizePaid: 0, downloads: 0, modes: 0 };
  const bn = lang === 'bn';
  const stat = (cls, icon, value, label) => `<div class="landStat ${cls}"><div class="landStatIcon">${icon}</div>
    <div class="landStatVal">${value}</div><div class="landStatLabel">${label}</div></div>`;
  return `<section class="landing">
    <div class="landBanner"><img src="/logo-banner.jpg" alt="NE ESPORTS BD"></div>
    <div class="neLogo md" style="margin-top:18px"><span class="neBig">NE</span><span class="neSub">ESPORTS BD</span></div>
    <div class="landSmall">${bn ? 'বাংলাদেশের' : "Bangladesh's"}</div>
    <h1 class="landHead">${esc(bn ? (cz().headlineBn || '#১ গেমিং প্ল্যাটফর্ম') : (cz().headlineEn || '#1 Gaming Platform'))}</h1>
    <div class="landTag">${esc(bn ? (cz().taglineBn || 'খেলুন • জিতুন • উপভোগ করুন') : (cz().taglineEn || 'Play • Win • Enjoy'))}</div>
    <a class="landDownload" href="/NE%20ESPORTS%20BD%20App.apk" download>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m6 11 6 6 6-6"/><path d="M4 21h16"/></svg>
      ${esc(bn ? (cz().downloadTextBn || 'অ্যাপ ডাউনলোড করুন') : (cz().downloadTextEn || 'Download the App'))}</a>
    <p class="landNote">${bn ? 'সবসময় সর্বশেষ ভার্সনটাই ডাউনলোড হবে। লগইন, টুর্নামেন্ট আর ওয়ালেট — সবকিছু শুধু অ্যাপের ভেতরে।' : 'You always get the latest version. Login, tournaments and wallet are inside the app only.'}</p>
    ${cz().maintenance ? `<p class="landNote" style="color:#facc15;font-weight:700">🛠 ${esc(cz().maintenanceMessage || (bn ? 'মেইনটেন্যান্স চলছে, কিছুক্ষণ পর আবার চেষ্টা করুন।' : 'Maintenance in progress, please try again later.'))}</p>` : ''}
    <div class="landStats">
      ${cz().statDownloads === false ? '' : stat('blue', '⬇', bnNum(c.downloads), bn ? 'ডাউনলোড' : 'Downloads')}
      ${cz().statPlayers === false ? '' : stat('green', '👥', bnNum(c.players), bn ? 'নিয়মিত প্লেয়ার' : 'Regular Players')}
      ${cz().statSupport === false ? '' : stat('purple', '★', bn ? '২৪/৭' : '24/7', bn ? 'সাপোর্ট' : 'Support')}
      ${cz().statModes === false ? '' : stat('orange', '🏆', bnNum(c.modes) + '+', bn ? 'গেম ও মোড' : 'Games & Modes')}
    </div>
  </section>
  <h2>${t('how')}</h2><div class="steps">
    ${[1,2,3,4].map(i => `<div class="card"><div class="stepNum">${i}</div><h3>${t('step' + i)}</h3><p class="muted">${t('step' + i + 'd')}</p></div>`).join('')}
  </div>
  <p class="muted" style="text-align:center">${t('comingSoon')}</p>
  <h2>${t('faq')}</h2>
  <details><summary>${bn ? 'কীভাবে খেলবো?' : 'How do I play?'}</summary><p class="muted">${bn ? 'উপরের বাটন থেকে অ্যাপ ডাউনলোড করে ইনস্টল করুন, তারপর অ্যাপে লগইন করে টুর্নামেন্টে জয়েন করুন।' : 'Download and install the app from the button above, then log in inside the app and join tournaments.'}</p></details>
  <details><summary>${bn ? 'টাকা কীভাবে যোগ করবো?' : 'How do I add money?'}</summary><p class="muted">${t('step3d')}</p></details>
  <details><summary>${bn ? 'রুম আইডি কোথায় পাবো?' : 'Where is the room ID?'}</summary><p class="muted">${bn ? 'জয়েন করা প্লেয়াররা অ্যাপের প্রোফাইলে রুম আইডি ও পাসওয়ার্ড দেখতে পাবেন।' : 'Joined players see room ID & password in their profile inside the app.'}</p></details>
  <details><summary>${bn ? 'OTP কোড আসছে না কেন?' : 'OTP code not arriving?'}</summary><p class="muted">${t('codeHint')}</p></details>`;
}

/* App home: full UI, NO download section */
function homePage() {
  const c = state.counters;
  return `<section class="hero"><div class="tag">YOUR SKILL. YOUR GLORY. YOUR LEGACY.</div>
    <h1 class="neLogo md"><span class="neBig">NE</span><span class="neSub">ESPORTS BD</span></h1>
    <p>${lang === 'bn' ? 'Free Fire টুর্নামেন্ট খেলুন, প্রাইজ জিতুন — প্রতিদিন ম্যাচ, প্রতি কিলে রিওয়ার্ড।' : 'Play Free Fire tournaments and win prizes — daily matches, per-kill rewards.'}</p>
    <button class="btn" onclick="showPage('modes')">${t('join')}</button>
    <button class="btn ghost" onclick="showPage('ranking')">${t('leaderboard')}</button></section>
  <div class="grid">
    <div class="card"><div class="big">${c.players}</div>${t('players')}</div>
    <div class="card"><div class="big">${c.tournaments}</div>${t('totalT')}</div>
    <div class="card"><div class="big">৳${c.prizePaid}</div>${t('prizePaid')}</div>
  </div>
  ${state.announcements.map(a => `<div class="card"><h3>📢 ${esc(a.title)}</h3><p>${esc(a.body)}</p></div>`).join('')}
  <h2>${t('how')}</h2><div class="steps">
    ${[2,3,4].map((i, n) => `<div class="card"><div class="stepNum">${n + 1}</div><h3>${t('step' + i)}</h3><p class="muted">${t('step' + i + 'd')}</p></div>`).join('')}
  </div>
  <h2>${t('modes')}</h2><div class="modeGrid">${state.modes.slice(0,10).map(m => `<button class="modeCard" onclick="openMode('${m.replace(/'/g, "\\'")}')">${modeArt(m)}<div class="modeName">${esc(m.toUpperCase())}</div><div class="modeCount">${(state.modeCounts && state.modeCounts[m]) || 0} ${lang==='bn'?'টা ম্যাচ আছে':'matches available'}</div></button>`).join('')}</div>
  <p style="text-align:center"><button class="btn ghost" onclick="showPage('modes')">${lang==='bn'?'সব মোড দেখুন':'View All Modes'}</button></p>
  <h2>${t('featured')}</h2><div class="grid">${state.tournaments.slice(0, 6).map(tournamentCard).join('') || '<p class="muted">—</p>'}</div>
  <h2>${t('winners')}</h2><div class="card">${state.winners.length ? `<table>${state.winners.map(w => `<tr><td>${esc(w.username)}</td><td>${esc(w.tournament)}</td><td>#${w.position} · ${w.kills} kills</td></tr>`).join('')}</table>` : '<p class="muted">—</p>'}</div>
  <h2>${t('faq')}</h2>
  <details><summary>${lang === 'bn' ? 'টাকা কীভাবে যোগ করবো?' : 'How do I add money?'}</summary><p class="muted">${t('step3d')}</p></details>
  <details><summary>${lang === 'bn' ? 'রুম আইডি কোথায় পাবো?' : 'Where is the room ID?'}</summary><p class="muted">${lang === 'bn' ? 'জয়েন করা প্লেয়াররা প্রোফাইলে রুম আইডি ও পাসওয়ার্ড দেখতে পাবেন।' : 'Joined players see room ID & password in their profile.'}</p></details>
  <details><summary>${lang === 'bn' ? 'OTP কোড আসছে না কেন?' : 'OTP code not arriving?'}</summary><p class="muted">${t('codeHint')}</p></details>`;
}

function showPage(p) {
  if (p === 'modes' || p === 'home') allModesOpen = false;
  if (ADMIN_ROUTE) page = ['login','otp','admin'].includes(p) ? p : 'admin';
  else if (!IS_APP) page = LANDING_PAGES.includes(p) ? p : 'home';
  else if (!me && !APP_PUBLIC_PAGES.includes(p)) page = 'login';
  else page = (p === 'home' ? 'modes' : p);
  render(); window.scrollTo(0, 0);
}

async function load(rerender = true) {
  state = await api('/api/state'); bootDone();
  if ((IS_APP || ADMIN_ROUTE) && token) { try { me = await api('/api/me'); initPush(); } catch { me = null; token = ''; localStorage.removeItem('token'); } }
  else me = null;
  if (ADMIN_ROUTE && page === 'home') page = 'admin';
  if (me) startNotifPolling();
  if (rerender) render();
}

async function render() {
  document.documentElement.lang = lang;
  $('#langBn').className = lang === 'bn' ? 'on' : ''; $('#langEn').className = lang === 'en' ? 'on' : '';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  if (!IS_APP) {
    $('#mainNav').innerHTML = ''; $('#bottomNav').innerHTML = ''; $('#userChip').innerHTML = '';
    if (!state) { $('#app').innerHTML = loadingHtml(); return; }
    if (ADMIN_ROUTE) {
      if (!me) { $('#app').innerHTML = page === 'otp' ? otpPage() : adminLoginHtml(); return; }
      if (!isAdminRole()) { $('#app').innerHTML = adminBlockedHtml(); return; }
      $('#mainNav').innerHTML = `<button class="on" onclick="showPage('admin')">${t('admin')}</button>`;
      $('#userChip').innerHTML = `<button class="chipBalance" onclick="doLogout()">${t('logout')}</button>`;
      $('#app').innerHTML = await adminPage();
      return;
    }
    if (!LANDING_PAGES.includes(page)) page = 'home';
    $('#app').innerHTML = page === 'home' ? landingPage() : staticPage(page);
    return;
  }
  $('#mainNav').innerHTML = navHtml(); $('#bottomNav').innerHTML = bottomNavHtml();
  $('#userChip').innerHTML = me ? bellHtml() + `<button class="chipBalance" onclick="showPage('wallet')">৳ ${Number(me.user.balance || 0).toFixed(2)}</button>` : '';
  if (!state) { $('#app').innerHTML = loadingHtml(); return; }
  if (!me && !APP_PUBLIC_PAGES.includes(page)) page = 'login';
  if (page === 'home') page = 'modes';
  if (page === 'ranking' && cz().leaderboardEnabled === false) page = 'modes';
  if (page === 'refer' && cz().referEnabled === false) page = 'profile';
  if (page === 'gift' && cz().giftEnabled === false) page = 'wallet';
  const isAdminUser = me && (me.user.role === 'admin' || me.user.role === 'owner');
  if (page === 'admin' && me && !isAdminUser) { $('#app').innerHTML = adminBlockedHtml(); return; }
  /* Maintenance NEVER blocks login/OTP or Owner/Admin: owner can always
     log in (app or /admin link) and turn maintenance off. Players only. */
  if (cz().maintenance && !isAdminUser && !ADMIN_ROUTE && !['login','otp','register'].includes(page)) {
    $('#app').innerHTML = `<section class="hero" style="margin-top:40px"><div style="font-size:54px">🛠</div>
      <h1>${L('মেইনটেন্যান্স চলছে', 'Under Maintenance')}</h1>
      <p>${esc(cz().maintenanceMessage || L('কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Please try again later.'))}</p>
      ${me ? `<button class="btn ghost" onclick="doLogout()">${t('logout')}</button>` : `<button class="btn" onclick="showPage('login')">${t('login')}</button>`}</section>`;
    return;
  }
  let html = '';
  if (page === 'modes') html = modesPage();
  else if (page === 'tournaments') html = tournamentsPage();
  else if (page === 'matchDetail') html = matchDetailPage();
  else if (page === 'ranking') html = rankingPage();
  else if (page === 'login' || page === 'register') html = authPage(page);
  else if (page === 'otp') html = otpPage();
  else if (page === 'wallet' && me) html = walletPage();
  else if (page === 'statements' && me) html = statementsPage();
  else if (page === 'deposit' && me) html = depositPage();
  else if (page === 'withdraw' && me) html = withdrawPage();
  else if (page === 'gift' && me) html = giftPage();
  else if (page === 'refer' && me) html = referPage();
  else if (page === 'support' && me) html = supportPage();
  else if (page === 'notifications' && me) html = notificationsPage();
  else if (page === 'profile' && me) html = profilePage();
  else if (page === 'admin' && me) html = await adminPage();
  else if (['rules','privacy','terms','help'].includes(page)) html = staticPage(page);
  else html = me ? modesPage() : authPage('login');
  $('#app').innerHTML = html;
}

/* ===== v4: Match list / Join the Battle / Solo-Duo-Squad confirmation ===== */
let matchTab = 'ongoing', selectedMatchId = null, joinOpen = false, joinTeamSize = 1, joinNames = ['', '', '', ''];
let showPrizePool = false, showParticipants = false, countdownTimer = null;

function parseStart(v) {
  if (!v) return null;
  let str = String(v).trim().replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
  if (!str) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(str)) { const d = new Date(str); return isNaN(d) ? null : d; }
  /* Naive date-time = Asia/Dhaka wall time (admin picker / legacy text) */
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/);
  let y, mo, da, h, mi, sec, ap;
  if (m) [, y, mo, da, h, mi, sec, ap] = m;
  else if (m = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/)) [, da, mo, y, h, mi, sec, ap] = m;
  else {
    const t = str.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
    if (!t) { const d = new Date(str); return isNaN(d) ? null : d; }
    const nd = new Date(Date.now() + 6 * 3600e3);
    y = nd.getUTCFullYear(); mo = nd.getUTCMonth() + 1; da = nd.getUTCDate(); h = t[1]; mi = t[2]; sec = 0; ap = t[3];
    let d = dhakaDate(y, mo, da, h, mi, sec, ap);
    if (d && d <= new Date()) d = new Date(d.getTime() + 86400e3);
    return d;
  }
  return dhakaDate(y, mo, da, h, mi, sec, ap);
}
function dhakaDate(y, mo, da, h, mi, sec, ap) {
  h = +h; mi = +mi; sec = +(sec || 0);
  if (ap) { const pm = /pm/i.test(ap); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return null;
  const d = new Date(Date.UTC(+y, +mo - 1, +da, h - 6, mi, sec));
  return isNaN(d) ? null : d;
}
function dhakaInputValue(v) {
  const d = parseStart(v); if (!d) return '';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const g = t => (p.find(x => x.type === t) || {}).value || '';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}
function countdownHtml(v, status) {
  const c = countdownParts(v);
  if (!c) return '🕐 ' + L('শুরুর সময় শীঘ্রই জানানো হবে', 'Start time will be announced soon');
  if (status === 'live' || c.started) return '<span class="playingDot"></span> ' + L('খেলা চলছে', 'PLAYING');
  return `⏱ ${L('শুরু হতে বাকি', 'STARTS IN')}: <span class="cdBox">${c.h}h<small>HRS</small></span> : <span class="cdBox">${c.m}m<small>MIN</small></span> : <span class="cdBox">${c.sec}s<small>SEC</small></span>`;
}
function countdownText(v) {
  const c = countdownParts(v);
  if (!c) return '🕐 ' + L('শুরুর সময় শীঘ্রই জানানো হবে', 'Start time soon');
  return c.started ? L('খেলা চলছে', 'PLAYING') : `⏱ ${L('শুরু হতে বাকি', 'STARTS IN')} ${c.h}h: ${c.m}m: ${c.sec}s`;
}
function fmtDate(v) {
  const d = parseStart(v);
  if (!d) return esc(v || '');
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function countdownParts(v) {
  const d = parseStart(v); if (!d) return null;
  let diff = Math.max(0, Math.floor((d - Date.now()) / 1000));
  const h = Math.floor(diff / 3600), m = Math.floor(diff % 3600 / 60), sec = diff % 60;
  return { h, m, sec, started: d <= Date.now() };
}
function tickCountdowns() {
  document.querySelectorAll('[data-countdown]').forEach(el => {
    const c = countdownParts(el.dataset.countdown);
    if (!c) { el.innerHTML = countdownHtml(el.dataset.countdown); return; }
    if (c.started) { el.innerHTML = '<span class="playingDot"></span> ' + L('খেলা চলছে', 'PLAYING'); return; }
    el.innerHTML = `⏱ ${L('শুরু হতে বাকি', 'STARTS IN')}: <span class="cdBox">${c.h}h<small>HRS</small></span> : <span class="cdBox">${c.m}m<small>MIN</small></span> : <span class="cdBox">${c.sec}s<small>SEC</small></span>`;
  });
  document.querySelectorAll('[data-countdown-text]').forEach(el => {
    el.textContent = countdownText(el.dataset.countdownText);
  });
}
function startCountdownTicker() {
  if (countdownTimer) clearInterval(countdownTimer);
  tickCountdowns();
  countdownTimer = setInterval(tickCountdowns, 1000);
}
const totalPrize = x => (+x.prize1 || 0) + (+x.prize2 || 0) + (+x.prize3 || 0) + (+x.special || 0);
const matchType = x => /duo/i.test(x.mode) ? 'Duo' : /squad|clash|4 vs 4/i.test(x.mode) ? 'Squad' : /solo|lone|headshot|survival/i.test(x.mode) ? 'Solo' : x.mode;
const MODE_TEAM_SIZES = {'BR Solo':[1],'BR Duo':[2],'BR Squad':[4],'Pro League':[4],'Survival':[1,2,4],'CS 4 vs 4':[4],'CS 2 vs 2':[2],'CS 1 vs 1':[1],'Headshot CS 4 vs 4':[4],'Headshot CS 2 vs 2':[2],'Headshot CS 1 vs 1':[1],'Lone Wolf 1 vs 1':[1],'Lone Wolf 2 vs 2':[2],'Lone Wolf Headshot 1 vs 1':[1],'Lone Wolf Headshot 2 vs 2':[2],'Free Match':[1,2,4],'Lose To Win':[1],'Last Win':[1]};
const teamSizesFor = x => (x.teamSizes && x.teamSizes.length ? x.teamSizes : MODE_TEAM_SIZES[x.mode] || [1,2,4]);
let cardPrizeOpen = {};

function tournamentCard(x) {
  const myEntry = me && me.myEntries.find(e => e.tournament_id === x.id);
  const joined = !!myEntry;
  const need = Math.max(0, x.slots - x.joined);
  const pct = x.slots ? Math.min(100, Math.round(x.joined / x.slots * 100)) : 0;
  const isOpen = x.status === 'open' && need > 0;
  const started = countdownParts(x.starts_at)?.started;
  return `<div class="matchCard">
    <div class="matchCardTop">
      <div class="matchThumb">${modeArt(x.mode)}</div>
      <div class="matchCardInfo">
        <h3>${esc(x.name)} || Match No.${x.id}</h3>
        <div class="matchDate">🕐 ${fmtDate(x.starts_at)}</div>
        <div class="chipLine"><span class="mapChip">${L('ম্যাপ', 'Map')}: ${esc(x.map || mapsForMode(x.mode)[0])}</span>
        <span class="typeChip">${L('টাইপ', 'Type')}: ${esc(matchType(x))}</span><span class="phoneChip">📱</span></div>
      </div>
    </div>
    <div class="matchNums">
      <div><small>${L('মোট প্রাইজ', 'TOTAL PRIZE')}</small><b class="greenNum">${totalPrize(x)}</b></div>
      <div><small>${L('প্রতি কিল', 'PER KILL')}</small><b>${x.per_kill}</b></div>
      <div><small>${L('এন্ট্রি ফি', 'ENTRY FEE')}</small><b>${x.entry_fee}</b></div>
    </div>
    <div class="cardBtnRow"><button class="viewMore" onclick="openMatch(${x.id})">${L('আরো দেখুন', 'VIEW MORE')}</button>
    <button class="viewMore prizeCardBtn" onclick="cardPrizeOpen[${x.id}]=!cardPrizeOpen[${x.id}];render()">👁 ${L('প্রাইজ পুল', 'PRIZE POOL')}</button></div>
    ${cardPrizeOpen[x.id] ? prizePoolBoxHtml(x) : ''}
    <div class="slotBar"><div style="width:${pct}%"></div></div>
    <div class="slotRow">
      <span class="needPill">${need} ${L('জন প্লেয়ার লাগবে', 'Players Need')}</span>
      <span class="joinedPill">${x.joined}/${x.slots}</span>
      ${joined ? `<button class="joinBtn joinedBtn" onclick="openMatch(${x.id})">${L('জয়েন করেছেন', 'JOINED')}</button>`
        : isOpen ? `<button class="joinBtn" onclick="openMatchJoin(${x.id})">${L('জয়েন', 'JOIN')}</button>`
        : `<button class="joinBtn closedBtn" onclick="openMatch(${x.id})">${x.status === 'completed' ? L('শেষ', 'ENDED') : L('বন্ধ', 'CLOSED')}</button>`}
    </div>
    ${joined ? roomBoxHtml(myEntry) : ''}
    <div class="matchBottom" data-countdown="${esc(x.starts_at || '')}">${countdownHtml(x.starts_at, x.status)}</div>
  </div>`;
}

function tournamentsPage() {
  let list = selectedMode ? state.tournaments.filter(x => x.mode === selectedMode) : state.tournaments;
  const ongoing = list.filter(x => x.status !== 'completed' && x.status !== 'cancelled');
  const results = list.filter(x => x.status === 'completed');
  const shown = matchTab === 'results' ? results : ongoing;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')">←</button>
    <h2>${selectedMode ? esc(selectedMode) : L('ফ্রি ফায়ার ম্যাচ', 'Free Fire Matches')}</h2></div>
  ${selectedMode ? `<button class="chip" onclick="selectedMode='';render()">${L('সব মোড', 'All modes')}</button>` : ''}
  <div class="tabRow">
    <button class="${matchTab === 'ongoing' ? 'on' : ''}" onclick="matchTab='ongoing';render()">🎮 ${L('চলমান', 'ONGOING')}</button>
    <button class="${matchTab === 'results' ? 'on' : ''}" onclick="matchTab='results';render()">🏆 ${L('রেজাল্ট', 'RESULTS')}</button>
  </div>
  <div class="matchList">${shown.map(x => matchTab === 'results' ? resultCard(x) : tournamentCard(x)).join('') ||
    (matchTab === 'results' ? `<p class="muted">${L('এখনো কোনো রেজাল্ট নেই।', 'No results yet.')}</p>`
    : `<div class="card emptyModeCard"><div style="font-size:40px">🎮</div><h3>${esc(selectedMode||'')} — ${L('এখন কোনো ম্যাচ নেই','No match right now')}</h3>
       <p class="muted">${L('অ্যাডমিন ম্যাচ তৈরি করলেই এখানে জয়েন বাটন, প্রাইজ পুল, কাউন্টডাউন আর রুম আইডি সিস্টেমসহ ম্যাচ দেখা যাবে।','When admin creates a match, it will appear here with JOIN button, prize pool, countdown and room ID system.')}</p>
       <div class="emptyModeBtns"><button class="btn" disabled>🎟 ${L('জয়েন','JOIN')}</button><button class="btn ghost" disabled>👁 ${L('প্রাইজ পুল','PRIZE POOL')}</button></div></div>`)}</div>`;
}
function resultCard(x) {
  const res = x.results || [];
  return `<div class="matchCard"><div class="matchCardTop"><div class="matchThumb">${modeArt(x.mode)}</div>
    <div class="matchCardInfo"><h3>${esc(x.name)} || Match No.${x.id}</h3>
    <div class="matchDate">🕐 ${fmtDate(x.starts_at)}</div>
    <div class="chipLine"><span class="mapChip">${L('ম্যাপ', 'Map')}: ${esc(x.map || mapsForMode(x.mode)[0])}</span><span class="typeChip">${esc(matchType(x))}</span></div></div></div>
    ${res.length ? `<table class="resultTable"><tr><th>#</th><th>${L('প্লেয়ার', 'Player')}</th><th>Kills</th><th>${L('প্রাইজ', 'Prize')}</th></tr>
      ${res.map(r => `<tr><td>${r.position === 1 ? '🥇' : r.position === 2 ? '🥈' : r.position === 3 ? '🥉' : r.position}</td>
      <td>${esc((r.gameNames && r.gameNames.length ? r.gameNames.join(', ') : r.username))}</td><td>${r.kills}</td><td>৳${r.paid}</td></tr>`).join('')}</table>`
      : `<p class="muted">${L('রেজাল্ট শীঘ্রই দেওয়া হবে।', 'Results will be published soon.')}</p>`}
    <div class="cardBtnRow"><button class="viewMore" onclick="openMatch(${x.id})">${L('আরো দেখুন', 'VIEW MORE')}</button>
    <button class="viewMore prizeCardBtn" onclick="cardPrizeOpen[${x.id}]=!cardPrizeOpen[${x.id}];render()">👁 ${L('প্রাইজ পুল', 'PRIZE POOL')}</button></div>
    ${cardPrizeOpen[x.id] ? prizePoolBoxHtml(x) : ''}</div>`;
}

function prizePoolBoxHtml(x){return `<div class="prizePoolBox">
        <div><span>🥇 ${L('১ম প্রাইজ', '1st Prize')}</span><b>৳${x.prize1}</b></div>
        <div><span>🥈 ${L('২য় প্রাইজ', '2nd Prize')}</span><b>৳${x.prize2}</b></div>
        <div><span>🥉 ${L('৩য় প্রাইজ', '3rd Prize')}</span><b>৳${x.prize3}</b></div>
        <div><span>⚡ ${L('প্রতি কিল', 'Per Kill')}</span><b>৳${x.per_kill}</b></div>
        ${x.special ? `<div><span>🎁 ${L('স্পেশাল', 'Special')}</span><b>৳${x.special}</b></div>` : ''}
      </div>`;}
function openMatchJoin(id){ openMatch(id); const x=state.tournaments.find(t2=>t2.id===id); if(x){ joinTeamSize=teamSizesFor(x)[0]; } if(!me){ showPage('register'); return; } joinOpen=true; render(); }
function openMatch(id) {
  selectedMatchId = id; joinOpen = false; showPrizePool = false; showParticipants = false;
  const _x = state && state.tournaments.find(t2=>t2.id===id); joinTeamSize = _x ? teamSizesFor(_x)[0] : 1; joinNames = ['', '', '', ''];
  showPage('matchDetail');
}
function defaultRules(x) {
  const custom = cz().rulesText ? String(cz().rulesText).split('\n').map(x2 => x2.trim()).filter(Boolean) : [];
  return [...custom,
    L('রুম আইডি ও পাসওয়ার্ড ম্যাচ শুরুর আগে শুধু জয়েন করা প্লেয়ারদের দেওয়া হবে।', 'Room ID & password will be given to joined players before the match.'),
    L('আপনি যে আইডি দিয়ে খেলবেন, সেই আইডির লেভেল কমপক্ষে 40 হতে হবে। এর কম হলে আপনাকে ম্যাচ খেলতে দেওয়া হবে না।', 'The ID you play with must be at least level 40, otherwise you will not be allowed to play.'),
    L(`Match-এ সর্বমোট ${x.slots}টি Slot থাকবে। যারা সবার আগে Join করবে, সেই প্রথম ${x.slots} জনকে নিয়েই Match হবে।`, `This match has ${x.slots} slots in total, first come first served.`),
    L('হ্যাক, প্যানেল বা টিম-আপ করলে প্রাইজ বাতিল ও অ্যাকাউন্ট ব্যান হবে।', 'Hacking, panel or team-up will cancel prizes and ban the account.'),
    L('ম্যাচ শুরুর সময়ের আগেই রুমে জয়েন করে বসে থাকুন।', 'Join the room before the match start time.')
  ];
}
function matchDetailPage() {
  const x = state.tournaments.find(t2 => t2.id === selectedMatchId);
  if (!x) return `<p class="muted">—</p>`;
  const joined = me && me.myEntries.some(e => e.tournament_id === x.id);
  const myEntry = me && me.myEntries.find(e => e.tournament_id === x.id);
  const need = Math.max(0, x.slots - x.joined);
  const isOpen = x.status === 'open' && need > 0;
  const rules = x.rules ? String(x.rules).split('\n').filter(Boolean) : defaultRules(x);
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('tournaments')">←</button><h2>${L('যুদ্ধে জয়েন করুন', 'Join the Battle')}</h2></div>
  <div class="matchHero">${modeArt(x.mode)}
    <div class="matchHeroBody">
      <h2>${esc(x.name)}</h2>
      <div class="heroDate">🕐 ${fmtDate(x.starts_at)}</div>
      <div class="chipLine">
        <span class="heroChip green">🗺 ${esc(x.map || mapsForMode(x.mode)[0])}</span>
        <span class="heroChip blue">✦ ${esc(matchType(x))}</span>
        <span class="heroChip dark">📱 Android</span>
        <span class="heroChip purple">🎮 ${esc(x.mode.toUpperCase())}</span>
        ${Number(x.entry_fee) === 0 ? `<span class="heroChip indigo">৳ ${L('ফ্রি এন্ট্রি', 'Free Entry')}</span>` : ''}
      </div>
      <div class="heroPanel">
        <div><small>🏆 ${L('জয়ের প্রাইজ', 'WINNING PRIZE')}</small><b>${totalPrize(x)}</b></div>
        <div><small>⚡ ${L('প্রতি কিল', 'PER KILL')}</small><b>${x.per_kill}</b></div>
        <div><small>🎟 ${L('এন্ট্রি ফি', 'ENTRY FEE')}</small><b>${Number(x.entry_fee) === 0 ? L('ফ্রি এন্ট্রি', 'FREE ENTRY') : '৳' + x.entry_fee}</b></div>
        <button class="prizePoolBtn" onclick="showPrizePool=!showPrizePool;render()">👁 ${L('প্রাইজ পুল', 'PRIZE POOL')}</button>
      </div>
      ${showPrizePool ? prizePoolBoxHtml(x) : ''}
    </div>
  </div>
  <div class="card rulesCard"><h3>⚖ ${L('নিয়মকানুন', 'RULES & REGULATIONS')}</h3>
    <ol>${rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol></div>
  ${joined && myEntry ? `<div class="card roomDetailCard">${roomBoxHtml(myEntry)}</div>` : ''}
  <p style="text-align:center"><button class="participantsBtn" onclick="showParticipants=!showParticipants;render()">👁 ${L('অংশগ্রহণকারীদের দেখুন', 'VIEW PARTICIPANTS')} (${x.joined})</button></p>
  ${showParticipants ? `<div class="card">${(x.participants && x.participants.length)
      ? x.participants.map((n, i) => `<div class="participantRow"><span class="rankNum">${i + 1}</span> ${esc(n)}</div>`).join('')
      : `<p class="muted">${L('এখনো কেউ জয়েন করেনি।', 'No one has joined yet.')}</p>`}</div>` : ''}
  ${x.status === 'completed' ? resultCard(x) : ''}
  <div class="joinBar">
    <div class="joinBarTop"><span data-countdown-text="${esc(x.starts_at || '')}">${countdownText(x.starts_at)}</span>
      <span>${need} ${L('টা স্লট খালি আছে', 'Spots available')}</span></div>
    ${joined ? `<button class="bigJoin joinedBig" disabled>✓ ${L('জয়েন করেছেন', 'JOINED')}</button>`
      : isOpen ? `<button class="bigJoin" onclick="openJoinSheet()">${L('জয়েন করুন', 'JOIN')}</button>`
      : `<button class="bigJoin closedBig" disabled>${x.status === 'completed' ? L('ম্যাচ শেষ', 'ENDED') : L('বন্ধ', 'CLOSED')}</button>`}
  </div>
  ${joinOpen ? joinSheetHtml(x, need) : ''}`;
}
function openJoinSheet() {
  if (!me) return showPage('register');
  joinOpen = true; render();
}
function setJoinTeam(n) {
  for (let i = 0; i < 4; i++) { const el = document.getElementById('jn_' + i); if (el) joinNames[i] = el.value; }
  joinTeamSize = n; render();
}
function joinSheetHtml(x, need) {
  const total = Number(x.entry_fee) * joinTeamSize;
  const teamBtn = (n, label) => `<button class="teamBtn ${joinTeamSize === n ? 'on' : ''}" onclick="setJoinTeam(${n})">${joinTeamSize === n ? '✓ ' : ''}${label}</button>`;
  return `<div class="sheetOverlay" onclick="if(event.target===this){joinOpen=false;render()}">
  <div class="joinSheet">
    <h3>${L('কনফার্মেশন', 'Confirmation')}</h3>
    <div class="confirmBox">
      <b>${esc(x.name)}</b>
      <div class="confirmLine"><span>${L('জনপ্রতি এন্ট্রি ফি', 'Minimum Entry Fee')} :</span><b>৳${x.entry_fee}</b></div>
      <span class="spotsLeft">${need} ${L('টা স্লট বাকি', 'Spots left')}</span>
    </div>
    <div class="teamRow">${teamSizesFor(x).map(n=>teamBtn(n, n===1?'Solo':n===2?'Duo':'Squad')).join('')}</div>
    <p class="totalFee">${L('মোট এন্ট্রি ফি', 'Total Entry Fee')}: <b>৳${total}</b></p>
    ${Array.from({ length: joinTeamSize }, (_, i) =>
      `<input id="jn_${i}" class="gameNameInput" placeholder="${L('গেম নাম দিন', 'Enter Game Name')} ${i + 1}" value="${esc(joinNames[i] || '')}">`).join('')}
    <button class="confirmBtn" onclick="confirmJoin(${x.id})">✓ ${L('কনফার্ম করুন', 'CONFIRM')}</button>
    <button class="sheetCancel" onclick="joinOpen=false;render()">${L('বাতিল', 'Cancel')}</button>
  </div></div>`;
}
async function confirmJoin(id) {
  const names = Array.from({ length: joinTeamSize }, (_, i) => (document.getElementById('jn_' + i) || {}).value || '');
  if (names.some(n => !String(n).trim()))
    return toastErr(joinTeamSize + L(' জনের গেম নাম দিন', ' game name(s) required'));
  try {
    const r = await api('/api/join', { method: 'POST', body: { tournamentId: id, teamSize: joinTeamSize, gameNames: names } });
    joinOpen = false;
    toastOk(L('ম্যাচে জয়েন সফল হয়েছে', 'Successfully joined the match') + ' · ৳' + r.totalFee);
    await load();
  } catch (e) { toastErr(e.message); }
}
function joinTournament(id) { openMatch(id); }


/* ===== Notifications: bell, list, polling banner ===== */
let lastNotifId = 0, notifPollTimer = null;
function unreadCount() { return me ? Number(me.unreadNotifications || 0) : 0; }
function bellHtml() {
  if (!me) return '';
  const n = unreadCount();
  return `<button class="bellBtn" onclick="showPage('notifications')" title="${L('নোটিফিকেশন','Notifications')}">🔔${n ? `<span class="bellBadge">${n > 99 ? '99+' : n}</span>` : ''}</button>`;
}
function notifIcon(type) {
  return { room:'🔑', deposit:'💰', withdraw:'💸', prize:'🏆', result:'📋', gift:'🎁', announcement:'📢', refund:'↩' }[type] || '🔔';
}
function notificationsPage() {
  const list = (me && me.notifications) || [];
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('profile')">←</button><h2>🔔 ${L('নোটিফিকেশন','Notifications')}</h2>
    <button class="allNotifSwitch ${notifSoundOn() ? 'on' : 'off'}" onclick="toggleNotifSound()"><span></span></button>
    ${unreadCount() ? `<button class="chip" onclick="markAllNotifsRead()">${L('সব পড়া হয়েছে','Mark all read')}</button>` : ''}</div>
  <div class="allNotifRow"><b>🔔 ${L('সব নোটিফিকেশন','All Notifications')}</b>
    <span class="muted">${notifSoundOn() ? L('চালু আছে — সব নোটিফিকেশন ও ভয়েস যাবে','ON — all notifications and voices will play') : L('বন্ধ আছে — কোনো নোটিফিকেশন যাবে না','OFF — no notifications will play')}</span></div>
  <div class="notifList">${list.map(n => `<button class="notifRow ${n.is_read ? '' : 'unread'}" onclick="openNotification(${n.id}, ${n.tournament_id || 'null'})">
    <span class="notifIcon">${notifIcon(n.type)}</span>
    <span class="notifMain"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span>
    <small>${esc((n.created_at || '').replace('T',' ').slice(0,16))}</small></span>
    ${n.is_read ? '' : '<span class="notifDot"></span>'}</button>`).join('')
    || `<p class="muted" style="text-align:center;padding:30px 0">${L('এখনো কোনো নোটিফিকেশন নেই','No notifications yet')}</p>`}</div>`;
}
async function markAllNotifsRead() {
  try { await api('/api/notifications/read', { method:'POST', body:{} });
    if (me) { me.unreadNotifications = 0; (me.notifications || []).forEach(n => n.is_read = 1); }
    render(); } catch (e) { toastErr(e.message); }
}
async function openNotification(id, tournamentId) {
  try { await api('/api/notifications/read', { method:'POST', body:{ id } }); } catch {}
  if (me) { const n = (me.notifications || []).find(x => x.id === id);
    if (n && !n.is_read) { n.is_read = 1; me.unreadNotifications = Math.max(0, unreadCount() - 1); } }
  if (tournamentId && state && state.tournaments.some(x => x.id === tournamentId)) openMatch(tournamentId);
  else render();
}
/* Notification voice: plays the chosen heavy monster-voice file
   /notify-voice.mp3 ("Come play NE Esports BD"). If the file cannot play,
   Web Speech TTS is the next fallback, then the chime. Browsers/WebView
   require a user tap before audio can play, so the first tap/click/keypress
   unlocks the audio element, AudioContext and speechSynthesis. */
const NOTIF_VOICE_TEXT = 'Come play NE Esports BD';
const NOTIF_VOICE_URL = '/notify-voice.mp3';
let audioCtx = null, audioUnlocked = false, notifVoice = null, voicePrimed = false;
let notifAudio = null, notifAudioPrimed = false;
function getNotifAudio() {
  if (!notifAudio) {
    notifAudio = new Audio(NOTIF_VOICE_URL);
    notifAudio.preload = 'auto';
    notifAudio.volume = 1;
  }
  return notifAudio;
}
try { getNotifAudio().load(); } catch {}
function notifSoundOn() { return localStorage.getItem('notifSound') !== 'off'; }
function toggleNotifSound() {
  const turningOn = !notifSoundOn();
  localStorage.setItem('notifSound', turningOn ? 'on' : 'off');
  unlockAudio(true);
  /* Confirmation voice always speaks: ON -> "All notifications on",
     OFF -> "All notifications off" (then everything stays silent). */
  try {
    if (notifAudio) { notifAudio.pause(); notifAudio.currentTime = 0; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    const a = new Audio((lang === 'bn' ? '/voice-bn-' : '/voice-') + (turningOn ? 'notif-on.mp3' : 'notif-off.mp3'));
    a.volume = 1; a.play().catch(() => {});
  } catch {}
  render();
}
function pickNotifVoice() {
  try {
    if (!('speechSynthesis' in window)) return null;
    const voices = speechSynthesis.getVoices() || [];
    notifVoice =
      voices.find(v => /^en[-_]US/i.test(v.lang || '') && /female|zira|samantha|google us english/i.test(v.name || '')) ||
      voices.find(v => /^en[-_]US/i.test(v.lang || '')) ||
      voices.find(v => /^en[-_]GB/i.test(v.lang || '')) ||
      voices.find(v => /^en/i.test(v.lang || '')) ||
      null;
    return notifVoice;
  } catch { return null; }
}
try {
  if ('speechSynthesis' in window) {
    pickNotifVoice();
    speechSynthesis.addEventListener('voiceschanged', pickNotifVoice);
  }
} catch {}
function unlockAudio(fromGesture) {
  if (fromGesture) audioUnlocked = true;
  try {
    const a = getNotifAudio();
    if (fromGesture && !notifAudioPrimed) {
      notifAudioPrimed = true;
      /* Prime inside the tap gesture (muted play/pause) so later
         notification playback is allowed in Android WebView/Chrome. */
      a.muted = true;
      const p = a.play();
      if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; })
        .catch(() => { a.muted = false; notifAudioPrimed = false; });
      else { a.pause(); a.currentTime = 0; a.muted = false; }
    }
  } catch {}
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
  try {
    if ('speechSynthesis' in window) {
      pickNotifVoice();
      if (speechSynthesis.paused) speechSynthesis.resume();
      if (fromGesture && !voicePrimed) {
        voicePrimed = true;
        /* Silent utterance inside the tap gesture unlocks TTS on Android WebView/Chrome. */
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0; u.rate = 1; u.lang = 'en-US';
        speechSynthesis.speak(u);
      }
    }
  } catch {}
}
['touchstart','click','keydown'].forEach(ev => document.addEventListener(ev, () => unlockAudio(true), { passive: true }));
function playNotifChime(type) {
  try {
    if (!audioCtx) unlockAudio();
    if (!audioCtx) return false;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const urgent = type === 'room';
    const notes = urgent ? [880, 1174.66, 1567.98, 1174.66, 1567.98] : [880, 1318.51];
    const t0 = audioCtx.currentTime + 0.02;
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      const start = t0 + i * (urgent ? 0.16 : 0.14);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(urgent ? 0.5 : 0.32, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(start); osc.stop(start + 0.45);
    });
    return true;
  } catch { return false; }
}
function speakNotifVoice(type) {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false;
  if (!audioUnlocked) return false; /* no tap yet: TTS would be blocked */
  try {
    if (speechSynthesis.paused) speechSynthesis.resume();
    /* Room ID is urgent: interrupt any earlier voice. Others queue politely
       but never stack more than one waiting utterance. */
    if (type === 'room' || speechSynthesis.pending) speechSynthesis.cancel();
    /* Spelled-out letters so TTS says "N E ... B D", not "nee ... bud". */
    const u = new SpeechSynthesisUtterance('Come play N E Esports B D');
    u.lang = 'en-US'; u.rate = type === 'room' ? 0.98 : 0.95; u.pitch = 1.05; u.volume = 1;
    const voice = notifVoice || pickNotifVoice();
    if (voice) { u.voice = voice; u.lang = voice.lang || 'en-US'; }
    let started = false, fellBack = false;
    const fallback = () => { if (!started && !fellBack) { fellBack = true; playNotifChime(type); } };
    u.onstart = () => { started = true; };
    u.onerror = fallback;
    speechSynthesis.speak(u);
    /* If TTS silently blocks (no onstart), fall back to the chime. */
    setTimeout(fallback, 700);
    return true;
  } catch { return false; }
}
function playNotifVoiceFile(type) {
  if (!audioUnlocked) return false; /* no tap yet: playback would be blocked */
  try {
    const a = getNotifAudio();
    a.muted = false; a.volume = 1;
    /* Restart from the beginning; room ID interrupts any earlier voice. */
    try { a.pause(); a.currentTime = 0; } catch {}
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch {}
    const p = a.play();
    if (p && p.catch) p.catch(() => { if (!speakNotifVoice(type)) playNotifChime(type); });
    return true;
  } catch { return false; }
}
function actionVoiceUrl(type, title) {
  const bn = lang === 'bn';
  const pre = bn ? '/voice-bn-' : '/voice-';
  const rejected = /❌|rejected|বাতিল/i.test(title || '');
  if (type === 'join') return pre + 'joined.mp3';
  if (['gift','prize','refund','announcement','result'].includes(type)) return pre + type + '.mp3';
  if (type === 'deposit') return pre + (rejected ? 'deposit-reject.mp3' : 'deposit-ok.mp3');
  if (type === 'withdraw') return pre + (rejected ? 'withdraw-reject.mp3' : 'withdraw-ok.mp3');
  return bn ? '/voice-bn-room.mp3' : NOTIF_VOICE_URL; /* room: Come play / খেলতে আসো NE Esports BD-তে */
}
function playActionVoice(url, type) {
  if (!notifSoundOn() || !audioUnlocked) return false;
  try {
    const a = new Audio(url); a.volume = 1;
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch {}
    const p = a.play();
    if (p && p.catch) p.catch(() => playNotifChime(type));
    return true;
  } catch { return false; }
}
function playNotifSound(type, title) {
  if (!notifSoundOn()) return;
  const url = actionVoiceUrl(type, title);
  if (url !== NOTIF_VOICE_URL) { if (!playActionVoice(url, type)) playNotifChime(type); return; }
  if (!playNotifVoiceFile(type) && !speakNotifVoice(type)) playNotifChime(type);
}
function showNotifBanner(n) {
  if (!notifSoundOn()) return; /* All Notifications OFF: nothing plays */
  playNotifSound(n.type, n.title);
  try { if (navigator.vibrate) navigator.vibrate(n.type === 'room' ? [250,100,250,100,400] : [140,60,140]); } catch {}
  showToast(n.title, n.body || '', 'success');
  try {
    if ('Notification' in window && Notification.permission === 'granted')
      new Notification(n.title, { body: n.body || '', icon: '/icon.svg' });
    else if ('Notification' in window && Notification.permission === 'default')
      Notification.requestPermission().catch(() => {});
  } catch {}
}
function handleFreshNotifs(fresh, unread) {
  fresh = (fresh || []).filter(n => n && n.id > lastNotifId);
  if (!fresh.length) {
    if (typeof unread === 'number' && me && unread !== unreadCount()) { me.unreadNotifications = unread; updateBellChip(); }
    return;
  }
  lastNotifId = Math.max(lastNotifId, ...fresh.map(n => n.id));
  me.notifications = [...fresh, ...(me.notifications || [])].slice(0, 50);
  if (typeof unread === 'number') me.unreadNotifications = unread;
  else me.unreadNotifications = unreadCount() + fresh.length;
  /* Spaced out so the "Come play NE Esports BD" voice does not overlap itself. */
  fresh.slice().reverse().forEach((n, i) => setTimeout(() => showNotifBanner(n), i * 2600));
  if (fresh.some(n => n.type === 'room'))
    load(false).then(() => { if (['notifications','matchDetail','tournaments'].includes(page)) render(); else updateBellChip(); });
  else if (page === 'notifications') render(); else updateBellChip();
}
async function pollNotifications() {
  if (!(IS_APP || ADMIN_ROUTE) || !token || !me) return;
  try {
    const r = await api('/api/notifications?since=' + lastNotifId);
    handleFreshNotifs(r.notifications || [], r.unread);
  } catch {}
}
/* Instant stream (SSE over fetch so Authorization header works); poll is only a safety net */
let notifStreamAbort = null, notifStreamRetry = 0;
async function startNotifStream() {
  if (!(IS_APP || ADMIN_ROUTE) || !token || !me || notifStreamAbort) return;
  const ctrl = new AbortController(); notifStreamAbort = ctrl;
  try {
    const r = await fetch('/api/notifications/stream', {
      headers: { authorization: 'Bearer ' + token }, signal: ctrl.signal });
    if (!r.ok || !r.body) throw new Error('stream ' + r.status);
    notifStreamRetry = 0;
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, idx); buf = buf.slice(idx + 2);
        const line = block.split('\n').find(l => l.startsWith('data:'));
        if (!line) continue;
        try { const d = JSON.parse(line.slice(5).trim());
          if (d.notification) handleFreshNotifs([d.notification], d.unread); } catch {}
      }
    }
  } catch (e) { /* fall through to reconnect */ }
  if (notifStreamAbort === ctrl) notifStreamAbort = null;
  if ((IS_APP || ADMIN_ROUTE) && token && me) {
    notifStreamRetry = Math.min(notifStreamRetry + 1, 6);
    setTimeout(() => { pollNotifications(); startNotifStream(); }, 1500 * notifStreamRetry);
  }
}
function updateBellChip() {
  const chip = $('#userChip');
  if (chip && me) chip.innerHTML = bellHtml() + `<button class="chipBalance" onclick="showPage('wallet')">৳ ${Number(me.user.balance || 0).toFixed(2)}</button>`;
}
function startNotifPolling() {
  if (notifPollTimer) clearInterval(notifPollTimer);
  if (me && me.notifications && me.notifications.length)
    lastNotifId = Math.max(lastNotifId, ...me.notifications.map(n => n.id));
  notifPollTimer = setInterval(pollNotifications, 30000); /* safety net; SSE is instant */
  startNotifStream();
  if (!window.__notifWakeInit) { window.__notifWakeInit = true;
    const wake = () => { pollNotifications(); startNotifStream(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    window.addEventListener('focus', wake); window.addEventListener('online', wake);
  }
}

/* start live countdown after every render */
const _renderV3 = render;
render = async function () { await _renderV3(); startCountdownTicker(); };

/* ===== Pull-to-refresh (player app + admin panel/app) =====
   Swipe down from the very top -> spinner -> reload latest data
   (matches, wallet, notifications, admin lists) in place.
   No logout, no full page reload, unsaved form typing is preserved. */
(function initPullToRefresh() {
  if (window.__ptrInit) return; window.__ptrInit = true;
  const THRESHOLD = 72; /* px of finger travel needed */
  let startX = 0, startY = 0, pulling = false, pullDist = 0, busy = false, eligible = false;

  const ind = document.createElement('div');
  ind.id = 'ptrIndicator';
  ind.innerHTML = '<span class="ptrSpin"></span><span class="ptrText"></span>';
  document.body.appendChild(ind);
  const spinEl = ind.querySelector('.ptrSpin');
  const textEl = ind.querySelector('.ptrText');

  function setIndicator(dist, mode) {
    /* mode: '' hidden | 'pull' | 'ready' | 'busy' | 'done' */
    if (!mode) { ind.className = ''; ind.style.transform = 'translate(-50%,-70px)'; return; }
    ind.className = 'show ' + mode;
    const y = mode === 'busy' || mode === 'done' ? 14 : Math.min(56, dist * 0.45) - 46;
    ind.style.transform = `translate(-50%,${y}px)`;
    spinEl.style.transform = mode === 'pull' || mode === 'ready'
      ? `rotate(${Math.min(360, dist * 3)}deg)` : '';
    textEl.textContent =
      mode === 'ready' ? L('ছেড়ে দিন, রিফ্রেশ হবে', 'Release to refresh') :
      mode === 'busy' ? L('রিফ্রেশ হচ্ছে...', 'Refreshing...') :
      mode === 'done' ? L('আপডেট হয়েছে ✓', 'Updated ✓') :
      L('টানুন রিফ্রেশ করতে', 'Pull to refresh');
  }

  function snapshotForms() {
    const saved = {};
    document.querySelectorAll('input[id],textarea[id],select[id]').forEach(el => {
      if (['password', 'file'].includes(el.type)) return; /* never carry secrets/files */
      saved[el.id] = el.type === 'checkbox' || el.type === 'radio'
        ? { checked: el.checked } : { value: el.value };
    });
    return saved;
  }
  function restoreForms(saved) {
    Object.entries(saved).forEach(([id, v]) => {
      const el = document.getElementById(id);
      if (!el) return;
      if ('checked' in v) el.checked = v.checked; else if (el.value !== v.value) el.value = v.value;
    });
  }

  async function doRefresh() {
    if (busy) return; busy = true;
    setIndicator(0, 'busy');
    const saved = snapshotForms();
    try {
      state = await api('/api/state'); bootDone();
      if (token && (IS_APP || ADMIN_ROUTE)) {
        try { me = await api('/api/me'); } catch (e) { /* transient error: keep session, never log out on refresh */ }
      }
      if (page === 'admin' || ADMIN_ROUTE) adminState = null; /* admin lists refetch */
      if (me && me.notifications && me.notifications.length)
        lastNotifId = Math.max(lastNotifId, ...me.notifications.map(n => n.id));
      await render();
      restoreForms(saved);
      setIndicator(0, 'done');
    } catch (e) {
      toastErr(L('রিফ্রেশ হয়নি, ইন্টারনেট চেক করে আবার টানুন', 'Refresh failed, check internet and pull again'));
      setIndicator(0, '');
    }
    setTimeout(() => { setIndicator(0, ''); busy = false; }, 650);
  }
  window.__pullRefresh = doRefresh; /* for testing */

  function scrollTopNow() {
    return Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0, document.body.scrollTop || 0);
  }
  function blockedTarget(t) {
    if (!t || !t.closest) return true;
    /* Don't hijack typing, sheets/modals, or inner scroll areas */
    if (t.closest('input,textarea,select,[contenteditable="true"],.sheetOverlay,.joinSheet')) return true;
    let el = t;
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight + 4 && el.scrollTop > 0 &&
          /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return true;
      el = el.parentElement;
    }
    return false;
  }

  document.addEventListener('touchstart', e => {
    eligible = false; pulling = false; pullDist = 0;
    if (busy || e.touches.length !== 1) return;
    if (scrollTopNow() > 0) return;            /* only from the very top */
    if (joinOpen) return;                       /* join sheet open */
    if (blockedTarget(e.target)) return;
    startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    eligible = true;
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!eligible || busy || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    if (!pulling) {
      if (dy < 8) { if (dy < -8 || Math.abs(dx) > 24) eligible = false; return; }
      if (Math.abs(dx) > dy) { eligible = false; return; } /* horizontal swipe: leave it */
      if (scrollTopNow() > 0) { eligible = false; return; }
      pulling = true;
    }
    if (dy <= 0) { pullDist = 0; setIndicator(0, ''); return; }
    pullDist = dy;
    e.preventDefault(); /* stop page bounce / native refresh, we handle it */
    setIndicator(pullDist, pullDist >= THRESHOLD ? 'ready' : 'pull');
  }, { passive: false });

  function endTouch() {
    if (!eligible && !pulling) return;
    const go = pulling && pullDist >= THRESHOLD;
    eligible = false; pulling = false; pullDist = 0;
    if (go) doRefresh(); else if (!busy) setIndicator(0, '');
  }
  document.addEventListener('touchend', endTouch, { passive: true });
  document.addEventListener('touchcancel', endTouch, { passive: true });
})();

/* ===== Pro update 2026-12-27: attractive player features =====
   Prize hero + winners ticker, match filters/sort, HOT/FREE badges,
   share match, 5-minute reminder, deposit quick chips, level progress,
   landing feature cards. Web-layer only, no new app download. */
let matchFilter = 'all';
function openMatches() { return (state.tournaments || []).filter(x => x.status === 'open'); }
function proHeroHtml() {
  const open = openMatches();
  const pool = open.reduce((s, x) => s + totalPrize(x), 0);
  const next = open.map(x => parseStart(x.starts_at)).filter(d => d && d > new Date()).sort((a, b) => a - b)[0];
  const winners = state.winners || [];
  const ticker = winners.length
    ? winners.slice(0, 8).map(w => `🏆 ${esc(w.username)} · #${w.position} · ${w.kills} kills · ${esc(w.tournament)}`).join(' &nbsp;&nbsp;•&nbsp;&nbsp; ')
    : L('⚡ প্রতি কিলে রিওয়ার্ড &nbsp;•&nbsp; 🔑 রুম আইডি শুধু জয়েন করা প্লেয়ারদের &nbsp;•&nbsp; 🎁 বন্ধুকে রেফার করে আয় করুন &nbsp;•&nbsp; 🏆 প্রতিদিন নতুন ম্যাচ',
        '⚡ Per-kill rewards &nbsp;•&nbsp; 🔑 Room ID only for joined players &nbsp;•&nbsp; 🎁 Refer friends and earn &nbsp;•&nbsp; 🏆 New matches daily');
  return `<section class="proHero" id="proHero">
    <div class="proHeroTag">🔥 ${L('আজকের প্রাইজ পুল', "TODAY'S PRIZE POOL")}</div>
    <div class="proHeroPool">৳${bnNum(pool)}</div>
    <div class="proHeroSub">${bnNum(open.length)} ${L('টা ম্যাচ এখন খোলা আছে', 'matches open now')}${next ? ' · ' + L('পরের ম্যাচ', 'Next match') + ' ' + esc(fmtDate(next.toISOString())) : ''}</div>
    <button class="btn proHeroBtn" onclick="selectedMode='';matchFilter='soon';showPage('tournaments')">${L('এখনই খেলুন', 'PLAY NOW')} ▶</button>
    <div class="tickerWrap"><div class="ticker">${ticker}</div></div>
  </section>`;
}
function tournamentsPage() {
  let list = selectedMode ? state.tournaments.filter(x => x.mode === selectedMode) : state.tournaments.slice();
  const ongoing0 = list.filter(x => x.status !== 'completed' && x.status !== 'cancelled');
  const results = list.filter(x => x.status === 'completed');
  let ongoing = ongoing0.slice();
  if (matchFilter === 'free') ongoing = ongoing.filter(x => Number(x.entry_fee) === 0);
  else if (matchFilter === 'low') ongoing = ongoing.filter(x => Number(x.entry_fee) > 0 && Number(x.entry_fee) <= 20);
  else if (matchFilter === 'big') ongoing.sort((a, b) => totalPrize(b) - totalPrize(a));
  else if (matchFilter === 'soon') ongoing.sort((a, b) => (parseStart(a.starts_at) || 9e15) - (parseStart(b.starts_at) || 9e15));
  const shown = matchTab === 'results' ? results : ongoing;
  const chip = (k, label) => `<button class="chip ${matchFilter === k ? 'on' : ''}" onclick="matchFilter='${k}';render()">${label}</button>`;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')\">←</button>
    <h2>${selectedMode ? esc(selectedMode) : L('ফ্রি ফায়ার ম্যাচ', 'Free Fire Matches')}</h2></div>
  ${selectedMode ? `<button class="chip" onclick="selectedMode='';render()">${L('সব মোড', 'All modes')}</button>` : ''}
  <div class="tabRow">
    <button class="${matchTab === 'ongoing' ? 'on' : ''}" onclick="matchTab='ongoing';render()">🎮 ${L('চলমান', 'ONGOING')}</button>
    <button class="${matchTab === 'results' ? 'on' : ''}" onclick="matchTab='results';render()">🏆 ${L('রেজাল্ট', 'RESULTS')}</button>
  </div>
  ${matchTab === 'ongoing' ? `<div class="chipRow proFilters">${chip('all', L('সব', 'All'))}${chip('soon', '⏰ ' + L('শীঘ্রই শুরু', 'Starting Soon'))}${chip('free', '🆓 ' + L('ফ্রি', 'Free'))}${chip('low', '৳ ' + L('কম এন্ট্রি', 'Low Entry'))}${chip('big', '🏆 ' + L('বড় প্রাইজ', 'Big Prize'))}</div>` : ''}
  <div class="matchList">${shown.map(x => matchTab === 'results' ? resultCard(x) : tournamentCard(x)).join('') ||
    (matchTab === 'results' ? `<p class="muted">${L('এখনো কোনো রেজাল্ট নেই।', 'No results yet.')}</p>`
    : `<div class="card emptyModeCard"><div style="font-size:40px">🎮</div><h3>${L('এই ফিল্টারে এখন কোনো ম্যাচ নেই', 'No match in this filter right now')}</h3>
       <p class="muted">${L('অন্য ফিল্টার দেখুন, অথবা অ্যাডমিন নতুন ম্যাচ তৈরি করলেই এখানে দেখা যাবে।', 'Try another filter, or wait for admin to create a new match.')}</p></div>`)}</div>`;
}
async function shareMatch(id) {
  const x = state.tournaments.find(t2 => t2.id === id); if (!x) return;
  const text = `🔥 ${x.name} (${x.mode}) — ${L('মোট প্রাইজ', 'Total Prize')} ৳${totalPrize(x)}, ${L('প্রতি কিল', 'Per Kill')} ৳${x.per_kill}, ${L('এন্ট্রি', 'Entry')} ৳${x.entry_fee}! NE ESPORTS BD-তে জয়েন করো।`;
  if (!(await nativeShare('NE ESPORTS BD', text, SITE_URL))) copyText(text + ' ' + SITE_URL, L('ম্যাচের তথ্য', 'Match info'));
}
function matchBadges(x, pct, need) {
  let b = '';
  if (Number(x.entry_fee) === 0) b += `<span class="proBadge free">🆓 FREE</span>`;
  if (pct >= 70 && need > 0) b += `<span class="proBadge hot">🔥 ${L('প্রায় ভরে গেছে', 'FILLING FAST')}</span>`;
  if (need > 0 && need <= 5) b += `<span class="proBadge last">⏳ ${L('মাত্র', 'Only')} ${need} ${L('টা স্লট বাকি', 'slots left')}</span>`;
  return b ? `<div class="proBadges">${b}</div>` : '';
}
const _tournamentCardPro = tournamentCard;
tournamentCard = function (x) {
  let html = _tournamentCardPro(x);
  const need = Math.max(0, x.slots - x.joined);
  const pct = x.slots ? Math.min(100, Math.round(x.joined / x.slots * 100)) : 0;
  html = html.replace('<div class="matchNums">', matchBadges(x, pct, need) + '<div class="matchNums">');
  html = html.replace('</button></div>\n    ${', '</button></div>\n    ${'); /* no-op safeguard */
  html = html.replace(/<div class="matchBottom"/, `<div class="cardBtnRow"><button class="viewMore shareMatchBtn" onclick="shareMatch(${x.id})">↗ ${L('বন্ধুদের শেয়ার করুন', 'SHARE WITH FRIENDS')}</button></div><div class="matchBottom"`);
  return html;
};
/* 5-minute match reminder (while app is open) */
function remindMatch(id) {
  const x = state.tournaments.find(t2 => t2.id === id); if (!x) return;
  let list = []; try { list = JSON.parse(localStorage.getItem('matchReminders') || '[]'); } catch {}
  if (!list.some(r => r.id === id)) list.push({ id, name: x.name, at: x.starts_at, done: false });
  localStorage.setItem('matchReminders', JSON.stringify(list));
  toastOk('⏰ ' + L('ম্যাচ শুরুর ৫ মিনিট আগে মনে করিয়ে দেবো', 'We will remind you 5 minutes before the match'));
}
setInterval(() => {
  let list = []; try { list = JSON.parse(localStorage.getItem('matchReminders') || '[]'); } catch { return; }
  let changed = false;
  list.forEach(r => {
    const d = parseStart(r.at); if (!d || r.done) return;
    const mins = (d - Date.now()) / 60000;
    if (mins <= 5 && mins > -2) {
      r.done = true; changed = true;
      toastOk('⏰ ' + r.name + ' — ' + L('ম্যাচ শুরু হতে আর মাত্র কয়েক মিনিট!', 'match starts in a few minutes!'));
      try { playNotifSound('room'); } catch {}
    }
  });
  if (changed) localStorage.setItem('matchReminders', JSON.stringify(list.filter(r => !r.done)));
}, 30000);
/* Inject pro blocks after each render */
const _renderPro = render;
render = async function () {
  await _renderPro();
  try {
    const app = document.getElementById('app'); if (!app || !state) return;
    if (IS_APP && page === 'modes' && allModesOpen && me && !document.getElementById('proHero'))
      app.insertAdjacentHTML('afterbegin', proHeroHtml());
    if (!IS_APP && !ADMIN_ROUTE && page === 'home' && !document.getElementById('proFeatures')) {
      const feats = [
        ['⚡', L('প্রতি কিলে রিওয়ার্ড', 'Per-Kill Rewards'), L('প্রতিটা কিলেই টাকা, শুধু জিতলেই নয়।', 'Earn on every kill, not only for winning.')],
        ['🔑', L('প্রাইভেট রুম আইডি', 'Private Room ID'), L('রুম আইডি ও পাসওয়ার্ড শুধু জয়েন করা প্লেয়ারদের জন্য।', 'Room ID & password only for joined players.')],
        ['🎁', L('রেফার করে আয়', 'Refer & Earn'), L('বন্ধুকে আনুন, তার এন্ট্রি ফি থেকে কমিশন পান।', 'Bring friends and earn commission from their entry fees.')],
        ['🏆', L('প্রতিদিন নতুন ম্যাচ', 'Daily New Matches'), L('Solo, Duo, Squad, Lone Wolf — সব মোডেই ম্যাচ।', 'Solo, Duo, Squad, Lone Wolf — matches in every mode.')]
      ];
      const winners = state.winners || [];
      app.insertAdjacentHTML('beforeend', `<div id="proFeatures"><h2>⭐ ${L('কেন NE ESPORTS BD?', 'Why NE ESPORTS BD?')}</h2>
        <div class="grid">${feats.map(f => `<div class="card proFeat"><div class="proFeatIcon">${f[0]}</div><h3>${f[1]}</h3><p class="muted">${f[2]}</p></div>`).join('')}</div>
        ${winners.length ? `<h2>🏆 ${L('সাম্প্রতিক বিজয়ীরা', 'Recent Winners')}</h2><div class="card">${winners.slice(0, 5).map(w => `<div class="participantRow"><span class="rankNum">${w.position}</span> ${esc(w.username)} · ${w.kills} kills · ${esc(w.tournament)}</div>`).join('')}</div>` : ''}</div>`);
    }
    if (IS_APP && page === 'matchDetail' && !document.getElementById('proMatchActions')) {
      const bar = app.querySelector('.joinBar');
      if (bar) bar.insertAdjacentHTML('beforebegin', `<div class="cardBtnRow" id="proMatchActions" style="margin:12px 0">
        <button class="viewMore shareMatchBtn" onclick="shareMatch(${selectedMatchId})">↗ ${L('শেয়ার করুন', 'SHARE')}</button>
        <button class="viewMore" onclick="remindMatch(${selectedMatchId})">⏰ ${L('৫ মিনিট আগে মনে করিয়ে দিন', 'REMIND ME')}</button></div>`);
    }
    if (IS_APP && page === 'deposit' && depositStep === 1 && !document.getElementById('proChips')) {
      const inp = document.getElementById('d_amount');
      if (inp) inp.insertAdjacentHTML('afterend', `<div class="chipRow" id="proChips">${[20, 50, 100, 200, 500].map(a =>
        `<button class="chip" onclick="document.getElementById('d_amount').value=${a}">৳${a}</button>`).join('')}</div>`);
    }
    if (IS_APP && page === 'profile' && me && !document.getElementById('proLevel')) {
      const xp = Number(me.user.xp || 0), lvl = me.user.level || 'Rookie';
      const pct = Math.min(100, xp % 100);
      const head = app.querySelector('.balanceCard');
      if (head) head.insertAdjacentHTML('beforebegin', `<div class="card proLevel" id="proLevel">
        <div class="proLevelRow"><span>⭐ ${L('লেভেল', 'Level')}: <b>${esc(lvl)}</b></span><span>${bnNum(xp)} XP</span></div>
        <div class="slotBar"><div style="width:${pct}%"></div></div>
        <div class="muted">${L('আরো ম্যাচ খেলুন, XP বাড়ান, পরের লেভেলে উঠুন!', 'Play more matches, earn XP, level up!')}</div></div>`);
    }
  } catch (e) { /* pro blocks are decorative; never break the app */ }
};

/* ===== Liquid Glass update 2026-12-27 (iPhone-style) ===== */
function openSupport() {
  const url = (state && state.support && state.support.url) || 'https://t.me/NE_ESPORTS_BD';
  window.location.href = url;
}
function bottomNavHtml() {
  const items = me
    ? [['modes', '🎮', L('মোড', 'Modes')],
       ...(cz().leaderboardEnabled === false ? [] : [['ranking', '🏆', L('র‍্যাংক', 'Rank')]]),
       ['wallet', '👛', L('ওয়ালেট', 'Wallet')],
       ['support', '🎧', L('সাপোর্ট', 'Support')],
       ['profile', '👤', t('profile')]]
    : [['modes', '🎮', L('মোড', 'Modes')], ['login', '👤', t('login')], ['register', '📝', t('register')]];
  return items.map(([p, icon, label]) => {
    const badge = (p === 'notifications' && unreadCount()) ? `<span class="glassBadge">${unreadCount() > 99 ? '99+' : unreadCount()}</span>` : '';
    return `<button class="${page === p ? 'on' : ''}" onclick="${p === 'support' ? 'openSupport()' : `showPage('${p}')`}"><span class="bIcon">${icon}${badge}</span><span class="bLabel">${label}</span></button>`;
  }).join('');
}
/* Floating liquid-glass refresh button */
(function () {
  if (!IS_APP || ADMIN_ROUTE || document.getElementById('glassRefresh')) return;
  const b = document.createElement('button');
  b.id = 'glassRefresh';
  b.innerHTML = '⟳';
  b.title = L('রিফ্রেশ', 'Refresh');
  b.onclick = async () => {
    b.classList.add('spinning');
    try { if (window.__pullRefresh) await window.__pullRefresh(); else await load(); }
    catch (e) {}
    setTimeout(() => b.classList.remove('spinning'), 600);
  };
  document.body.appendChild(b);
})();

/* ===== Profile gaming logo (1:1) 2026-12-27 ===== */
async function uploadAvatar(input) {
  const file = input.files && input.files[0]; if (!file) return;
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const size = 384, cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    const side = Math.min(img.width, img.height);
    cv.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
    const data = cv.toDataURL('image/jpeg', 0.88);
    await api('/api/profile/avatar', { method: 'POST', body: { avatar: data } });
    toastOk('✅ ' + L('প্রোফাইল ছবি বসানো হয়েছে', 'Profile picture set'));
    await load();
  } catch (e) { toastErr(e.message || L('ছবি বসানো যায়নি', 'Could not set picture')); }
}
async function removeAvatar() {
  try { await api('/api/profile/avatar', { method: 'POST', body: { avatar: '' } }); toastOk(L('ছবি সরানো হয়েছে', 'Picture removed')); await load(); }
  catch (e) { toastErr(e.message); }
}
const _renderAvatar = render;
render = async function () {
  await _renderAvatar();
  try {
    if (!IS_APP || !me) return;
    if (page === 'profile') {
      const av = document.querySelector('.profileHead .avatar');
      if (av && !document.getElementById('avatarBtn')) {
        if (me.user.avatar) av.innerHTML = `<img src="${me.user.avatar}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
        av.style.position = 'relative'; av.style.overflow = 'visible'; av.style.cursor = 'pointer';
        av.title = L('ছবি বদলান', 'Change picture');
        av.onclick = () => document.getElementById('avatarInput').click();
        av.insertAdjacentHTML('beforeend', `<span id="avatarBtn">📷</span>`);
        av.insertAdjacentHTML('afterend', `<input type="file" id="avatarInput" accept="image/*" style="display:none" onchange="uploadAvatar(this)">`);
        const head = document.querySelector('.profileHead');
        if (head && !document.getElementById('avatarHint'))
          head.insertAdjacentHTML('afterend', `<div class="avatarHint" id="avatarHint">🖼 ${L('প্রোফাইলের ছবিতে চাপ দিয়ে আপনার 1:1 গেমিং লোগো বসান', 'Tap your profile picture to set your 1:1 gaming logo')}${me.user.avatar ? ` · <a href="#" onclick="removeAvatar();return false">${L('ছবি সরান', 'Remove')}</a>` : ''}</div>`);
      }
    }
    if (page === 'ranking') {
      const list = rankTab === 'lifetime' ? (state.leaderboardLifetime || []) : [];
      document.querySelectorAll('.rankRow .rankName').forEach((el, i) => {
        const x = list[i];
        if (x && x.avatar && !el.querySelector('img'))
          el.insertAdjacentHTML('afterbegin', `<img class="rankAvatar" src="${x.avatar}" alt=""> `);
      });
    }
  } catch (e) {}
};

/* ===== Search player by NE UID (public profile, no contact info) ===== */
let searchedPlayer = null;
function playerSearchHtml() {
  return `<div class="card playerSearch" id="playerSearch">
    <h3>🔎 ${L('প্লেয়ার খুঁজুন', 'Search Player')}</h3>
    <div class="searchRow">
      <input id="playerSearchInput" placeholder="${L('NE UID দিন, যেমন NE-100001', 'Enter NE UID, e.g. NE-100001')}" onkeydown="if(event.key==='Enter')searchPlayer()">
      <button class="btn small" onclick="searchPlayer()">${L('খুঁজুন', 'Search')}</button>
    </div>
    <div class="muted">${L('শুধু নাম, ছবি আর খেলার হিসাব দেখা যাবে — কারো নম্বর বা Gmail দেখা যাবে না।', 'Only name, picture and match record are visible — no phone number or Gmail.')}</div>
  </div>`;
}
async function searchPlayer() {
  const inp = document.getElementById('playerSearchInput');
  const key = (inp && inp.value || '').trim();
  if (!key) return toastErr(L('NE UID দিন', 'Enter an NE UID'));
  try {
    const r = await api('/api/player/' + encodeURIComponent(key));
    searchedPlayer = r.player;
    page = 'playerProfile'; render(); window.scrollTo(0, 0);
  } catch (e) { toastErr(e.message); }
}
function playerProfileHtml() {
  const p = searchedPlayer;
  if (!p) return `<p class="muted">—</p>`;
  const stat = (icon, val, label) => `<div class="ppStat"><div class="ppIcon">${icon}</div><b>${val}</b><small>${label}</small></div>`;
  return `<div class="pageHead"><button class="backBtn" onclick="showPage('modes')">←</button><h2>${L('প্লেয়ার প্রোফাইল', 'Player Profile')}</h2></div>
  <div class="card ppHead">
    <div class="avatar ppAvatar">${p.avatar ? `<img src="${p.avatar}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` : esc((p.name || 'N').slice(0, 1).toUpperCase())}</div>
    <h2>${esc(p.name)}</h2>
    <div class="muted">@${esc(p.username)} · UID: ${esc(p.playerId)}</div>
    <div class="ppBadges"><span class="badge">⭐ ${esc(p.level)} · ${bnNum(p.xp)} XP</span>
    ${p.globalRank ? `<span class="badge">🏆 ${L('র‍্যাংক', 'Rank')} #${p.globalRank}</span>` : ''}
    ${p.memberSince ? `<span class="badge">📅 ${L('যোগ দিয়েছেন', 'Joined')} ${esc(p.memberSince)}</span>` : ''}</div>
    ${p.achievements.length ? `<div>${p.achievements.map(a => `<span class="badge">🏆 ${esc(a)}</span>`).join(' ')}</div>` : ''}
  </div>
  <div class="ppGrid">
    ${stat('🎮', bnNum(p.matches), L('ম্যাচ খেলেছে', 'Matches'))}
    ${stat('🏆', bnNum(p.wins), L('জয়', 'Wins'))}
    ${stat('⚡', bnNum(p.kills), L('মোট কিল', 'Total Kills'))}
    ${stat('🎟', '৳' + bnNum(p.totalEntry), L('মোট এন্ট্রি ফি', 'Total Entry'))}
    ${stat('💰', '৳' + bnNum(p.totalPrize), L('মোট প্রাইজ জিতেছে', 'Prize Won'))}
    ${stat('👑', '৳' + bnNum(p.verifiedWinnings), L('ভেরিফাইড আয়', 'Verified Winnings'))}
  </div>
  <div class="card"><h3>📋 ${L('সাম্প্রতিক রেজাল্ট', 'Recent Results')}</h3>
    ${p.recentResults.length ? p.recentResults.map(r => `<div class="participantRow">
      <span class="rankNum">${r.position === 1 ? '🥇' : r.position === 2 ? '🥈' : r.position === 3 ? '🥉' : r.position}</span>
      <span>${esc(r.name)} <span class="muted">(${esc(r.mode)})</span></span>
      <span style="margin-left:auto">${r.kills} kills · <b>৳${r.paid}</b></span></div>`).join('')
      : `<p class="muted">${L('এখনো কোনো রেজাল্ট নেই।', 'No results yet.')}</p>`}
  </div>
  <p class="muted" style="text-align:center">🔒 ${L('এই প্লেয়ারের নম্বর, Gmail ও ব্যালেন্স গোপন রাখা হয়েছে।', "This player's phone, Gmail and balance are kept private.")}</p>`;
}
const _renderSearch = render;
render = async function () {
  await _renderSearch();
  try {
    if (!IS_APP || !me) return;
    const app = document.getElementById('app'); if (!app) return;
    if (page === 'playerProfile') { app.innerHTML = playerProfileHtml(); return; }
    if (((page === 'modes' && allModesOpen) || page === 'ranking') && !document.getElementById('playerSearch')) {
      const hero = document.getElementById('proHero');
      if (hero) hero.insertAdjacentHTML('afterend', playerSearchHtml());
      else app.insertAdjacentHTML('afterbegin', playerSearchHtml());
    }
  } catch (e) {}
};

/* ===== Account security: change password/Gmail/number with direct Gmail code ===== */
let secKind = '', secSent = false, secMasked = '';
function securityHtml() {
  const btn = (k, label) => `<button class="chip ${secKind === k ? 'on' : ''}" onclick="startSecurity('${k}')">${label}</button>`;
  let body = `<div class="chipRow">${btn('password', '🔑 ' + L('পাসওয়ার্ড বদলান', 'Change Password'))}${btn('email', '✉ ' + L('Gmail বদলান', 'Change Gmail'))}${btn('phone', '📱 ' + L('নম্বর বদলান', 'Change Number'))}</div>`;
  if (secKind && secSent) {
    const field = secKind === 'password'
      ? `<label>${L('নতুন পাসওয়ার্ড', 'New Password')}</label><span class="passWrap"><input id="sec_value" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>
         <label>${L('আবার নতুন পাসওয়ার্ড', 'Confirm New Password')}</label><span class="passWrap"><input id="sec_confirm" type="password"><button type="button" class="eyeBtn off" onclick="togglePass(this)" aria-label="Show password">👁</button></span>`
      : secKind === 'email'
      ? `<label>${L('নতুন Gmail', 'New Gmail')}</label><input id="sec_value" type="email" placeholder="example@gmail.com">`
      : `<label>${L('নতুন মোবাইল নম্বর', 'New Mobile Number')}</label><input id="sec_value" type="tel" placeholder="01XXXXXXXXX">`;
    body += `<p class="muted">📩 ${L('কোড সরাসরি আপনার Gmail-এ পাঠানো হয়েছে', 'Code sent directly to your Gmail')}${secMasked ? ' (' + esc(secMasked) + ')' : ''} — ${L('Spam ফোল্ডারও দেখুন। কোনো আইডি বা Gmail লেখা লাগবে না।', 'check Spam too. No ID or Gmail typing needed.')}</p>
      <label>${L('Gmail-এর কোড', 'Code from Gmail')}</label><input id="sec_code" inputmode="numeric" placeholder="123456">
      ${field}
      <button class="btn bigBtn" onclick="confirmSecurity()">✓ ${L('কনফার্ম করুন', 'CONFIRM')}</button>
      <p style="text-align:center"><a href="#" onclick="startSecurity('${secKind}');return false">${L('আবার কোড পাঠান', 'Resend code')}</a></p>`;
  } else if (secKind) {
    body += `<p class="muted">${L('কোড পাঠানো হচ্ছে...', 'Sending code...')}</p>`;
  }
  return `<div class="card" id="securityCard"><h3>🔐 ${L('অ্যাকাউন্ট সিকিউরিটি', 'Account Security')}</h3>
    <p class="muted">${L('পাসওয়ার্ড, Gmail বা নম্বর বদলাতে চাপ দিন — কোড সরাসরি আপনার Gmail-এ যাবে।', 'Tap to change password, Gmail or number — the code goes directly to your Gmail.')}</p>${body}</div>`;
}
async function startSecurity(kind) {
  secKind = kind; secSent = false; render();
  try {
    const r = await api('/api/security/send-code', { method: 'POST', body: {} });
    secSent = true; secMasked = r.maskedEmail || '';
    toastOk('📩 ' + L('কোড আপনার Gmail-এ পাঠানো হয়েছে', 'Code sent to your Gmail'));
  } catch (e) { toastErr(e.message); secKind = ''; }
  render();
}
async function confirmSecurity() {
  try {
    const r = await api('/api/security/change', { method: 'POST', body: {
      code: $('#sec_code').value, kind: secKind,
      value: $('#sec_value').value, confirm: ($('#sec_confirm') || {}).value || '' } });
    if (r.token) { token = r.token; localStorage.setItem('token', token); }
    const label = secKind === 'password' ? L('পাসওয়ার্ড বদলানো হয়েছে', 'Password changed')
      : secKind === 'email' ? L('Gmail বদলানো হয়েছে', 'Gmail changed') : L('নম্বর বদলানো হয়েছে', 'Number changed');
    secKind = ''; secSent = false;
    toastOk('✅ ' + label);
    await load();
  } catch (e) { toastErr(e.message); }
}
const _renderSec = render;
render = async function () {
  await _renderSec();
  try {
    if (!me) return;
    const app = document.getElementById('app'); if (!app) return;
    if (IS_APP && page === 'profile' && !document.getElementById('securityCard'))
      app.insertAdjacentHTML('beforeend', securityHtml());
    else if (ADMIN_ROUTE && !document.getElementById('securityCard'))
      app.insertAdjacentHTML('afterbegin', securityHtml());
    else if (document.getElementById('securityCard') && (secKind || page === 'profile' || ADMIN_ROUTE)) {
      /* keep form state across re-renders triggered by startSecurity */
      const old = document.getElementById('securityCard');
      if (old && !old.dataset.fresh) { old.outerHTML = securityHtml(); const n = document.getElementById('securityCard'); if (n) n.dataset.fresh = '1'; }
    }
  } catch (e) {}
};

/* ===== Premium customize 2026-12-27: confetti + haptics ===== */
function confettiBurst() {
  const colors = ['#8B5CF6', '#2563EB', '#06D6E9', '#facc15', '#22c55e', '#db2777'];
  for (let i = 0; i < 70; i++) {
    const s = document.createElement('span');
    s.className = 'confettiPiece';
    s.style.left = (20 + Math.random() * 60) + 'vw';
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = (Math.random() * 0.25) + 's';
    s.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 2600);
  }
  try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch {}
}
const _confirmJoinFx = confirmJoin;
confirmJoin = async function (id) {
  await _confirmJoinFx(id);
  if (me && me.myEntries && me.myEntries.some(e => e.tournament_id === id)) confettiBurst();
};
document.addEventListener('click', e => {
  if (e.target.closest('#bottomNav button, .joinBtn, .bigJoin, .modeCard'))
    try { navigator.vibrate && navigator.vibrate(12); } catch {}
}, true);

/* ===== XP Rank Tiers: Bronze → Grandmaster ===== */
const TIERS = [
  { name: 'Bronze', need: 0, icon: '🥉', cls: 'bronze' },
  { name: 'Silver', need: 200, icon: '🥈', cls: 'silver' },
  { name: 'Gold', need: 500, icon: '🥇', cls: 'gold' },
  { name: 'Platinum', need: 1000, icon: '💠', cls: 'platinum' },
  { name: 'Diamond', need: 2000, icon: '💎', cls: 'diamond' },
  { name: 'Heroic', need: 3500, icon: '🔥', cls: 'heroic' },
  { name: 'Master', need: 5500, icon: '👑', cls: 'master' },
  { name: 'Grandmaster', need: 8000, icon: '🏆', cls: 'grandmaster' }
];
function tierOf(xp) {
  let t = TIERS[0], next = null;
  for (let i = 0; i < TIERS.length; i++) { if (xp >= TIERS[i].need) { t = TIERS[i]; next = TIERS[i + 1] || null; } }
  const pct = next ? Math.min(100, Math.round((xp - t.need) / (next.need - t.need) * 100)) : 100;
  return { tier: t, next, pct, left: next ? next.need - xp : 0 };
}
function tierCardHtml(xp) {
  const { tier, next, pct, left } = tierOf(xp);
  return `<div class="card tierCard tier-${tier.cls}" id="tierCard">
    <div class="tierTop"><div class="tierEmblem">${tier.icon}</div>
      <div><div class="tierName">${tier.name.toUpperCase()}</div>
      <div class="muted">${bnNum(xp)} XP${next ? ' · ' + L('পরের ধাপ', 'Next') + ' ' + next.icon + ' ' + next.name + ' — ' + L('আরো', 'need') + ' ' + bnNum(left) + ' XP' : ' · ' + L('সর্বোচ্চ ধাপ!', 'Highest tier!')}</div></div>
      <div class="tierPct">${bnNum(pct)}%</div></div>
    <div class="tierBar"><div style="width:${pct}%"></div></div>
    <div class="tierLadder">${TIERS.map(t => `<div class="tierStep ${xp >= t.need ? 'unlocked' : 'locked'} ${t.name === tier.name ? 'current' : ''}" title="${t.name} · ${t.need} XP">
      <div class="tierStepIcon">${xp >= t.need ? t.icon : '🔒'}</div><small>${t.name}</small><small class="muted">${bnNum(t.need)}</small></div>`).join('')}</div>
    <div class="muted" style="text-align:center">${L('ম্যাচ খেললেই XP বাড়বে — জিতলে আর কিল করলে আরো বেশি! ধাপ যত উপরে, প্রোফাইল তত প্রিমিয়াম।', 'Play matches to earn XP — wins and kills give more! Higher tier, more premium profile.')}</div>
  </div>`;
}
const _renderTier = render;
render = async function () {
  await _renderTier();
  try {
    if (!IS_APP || !me) return;
    if (page === 'profile') {
      const old = document.getElementById('proLevel'); if (old) old.remove();
      const xp = Number(me.user.xp || 0);
      const { tier } = tierOf(xp);
      const head = document.querySelector('.profileHead');
      if (head) {
        head.classList.add('tierHead', 'tier-' + tier.cls);
        const h2 = head.querySelector('h2');
        if (h2 && !head.querySelector('.tierBadge'))
          h2.insertAdjacentHTML('beforeend', ` <span class="tierBadge tier-${tier.cls}">${tier.icon} ${tier.name}</span>`);
      }
      if (!document.getElementById('tierCard')) {
        const bal = document.querySelector('.balanceCard');
        if (bal) bal.insertAdjacentHTML('beforebegin', tierCardHtml(xp));
      }
    }
    if (page === 'playerProfile' && searchedPlayer) {
      const { tier } = tierOf(Number(searchedPlayer.xp || 0));
      const pp = document.querySelector('.ppHead');
      if (pp && !document.getElementById('tierCard')) {
        pp.classList.add('tierHead', 'tier-' + tier.cls);
        pp.insertAdjacentHTML('afterend', tierCardHtml(Number(searchedPlayer.xp || 0)));
      }
    }
  } catch (e) {}
};

/* ===== Premium tier avatar frames (Prime-style wings/crown, no number) ===== */
const TIER_FRAME = {
  bronze:     { c1:'#92400e', c2:'#f59e0b', c3:'#fde68a', wings:1, scale:.82, crown:0, gem:0 },
  silver:     { c1:'#6b7280', c2:'#d1d5db', c3:'#ffffff', wings:1, scale:.9,  crown:0, gem:0 },
  gold:       { c1:'#b45309', c2:'#facc15', c3:'#fef3c7', wings:2, scale:.96, crown:1, gem:0 },
  platinum:   { c1:'#0e7490', c2:'#67e8f9', c3:'#ecfeff', wings:2, scale:1.02, crown:1, gem:1 },
  diamond:    { c1:'#0369a1', c2:'#38bdf8', c3:'#e0f2fe', wings:3, scale:1.08, crown:1, gem:1 },
  heroic:     { c1:'#991b1b', c2:'#f97316', c3:'#fde68a', wings:3, scale:1.14, crown:2, gem:1 },
  master:     { c1:'#6d28d9', c2:'#c084fc', c3:'#fae8ff', wings:4, scale:1.2,  crown:2, gem:1 },
  grandmaster:{ c1:'#b45309', c2:'#facc15', c3:'#ffffff', wings:4, scale:1.3,  crown:3, gem:1 }
};
function tierFrameSvg(cls) {
  const f = TIER_FRAME[cls] || TIER_FRAME.bronze;
  const gid = 'tg-' + cls;
  let feathers = '';
  for (let i = 0; i < f.wings; i++) {
    const y = 122 - i * 17, len = (40 + i * 10) * f.scale, lift = 30 + i * 15;
    feathers += `<path d="M62 ${y} L${62 - len} ${y - lift} L${58 - len * .55} ${y + 6} L${62 - len * .8} ${y + 18} L64 ${y + 22} Z" fill="url(#${gid})" stroke="${f.c1}" stroke-width="2"/>`;
    feathers += `<path d="M138 ${y} L${138 + len} ${y - lift} L${142 + len * .55} ${y + 6} L${138 + len * .8} ${y + 18} L136 ${y + 22} Z" fill="url(#${gid})" stroke="${f.c1}" stroke-width="2"/>`;
  }
  let crown = '';
  if (f.crown) {
    const w = 24 + f.crown * 8, h = 15 + f.crown * 6, cy = 34 - f.crown * 3;
    crown = `<path d="M${100 - w} ${cy + h} L${100 - w - 6} ${cy - 8} L${100 - w * .45} ${cy + 8} L100 ${cy - h} L${100 + w * .45} ${cy + 8} L${100 + w + 6} ${cy - 8} L${100 + w} ${cy + h} Z" fill="url(#${gid})" stroke="${f.c1}" stroke-width="2.5"/>`;
  }
  const gem = f.gem ? `<path d="M100 158 L112 172 L100 190 L88 172 Z" fill="${f.c2}" stroke="${f.c3}" stroke-width="2"/>` : '';
  const spikes = cls === 'grandmaster' || cls === 'master'
    ? `<path d="M38 62 L22 30 L52 48 Z M162 62 L178 30 L148 48 Z" fill="${f.c3}" opacity=".9"/>` : '';
  const sparkles = [[24,52],[176,52],[14,108],[186,108],[42,168],[158,168]].map(([x,y],i) =>
    `<path d="M${x} ${y-9} L${x+2.6} ${y-2.6} L${x+9} ${y} L${x+2.6} ${y+2.6} L${x} ${y+9} L${x-2.6} ${y+2.6} L${x-9} ${y} L${x-2.6} ${y-2.6} Z" fill="${f.c3}">
       <animate attributeName="opacity" values="0.15;1;0.15" dur="${1.4 + i * 0.23}s" repeatCount="indefinite"/></path>`).join('');
  return `<svg class="tierFrameSvg" viewBox="0 0 200 200" aria-hidden="true">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${f.c3}"/><stop offset=".5" stop-color="${f.c2}"/><stop offset="1" stop-color="${f.c1}"/>
    </linearGradient>
    <mask id="${gid}-out"><rect width="200" height="200" fill="white"/><circle cx="100" cy="106" r="55" fill="black"/></mask></defs>
    <g mask="url(#${gid}-out)">${spikes}${feathers}${crown}</g>
    <circle cx="100" cy="106" r="54" fill="none" stroke="url(#${gid})" stroke-width="${5 + f.wings}"/>
    <circle cx="100" cy="106" r="61" fill="none" stroke="${f.c2}" stroke-width="1.6" opacity=".65"/>
    ${gem}${sparkles}</svg>`;
}
function addTierFrame(avatarEl, cls) {
  if (!avatarEl || avatarEl.querySelector('.tierFrameSvg')) return;
  avatarEl.classList.add('framedAvatar', 'tier-' + cls);
  avatarEl.insertAdjacentHTML('beforeend', tierFrameSvg(cls));
}
const _renderFrame = render;
render = async function () {
  await _renderFrame();
  try {
    if (!IS_APP) return;
    if (page === 'profile' && me) {
      const { tier } = tierOf(Number(me.user.xp || 0));
      addTierFrame(document.querySelector('.profileHead .avatar'), tier.cls);
    }
    if (page === 'playerProfile' && searchedPlayer) {
      const { tier } = tierOf(Number(searchedPlayer.xp || 0));
      addTierFrame(document.querySelector('.ppAvatar'), tier.cls);
    }
  } catch (e) {}
};

/* ===== Owner unique Rainbow frame — NE ESPORTS BD, no level-up, no ladder ===== */
TIER_FRAME.owner = { c1:'#7c3aed', c2:'#ec4899', c3:'#22d3ee', wings:4, scale:1.3, crown:3, gem:1 };
function ownerCardHtml() {
  return `<div class="card tierCard ownerCard" id="tierCard">
    <div class="ownerTitle">NE ESPORTS BD</div>
  </div>`;
}
const _renderOwner = render;
render = async function () {
  await _renderOwner();
  try {
    if (!IS_APP) return;
    const isOwnerProfile = page === 'profile' && me && me.user.playerId === 'NE-100001';
    const isOwnerSearched = page === 'playerProfile' && searchedPlayer && searchedPlayer.playerId === 'NE-100001';
    if (!isOwnerProfile && !isOwnerSearched) return;
    const oldCard = document.getElementById('tierCard');
    if (oldCard) oldCard.outerHTML = ownerCardHtml();
    document.querySelectorAll('.tierBadge').forEach(b => b.remove());
    const head = document.querySelector(isOwnerProfile ? '.profileHead' : '.ppHead');
    if (head) {
      head.classList.add('ownerHead');
      const h2 = head.querySelector('h2');
      if (h2 && !head.querySelector('.ownerBadge'))
        h2.insertAdjacentHTML('beforeend', ' <span class="ownerBadge">NE ESPORTS BD</span>');
    }
    const av = document.querySelector(isOwnerProfile ? '.profileHead .avatar' : '.ppAvatar');
    if (av) {
      const oldFrame = av.querySelector('.tierFrameSvg');
      if (oldFrame) oldFrame.remove();
      av.classList.add('framedAvatar', 'tier-owner');
      av.insertAdjacentHTML('beforeend', tierFrameSvg('owner'));
    }
  } catch (e) {}
};

/* ===== Pen Edit: name, Free Fire ID name + UID (public), profile picture ===== */
function openEditProfile() {
  const u = me.user;
  const old = document.getElementById('editSheet'); if (old) old.remove();
  document.body.insertAdjacentHTML('beforeend', `<div class="editOverlay" id="editSheet">
    <div class="editCard">
      <h3>✏️ ${L('প্রোফাইল এডিট', 'Edit Profile')}</h3>
      <label>${L('আপনার নাম', 'Your Name')}</label>
      <input id="ep_name" value="${esc(u.name || '')}">
      <label>${L('Free Fire আইডির নাম', 'Free Fire ID Name')}</label>
      <input id="ep_ffname" value="${esc(u.ffName || '')}" placeholder="${L('গেমের ভেতরের নাম', 'In-game name')}">
      <label>Free Fire UID</label>
      <input id="ep_ffuid" value="${esc(u.ffUid || '')}" inputmode="numeric" placeholder="569783007">
      <div class="muted">${L('Free Fire নাম ও UID সবাই দেখতে পারবে।', 'Free Fire name and UID will be visible to everyone.')}</div>
      <label>${L('প্রোফাইল ছবি (1:1 গেমিং লোগো)', 'Profile Picture (1:1 gaming logo)')}</label>
      <label class="btn ghost" style="display:block;text-align:center;cursor:pointer">🖼 ${L('ছবি বেছে নিন', 'Choose Picture')}
        <input type="file" accept="image/*" style="display:none" onchange="uploadAvatar(this)"></label>
      <button class="btn bigJoin" onclick="saveEditProfile()">✅ ${L('সেভ করুন', 'Save')}</button>
      <button class="btn ghost" onclick="document.getElementById('editSheet').remove()">${L('বন্ধ করুন', 'Close')}</button>
    </div></div>`);
}
async function saveEditProfile() {
  try {
    await api('/api/profile', { method: 'POST', body: {
      name: document.getElementById('ep_name').value.trim(),
      ffName: document.getElementById('ep_ffname').value.trim(),
      ffUid: document.getElementById('ep_ffuid').value.trim()
    }});
    const sh = document.getElementById('editSheet'); if (sh) sh.remove();
    toast('✅ ' + L('সেভ হয়েছে', 'Saved'));
    await load(); render();
  } catch (e) { toast(e.message); }
}
const _renderEdit = render;
render = async function () {
  await _renderEdit();
  try {
    if (!IS_APP) return;
    if (page === 'profile' && me) {
      const head = document.querySelector('.profileHead');
      if (head && !head.querySelector('.penEditBtn')) {
        head.insertAdjacentHTML('beforeend',
          `<button class="penEditBtn" onclick="openEditProfile()">✏️ ${L('এডিট', 'Edit')}</button>`);
      }
      const u = me.user;
      if (head && (u.ffName || u.ffUid) && !head.querySelector('.ffPublicLine')) {
        head.insertAdjacentHTML('beforeend',
          `<div class="ffPublicLine">🎮 ${esc(u.ffName || '')}${u.ffName && u.ffUid ? ' · ' : ''}${u.ffUid ? 'FF UID: ' + esc(u.ffUid) : ''}</div>`);
      }
    }
    if (page === 'playerProfile' && searchedPlayer && (searchedPlayer.ffName || searchedPlayer.ffUid)) {
      const pp = document.querySelector('.ppHead');
      if (pp && !pp.querySelector('.ffPublicLine')) {
        pp.insertAdjacentHTML('beforeend',
          `<div class="ffPublicLine">🎮 ${esc(searchedPlayer.ffName || '')}${searchedPlayer.ffName && searchedPlayer.ffUid ? ' · ' : ''}${searchedPlayer.ffUid ? 'FF UID: ' + esc(searchedPlayer.ffUid) : ''}</div>`);
      }
    }
  } catch (e) {}
};

/* ===== Liquid Glass dock: iPhone-smooth continuous slide ===== */
(function () {
  let dragging = false, raf = 0, lastX = 0, downX = 0, suppressClick = false;
  const nav = () => document.querySelector('#bottomNav');
  function pill() {
    const n = nav(); if (!n) return null;
    let p = n.querySelector('.dockPill');
    if (!p) { p = document.createElement('span'); p.className = 'dockPill'; n.prepend(p); }
    return p;
  }
  let pos = null, vel = 0;
  function paint() {
    raf = 0;
    const n = nav(), p = pill(); if (!n || !p) return;
    const r = n.getBoundingClientRect();
    const btns = [...n.querySelectorAll('button')];
    if (!btns.length) return;
    const w = btns[0].offsetWidth;
    const target = Math.max(w / 2 + 6, Math.min(r.width - w / 2 - 6, lastX - r.left));
    if (pos === null) pos = target;
    /* direct follow, stretch from finger speed only: no spring, no oscillation */
    const delta = target - pos; pos = target;
    vel = vel * 0.55 + Math.abs(delta) * 0.45;
    const stretch = Math.min(0.8, vel / (w * 0.55));
    const pw = w * (1 + stretch);
    const x = Math.max(4, Math.min(r.width - pw - 4, pos - pw / 2));
    p.style.transition = 'none';
    p.style.width = pw.toFixed(1) + 'px';
    p.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    p.style.opacity = '1';
    const cx = pos;
    btns.forEach(b => {
      const bc = b.offsetLeft + b.offsetWidth / 2;
      const d = Math.min(1, Math.abs(cx - bc) / (w * 1.15));
      const icon = b.querySelector('.bIcon');
      if (icon) icon.style.transform = 'scale(' + (1.28 - d * 0.28).toFixed(3) + ') translateY(' + (-3 + d * 3).toFixed(1) + 'px)';
      b.style.opacity = String(1 - d * 0.35);
    });
    if (dragging && vel > 0.6) raf = requestAnimationFrame(paint);
  }
  function queue(x) { lastX = x; if (!raf) raf = requestAnimationFrame(paint); }
  function placePill() {
    if (dragging) return;
    const n = nav(), p = pill(); if (!n || !p) return;
    const on = n.querySelector('button.on') || n.querySelector('button');
    if (!on) { p.style.opacity = '0'; return; }
    p.style.transition = 'transform .45s cubic-bezier(.22,1,.36,1),width .45s cubic-bezier(.22,1,.36,1),opacity .2s';
    p.style.width = on.offsetWidth + 'px';
    p.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    p.style.opacity = '1';
  }
  const _obs = new MutationObserver(() => requestAnimationFrame(placePill));
  const _startObs = () => { const n = nav(); if (n) { _obs.observe(n, { childList: true }); placePill(); } else setTimeout(_startObs, 300); };
  _startObs();
  window.addEventListener('resize', placePill);
  function nearestBtn() {
    const n = nav(); if (!n) return null;
    const r = n.getBoundingClientRect(), cx = lastX - r.left;
    let best = null, bd = 1e9;
    n.querySelectorAll('button').forEach(b => {
      const d = Math.abs(cx - (b.offsetLeft + b.offsetWidth / 2));
      if (d < bd) { bd = d; best = b; }
    });
    return best;
  }
  document.addEventListener('pointerdown', e => {
    const n = nav(); if (!n) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || !el.closest || !el.closest('#bottomNav')) return;
    dragging = true; downX = e.clientX; pos = null; vel = 0; n.classList.add('dockSliding'); queue(e.clientX);
  }, { passive: true });
  document.addEventListener('pointermove', e => { if (dragging) queue(e.clientX); }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, e => {
    if (!dragging) return;
    dragging = false;
    const n = nav(), btn = nearestBtn();
    if (n) {
      n.classList.remove('dockSliding');
      /* pill stays visible and glides to the chosen tab: no flash */
      n.querySelectorAll('button').forEach(b => { b.style.opacity = ''; const i = b.querySelector('.bIcon'); if (i) i.style.transform = ''; });
    }
    if (Math.abs(lastX - downX) > 12) suppressClick = true;
    const wasOn = btn && btn.classList.contains('on');
    if (btn) { btn.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn)); placePill(); }
    if (btn && !wasOn) { if (navigator.vibrate) navigator.vibrate(10); btn.click(); }
  }, { passive: true }));
  document.addEventListener('click', e => {
    if (suppressClick && e.target.closest && e.target.closest('#bottomNav')) {
      /* only swallow the browser's own tap-click, not our programmatic one */
      if (e.isTrusted) { e.preventDefault(); e.stopPropagation(); }
      suppressClick = false;
    }
  }, true);
})();

/* ===== Multi-account switcher (Facebook-style) ===== */
function savedAccounts() { try { return JSON.parse(localStorage.getItem('accounts') || '[]').filter(x => x && x.playerId && x.name && x.token); } catch { return []; } }
function storeAccounts(a) { localStorage.setItem('accounts', JSON.stringify(a)); }
function saveLoginOn() { return localStorage.getItem('saveLogin') !== '0'; }
function setSaveLogin(on) {
  if (!on) { confirmReject(() => { localStorage.setItem('saveLogin', '0'); if (me) storeAccounts(savedAccounts().filter(x => x.playerId !== (me.user?me.user.playerId:me.playerId))); render(); }); return; }
  localStorage.setItem('saveLogin', '1'); rememberAccount(); render();
}
function rememberAccount() {
  if (!me || !token || !saveLoginOn()) return;
  const a = savedAccounts().filter(x => x.playerId !== (me.user?me.user.playerId:me.playerId));
  a.unshift({ token, playerId: (me.user?me.user.playerId:me.playerId), name: (me.user?me.user.name:me.name), username: (me.user?me.user.username:me.username), avatar: (me.user?me.user.avatar:me.avatar) || '' });
  storeAccounts(a.slice(0, 2)); /* max 2 accounts */
}
async function switchAccount(playerId) {
  const acc = savedAccounts().find(x => x.playerId === playerId);
  if (!acc || (me && (me.user?me.user.playerId:me.playerId) === playerId)) return;
  if (!saveLoginOn() && me) {
    const curId = (me.user?me.user.playerId:me.playerId);
    const cur = savedAccounts().find(x => x.playerId === curId);
    if (cur) { try { await fetch('/api/logout', { method: 'POST', headers: { authorization: 'Bearer ' + cur.token } }); } catch {} }
    storeAccounts(savedAccounts().filter(x => x.playerId !== curId));
  }
  token = acc.token; localStorage.setItem('token', token);
  page = 'modes'; await load(false); render();
  toast(L('অ্যাকাউন্ট বদলে গেছে: ', 'Switched to ') + (me ? (me.user?me.user.name:me.name) : acc.name));
}
function addAccount() {
  if (savedAccounts().length >= 2) { toast(L('সর্বোচ্চ ২টা আইডি রাখা যাবে। আগে একটা রিমুভ করো।', 'Maximum 2 accounts. Remove one first.'), true); return; }
  page = 'login'; render();
}
function confirmReject(onAgree) {
  const old = document.getElementById('rejectPop'); if (old) old.remove();
  const d = document.createElement('div');
  d.id = 'rejectPop'; d.className = 'rejectPop';
  d.innerHTML = `<div class="rejectCard">
    <div class="glassRoundBtn accRemove" style="margin:0 auto 10px">✕</div>
    <p>${L('তুমি কি নিশ্চিত, সেভ না করে রিজেক্ট করতে চাও?', 'Are you sure you want to reject without saving?')}</p>
    <button class="rejectAgree">${L('আমি সম্মতি দিচ্ছি', 'I agree')}</button>
    <button class="rejectCancel">${L('বাতিল', 'Cancel')}</button></div>`;
  document.body.appendChild(d);
  d.querySelector('.rejectCancel').onclick = () => { d.remove(); render(); };
  d.querySelector('.rejectAgree').onclick = () => { d.remove(); onAgree(); };
}
async function removeAccount(playerId, ev) {
  if (ev) ev.stopPropagation();
  confirmReject(() => doRemoveAccount(playerId));
}
async function doRemoveAccount(playerId, ev) {
  if (ev) ev.stopPropagation();
  const acc = savedAccounts().find(x => x.playerId === playerId);
  if (acc && (!me || (me.user?me.user.playerId:me.playerId) !== playerId)) {
    try { await fetch('/api/logout', { method: 'POST', headers: { authorization: 'Bearer ' + acc.token } }); } catch {}
  }
  storeAccounts(savedAccounts().filter(x => x.playerId !== playerId));
  if (me && (me.user?me.user.playerId:me.playerId) === playerId) { await logoutCurrent(); return; }
  render(); toast(L('আইডি রিমুভ হয়েছে', 'Account removed'));
}
async function logoutCurrent() {
  const cur = me ? (me.user?me.user.playerId:me.playerId) : null;
  if (saveLoginOn()) {
    /* saved: keep this ID logged in on the phone, just switch away.
       Coming back needs no code and no password. */
    rememberAccount();
    const rest = savedAccounts().filter(x => x.playerId !== cur);
    if (rest.length) { token = rest[0].token; localStorage.setItem('token', token); page = 'modes'; await load(false); render(); }
    else { page = 'login'; render(); }
    toast(L('লগইন তথ্য সেভ আছে, পরে কোড-পাসওয়ার্ড লাগবে না', 'Login saved, no code or password needed later'));
    return;
  }
  try { await api('/api/logout', { method: 'POST' }); } catch {}
  const rest = savedAccounts().filter(x => x.playerId !== cur);
  storeAccounts(rest);
  if (rest.length) { token = rest[0].token; localStorage.setItem('token', token); page = 'modes'; await load(false); render(); }
  else { token = ''; localStorage.removeItem('token'); me = null; page = 'login'; render(); }
}
function accountsHtml() {
  const a = savedAccounts();
  const rows = a.map(x => `<div class="accRow ${me && (me.user?me.user.playerId:me.playerId) === x.playerId ? 'accOn' : ''}" onclick="switchAccount('${x.playerId}')">
    ${x.avatar ? `<img class="accAv" src="${x.avatar}">` : `<span class="accAv accAvTxt">${(x.name || '?')[0]}</span>`}
    <span class="accInfo"><b>${x.name}</b><small>${x.playerId}${me && (me.user?me.user.playerId:me.playerId) === x.playerId ? ' · ' + L('চলছে', 'Active') : ''}</small></span>
    ${saveLoginOn() ? '' : `${me && (me.user?me.user.playerId:me.playerId) === x.playerId ? '<span class="glassRoundBtn accTickBtn" title="Active">✓</span>' : ''}
    <button class="glassRoundBtn accRemove" title="Remove" onclick="removeAccount('${x.playerId}',event)">✕</button>`}</div>`).join('');
  return `<div class="card accCard" id="accountsCard"><h3>👥 ${L('অ্যাকাউন্ট বদলাও', 'Switch Account')}</h3>
    ${saveLoginOn() && a.length ? '' : `<label class="saveLoginRow"><input type="checkbox" ${saveLoginOn() ? 'checked' : ''} onchange="setSaveLogin(this.checked)"> ${L('লগইন তথ্য সেভ রাখো (পরে কোড-পাসওয়ার্ড লাগবে না)', 'Save login information (no code/password later)')}</label>`}${rows}
    ${a.length >= 2 ? `<p class="muted" style="margin:6px 0">${L('সর্বোচ্চ ২টা আইডি লগইন রাখা যাবে। নতুন আইডি যোগ করতে আগে একটা রিমুভ করো।', 'Maximum 2 accounts can stay logged in. Remove one to add another.')}</p>` : `<button class="accAdd" onclick="addAccount()">➕ ${L('আরেকটা অ্যাকাউন্ট যোগ করো', 'Add another account')}</button>`}
    <button class="accLogout" onclick="logoutCurrent()">🚪 ${L('এই অ্যাকাউন্ট লগ আউট', 'Log out this account')}</button></div>`;
}
const _renderAcc = render;
render = async function () {
  await _renderAcc();
  try {
    rememberAccount();
    if (page === 'login' && !document.getElementById('saveLoginBox')) {
      const app = document.getElementById('app');
      const btn = app && app.querySelector('button');
      if (btn) btn.insertAdjacentHTML('beforebegin', `<label class="saveLoginRow" id="saveLoginBox"><input type="checkbox" ${saveLoginOn() ? 'checked' : ''} onchange="localStorage.setItem('saveLogin', this.checked ? '1' : '0')"> ${L('লগইন তথ্য সেভ রাখো', 'Save login information')}</label>`);
    }
    if (IS_APP && page === 'profile' && me && !document.getElementById('accountsCard')) {
      const app = document.getElementById('app');
      if (app) app.insertAdjacentHTML('beforeend', accountsHtml());
    }
  } catch (e) {}
};

/* Login + Register both tabs on auth pages */
(function(){const _r=render;render=async function(){await _r();try{
  if(page==='login'||page==='register'){
    const card=document.querySelector('#app .card'); if(!card||card.querySelector('.authTabs'))return;
    const tabs=document.createElement('div');tabs.className='authTabs';
    tabs.innerHTML=`<button class="${page==='login'?'on':''}" onclick="showPage('login')">${t('login')}</button><button class="${page==='register'?'on':''}" onclick="showPage('register')">${t('register')}</button>`;
    card.prepend(tabs);
  }}catch(e){}};})();

