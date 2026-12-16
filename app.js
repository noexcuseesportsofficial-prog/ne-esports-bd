'use strict';
const $ = s => document.querySelector(s);
let lang = localStorage.getItem('lang') || 'bn';
let token = localStorage.getItem('token') || '';
let me = null, state = null, page = 'home', otpCtx = null, deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });

const T = {
  bn: { home:'হোম', tournaments:'টুর্নামেন্ট', ranking:'র‍্যাংকিং', wallet:'ওয়ালেট', profile:'প্রোফাইল', login:'লগইন', register:'রেজিস্ট্রেশন',
    download:'অ্যাপ ডাউনলোড করুন', join:'টুর্নামেন্টে জয়েন করুন', leaderboard:'লিডারবোর্ড দেখুন', how:'কীভাবে খেলবেন',
    step1:'অ্যাপ ইনস্টল করুন', step1d:'নিচের বাটনে চাপ দিয়ে APK ডাউনলোড করে ফোনে ইনস্টল করুন।',
    step2:'অ্যাকাউন্ট খুলুন', step2d:'নাম, ইউজারনেম, Gmail আর মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলুন, Gmail-এর কোড দিয়ে verify করুন।',
    step3:'টাকা যোগ করুন', step3d:'bKash/Nagad-এ টাকা পাঠিয়ে TrxID দিন, অ্যাডমিন যাচাই করে ওয়ালেটে যোগ করবেন।',
    step4:'ম্যাচ খেলুন ও জিতুন', step4d:'টুর্নামেন্টে জয়েন করুন, রুম আইডি পেয়ে খেলুন, জিতলে প্রাইজ ওয়ালেটে যাবে।',
    modes:'টুর্নামেন্ট মোড', featured:'চলমান টুর্নামেন্ট', winners:'সাম্প্রতিক বিজয়ী', players:'রেজিস্টার্ড প্লেয়ার',
    totalT:'মোট টুর্নামেন্ট', prizePaid:'মোট প্রাইজ দেওয়া হয়েছে', entry:'এন্ট্রি ফি', prize:'প্রাইজ', perKill:'প্রতি কিল',
    slots:'স্লট', joinBtn:'জয়েন করুন', joined:'জয়েন করেছেন', full:'স্লট শেষ', closed:'বন্ধ',
    name:'নাম', username:'ইউজারনেম', gmail:'Gmail', mobile:'মোবাইল নম্বর', password:'পাসওয়ার্ড', confirm:'কনফার্ম পাসওয়ার্ড',
    mobileHint:'আপনার যে নম্বরে WhatsApp বা Telegram খোলা আছে, সেই নম্বর দিলে সবচেয়ে ভালো হবে।',
    userOrEmail:'ইউজারনেম বা ইমেইল', forgot:'পাসওয়ার্ড ভুলে গেছেন?', code:'OTP কোড', verify:'Verify করুন', resend:'আবার কোড পাঠান',
    codeHint:'Gmail-এ কোড পাঠানো হয়েছে। Inbox-এ না পেলে Spam ফোল্ডার দেখুন।',
    balance:'ওয়ালেট ব্যালেন্স', deposit:'ডিপোজিট', withdraw:'উইথড্র', amount:'পরিমাণ (৳)', sender:'আপনার নম্বর', trxid:'TrxID',
    method:'পেমেন্ট মেথড', yourNumber:'আপনার bKash/Nagad নম্বর', submit:'সাবমিট', history:'লেনদেনের হিস্ট্রি',
    admin:'অ্যাডমিন প্যানেল', logout:'লগআউট', support:'সাপোর্ট', rules:'নিয়মকানুন', help:'হেল্প সেন্টার',
    notGarena:'এটি অফিসিয়াল Garena অ্যাপ নয়।', comingSoon:'Android অ্যাপ (APK) ডাউনলোড করে ফোনে ইনস্টল করুন। ইনস্টলের সময় ফোন "অজানা অ্যাপ" বলে সতর্ক করতে পারে — Settings থেকে Allow করে Install চাপুন।',
    install:'অ্যাপ ডাউনলোড করুন (APK)', faq:'সাধারণ প্রশ্ন', rank:'র‍্যাংক', winnings:'Verified জয়', level:'লেভেল' },
  en: { home:'Home', tournaments:'Tournaments', ranking:'Ranking', wallet:'Wallet', profile:'Profile', login:'Login', register:'Register',
    download:'Download the App', join:'Join Tournament', leaderboard:'View Leaderboard', how:'How to Play',
    step1:'Install the app', step1d:'Tap the button below to download the APK and install it on your phone.',
    step2:'Create account', step2d:'Register with name, username, Gmail and mobile, then verify with the Gmail code.',
    step3:'Add money', step3d:'Send money via bKash/Nagad, submit the TrxID, admin verifies and credits your wallet.',
    step4:'Play & win', step4d:'Join a tournament, get the room ID, play, and prizes go to your wallet.',
    modes:'Tournament Modes', featured:'Tournaments', winners:'Recent Winners', players:'Registered Players',
    totalT:'Total Tournaments', prizePaid:'Total Prize Paid', entry:'Entry Fee', prize:'Prize', perKill:'Per Kill',
    slots:'Slots', joinBtn:'Join', joined:'Joined', full:'Full', closed:'Closed',
    name:'Name', username:'Username', gmail:'Gmail', mobile:'Mobile Number', password:'Password', confirm:'Confirm Password',
    mobileHint:'It is best to use the number where your WhatsApp or Telegram is open.',
    userOrEmail:'Username or Email', forgot:'Forgot password?', code:'OTP Code', verify:'Verify', resend:'Resend code',
    codeHint:'Code sent to your Gmail. If not in Inbox, check the Spam folder.',
    balance:'Wallet Balance', deposit:'Deposit', withdraw:'Withdraw', amount:'Amount (৳)', sender:'Your number', trxid:'TrxID',
    method:'Payment Method', yourNumber:'Your bKash/Nagad number', submit:'Submit', history:'Transaction History',
    admin:'Admin Panel', logout:'Log out', support:'Support', rules:'Rules', help:'Help Center',
    notGarena:'This is not an official Garena application.', comingSoon:'Download the Android app (APK) and install it on your phone. Your phone may warn about an "unknown app" — allow it in Settings and tap Install.',
    install:'Download App (APK)', faq:'FAQ', rank:'Rank', winnings:'Verified Winnings', level:'Level' }
};
const t = k => (T[lang] && T[lang][k]) || T.en[k] || k;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.style.display = 'block'; setTimeout(() => el.style.display = 'none', 4500); }
async function api(path, opts = {}) {
  const r = await fetch(path, { method: opts.method || 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Error');
  return data;
}
function setLang(l) { lang = l; localStorage.setItem('lang', l); render(); }
$('#langBn').onclick = () => setLang('bn'); $('#langEn').onclick = () => setLang('en');

function navHtml() {
  const items = [['home', t('home')], ['tournaments', t('tournaments')], ['ranking', t('ranking')]];
  if (me) items.push(['wallet', t('wallet')], ['profile', t('profile')]);
  if (me && (me.user.role === 'admin' || me.user.role === 'owner')) items.push(['admin', t('admin')]);
  if (!me) items.push(['login', t('login')], ['register', t('register')]);
  return items.map(([p, label]) => `<button class="${page === p ? 'on' : ''}" onclick="showPage('${p}')">${label}</button>`).join('');
}
function showPage(p) { page = p; render(); window.scrollTo(0, 0); }

function tournamentCard(x) {
  const joined = me && me.myEntries.some(e => e.tournament_id === x.id);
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
    <h1>NE ESPORTS BD</h1>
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
  <h2>${t('modes')}</h2><p>${state.modes.map(m => `<span class="badge">${m}</span>`).join(' ')}</p>
  <h2>${t('featured')}</h2><div class="grid">${state.tournaments.slice(0, 6).map(tournamentCard).join('') || '<p class="muted">—</p>'}</div>
  <h2>${t('winners')}</h2><div class="card">${state.winners.length ? `<table>${state.winners.map(w => `<tr><td>${esc(w.username)}</td><td>${esc(w.tournament)}</td><td>#${w.position} · ${w.kills} kills</td></tr>`).join('')}</table>` : '<p class="muted">—</p>'}</div>
  <h2>${t('faq')}</h2>
  <details><summary>${lang === 'bn' ? 'টাকা কীভাবে যোগ করবো?' : 'How do I add money?'}</summary><p class="muted">${t('step3d')}</p></details>
  <details><summary>${lang === 'bn' ? 'রুম আইডি কোথায় পাবো?' : 'Where is the room ID?'}</summary><p class="muted">${lang === 'bn' ? 'জয়েন করা প্লেয়াররা প্রোফাইলে রুম আইডি ও পাসওয়ার্ড দেখতে পাবেন।' : 'Joined players see room ID & password in their profile.'}</p></details>
  <details><summary>${lang === 'bn' ? 'OTP কোড আসছে না কেন?' : 'OTP code not arriving?'}</summary><p class="muted">${t('codeHint')}</p></details>`;
}
function authPage(mode) {
  if (mode === 'register') return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('register')}</h2>
    <label>${t('name')}</label><input id="f_name">
    <label>${t('username')}</label><input id="f_username" autocomplete="username">
    <label>${t('gmail')}</label><input id="f_email" type="email" autocomplete="email">
    <label>${t('mobile')}</label><input id="f_phone" type="tel"><div class="hint">${t('mobileHint')}</div>
    <label>${t('password')}</label><input id="f_pass" type="password">
    <label>${t('confirm')}</label><input id="f_confirm" type="password">
    <button class="btn" style="width:100%" onclick="doRegister()">${t('register')}</button></div>`;
  return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('login')}</h2>
    <label>${t('userOrEmail')}</label><input id="f_id" autocomplete="username">
    <label>${t('password')}</label><input id="f_pass" type="password">
    <button class="btn" style="width:100%" onclick="doLogin()">${t('login')}</button>
    <p><a href="#" onclick="doForgot();return false">${t('forgot')}</a></p></div>`;
}
function otpPage() {
  return `<div class="card" style="max-width:520px;margin:auto"><h2>${t('code')}</h2><p class="muted">${t('codeHint')}</p>
    <input id="f_code" inputmode="numeric" maxlength="6" placeholder="123456">
    ${otpCtx.purpose === 'reset' ? `<label>${t('password')}</label><input id="f_newpass" type="password"><label>${t('confirm')}</label><input id="f_newconfirm" type="password">` : ''}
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
    token = r.token; localStorage.setItem('token', token); await load(); page = 'home'; render();
  } catch (e) { toast(e.message); }
}
async function doResend() {
  try { await api('/api/resend-otp', { method: 'POST', body: otpCtx }); toast('✅'); } catch (e) { toast(e.message); }
}
async function doLogout() { try { await api('/api/logout', { method: 'POST' }); } catch {} token = ''; localStorage.removeItem('token'); me = null; page = 'home'; render(); }

function walletPage() {
  const methods = state.paymentMethods;
  return `<h2>${t('wallet')}</h2><div class="card"><div class="big">৳${me.user.balance}</div>${t('balance')}</div>
  <div class="grid"><div class="card"><h3>${t('deposit')}</h3>
    ${methods.map(m => `<p><b>${esc(m.name)}:</b> ${esc(m.number)} <span class="muted">${esc(m.instructions)}</span></p>`).join('') || '<p class="muted">—</p>'}
    <label>${t('method')}</label><select id="d_method">${methods.map(m => `<option>${esc(m.name)}</option>`).join('')}</select>
    <label>${t('amount')}</label><input id="d_amount" type="number">
    <label>${t('sender')}</label><input id="d_sender">
    <label>${t('trxid')}</label><input id="d_trxid">
    <button class="btn" onclick="doDeposit()">${t('submit')}</button></div>
  <div class="card"><h3>${t('withdraw')}</h3>
    <label>${t('method')}</label><select id="w_method"><option>bKash</option><option>Nagad</option></select>
    <label>${t('amount')}</label><input id="w_amount" type="number">
    <label>${t('yourNumber')}</label><input id="w_number">
    <button class="btn" onclick="doWithdraw()">${t('submit')}</button></div></div>
  <div class="card"><h3>${t('history')}</h3><table>${me.transactions.map(x => `<tr><td>${esc(x.type)}</td><td>৳${x.amount}</td><td>${esc(x.status)}</td><td class="muted">${esc((x.created_at || '').slice(0, 10))}</td></tr>`).join('')}</table></div>`;
}
async function doDeposit() { try { await api('/api/deposit', { method: 'POST', body: { method: $('#d_method').value, amount: $('#d_amount').value, sender: $('#d_sender').value, trxid: $('#d_trxid').value } }); toast('✅'); await load(); } catch (e) { toast(e.message); } }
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
async function adminPage() {
  if (!adminState) { try { adminState = await api('/api/admin/state'); } catch (e) { return `<p>${esc(e.message)}</p>`; } }
  const a = adminState, isOwner = me.user.role === 'owner';
  return `<h2>${t('admin')}</h2>
  <div class="grid">
    <div class="card"><div class="big">${a.players.length}</div>Players</div>
    <div class="card"><div class="big">${a.deposits.filter(d => d.status === 'pending').length}</div>Pending Deposits</div>
    <div class="card"><div class="big">${a.withdrawals.filter(w => w.status === 'pending').length}</div>Pending Withdrawals</div>
    <div class="card"><div class="big">${a.tournaments.length}</div>Tournaments</div>
  </div>
  <div class="card"><h3>Create Tournament</h3>
    <input id="a_name" placeholder="Name"><select id="a_mode">${state.modes.map(m => `<option>${m}</option>`).join('')}</select>
    <div class="grid">
      <input id="a_entry" type="number" placeholder="Entry fee"><input id="a_slots" type="number" placeholder="Slots" value="48">
      <input id="a_p1" type="number" placeholder="1st prize"><input id="a_p2" type="number" placeholder="2nd prize">
      <input id="a_p3" type="number" placeholder="3rd prize"><input id="a_kill" type="number" placeholder="Per kill">
    </div>
    <input id="a_start" placeholder="Date & time (e.g. 2026-12-20 8:00 PM)">
    <textarea id="a_rules" placeholder="Rules" rows="2"></textarea>
    <button class="btn small" onclick="adminCreate()">Create</button></div>
  <div class="card"><h3>Tournaments / Room / Results</h3>
    ${a.tournaments.map(x => `<details><summary><b>${esc(x.name)}</b> · ${esc(x.mode)} · ${esc(x.status)} · ${x.entries.length}/${x.slots}</summary>
      <input id="room_${x.id}" placeholder="Room ID" value="${esc(x.room_id || '')}">
      <input id="rpass_${x.id}" placeholder="Room Password" value="${esc(x.room_pass || '')}">
      <select id="rstatus_${x.id}">${['open','closed','live','completed','cancelled'].map(s => `<option ${x.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <button class="btn small" onclick="adminUpdate(${x.id})">Save Room/Status</button>
      <table>${x.entries.map(e => `<tr><td>${esc(e.player_id)} @${esc(e.username)}</td>
        <td><input id="pos_${x.id}_${e.user_id}" type="number" placeholder="Pos" value="${e.position || ''}" style="width:70px"></td>
        <td><input id="kill_${x.id}_${e.user_id}" type="number" placeholder="Kills" value="${e.kills || 0}" style="width:70px"></td></tr>`).join('')}</table>
      <button class="btn small" onclick="adminResults(${x.id},[${x.entries.map(e => e.user_id).join(',')}])">Verify Results & Pay</button>
    </details>`).join('')}</div>
  <div class="card"><h3>Deposits</h3><table>${a.deposits.map(d => `<tr><td>${esc(d.player_id)} @${esc(d.username)}</td><td>${esc(d.method)} ৳${d.amount}</td><td>${esc(d.sender)} · ${esc(d.trxid)}</td><td>${esc(d.status)}</td>
    <td>${d.status === 'pending' ? `<button class="btn small" onclick="reviewDep(${d.id},'approve')">Approve</button><button class="btn small danger" onclick="reviewDep(${d.id},'reject')">Reject</button>` : ''}</td></tr>`).join('')}</table></div>
  <div class="card"><h3>Withdrawals</h3><table>${a.withdrawals.map(w => `<tr><td>${esc(w.player_id)} @${esc(w.username)}</td><td>${esc(w.method)} ৳${w.amount}</td><td>${esc(w.number)}</td><td>${esc(w.status)}</td>
    <td>${w.status === 'pending' ? `<button class="btn small" onclick="reviewWd(${w.id},'approve')">Paid</button><button class="btn small danger" onclick="reviewWd(${w.id},'reject')">Reject</button>` : ''}</td></tr>`).join('')}</table></div>
  ${isOwner ? `<div class="card"><h3>Admin Management (Owner only)</h3>
    <input id="role_pid" placeholder="Player ID (NE-100002) or username">
    <button class="btn small" onclick="setRole('promote')">Make Admin</button>
    <button class="btn small danger" onclick="setRole('remove')">Remove Admin</button>
    <h3>Payment Method (bKash/Nagad)</h3>
    <input id="pm_name" placeholder="bKash"><input id="pm_number" placeholder="Number"><input id="pm_inst" placeholder="Instructions (Send Money)">
    <button class="btn small" onclick="savePm()">Save</button>
    <p>${a.paymentMethods.map(m => `<span class="badge">${esc(m.name)}: ${esc(m.number)}</span>`).join(' ')}</p>
    <h3>Test Email</h3><button class="btn small" onclick="testEmail()">Send test email to me</button></div>` : ''}
  <div class="card"><h3>Announcement</h3><input id="ann_t" placeholder="Title"><textarea id="ann_b" rows="2"></textarea>
    <button class="btn small" onclick="postAnn()">Publish</button></div>
  <div class="card"><h3>Players</h3><table>${a.players.map(p => `<tr><td>${esc(p.player_id)}</td><td>@${esc(p.username)}</td><td><span class="badge ${p.role}">${p.role}</span></td><td>৳${p.balance}</td><td>${esc(p.status)}</td></tr>`).join('')}</table></div>
  <div class="card"><h3>Support Tickets</h3>${a.tickets.map(x => `<details><summary>@${esc(x.username)} · ${esc(x.kind)} · ${esc(x.status)}</summary>
    <p>${esc(x.message)}</p><p class="muted">${esc(x.reply || '')}</p>
    <input id="rep_${x.id}" placeholder="Reply"><button class="btn small" onclick="replyTicket(${x.id})">Reply</button></details>`).join('')}</div>
  ${isOwner ? `<div class="card"><h3>Audit Log</h3><table>${a.audit.slice(0, 30).map(x => `<tr><td>${esc(x.action)}</td><td>${esc(x.detail)}</td><td class="muted">${esc((x.created_at || '').slice(0, 16))}</td></tr>`).join('')}</table></div>` : ''}`;
}
async function refreshAdmin() { adminState = null; await load(false); render(); }
async function adminCreate() { try { await api('/api/admin/tournament', { method: 'POST', body: { name: $('#a_name').value, mode: $('#a_mode').value,
  entryFee: $('#a_entry').value, slots: $('#a_slots').value, prize1: $('#a_p1').value, prize2: $('#a_p2').value, prize3: $('#a_p3').value,
  perKill: $('#a_kill').value, startsAt: $('#a_start').value, rules: $('#a_rules').value } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function adminUpdate(id) { try { await api('/api/admin/tournament/update', { method: 'POST', body: { id, roomId: $('#room_' + id).value, roomPass: $('#rpass_' + id).value, status: $('#rstatus_' + id).value } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function adminResults(tid, userIds) { try { await api('/api/admin/results', { method: 'POST', body: { tournamentId: tid,
  results: userIds.map(uid => ({ userId: uid, position: $('#pos_' + tid + '_' + uid).value, kills: $('#kill_' + tid + '_' + uid).value })) } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function reviewDep(id, action) { try { await api('/api/admin/review-deposit', { method: 'POST', body: { id, action } }); refreshAdmin(); } catch (e) { toast(e.message); } }
async function reviewWd(id, action) { try { await api('/api/admin/review-withdraw', { method: 'POST', body: { id, action } }); refreshAdmin(); } catch (e) { toast(e.message); } }
async function setRole(action) { try { const r = await api('/api/admin/role', { method: 'POST', body: { playerId: $('#role_pid').value, action } }); toast(r.playerId + ' → ' + r.role); refreshAdmin(); } catch (e) { toast(e.message); } }
async function savePm() { try { await api('/api/admin/payment-method', { method: 'POST', body: { name: $('#pm_name').value, number: $('#pm_number').value, instructions: $('#pm_inst').value } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function testEmail() { try { await api('/api/admin/test-email', { method: 'POST', body: {} }); toast('✅'); } catch (e) { toast(e.message); } }
async function postAnn() { try { await api('/api/admin/announcement', { method: 'POST', body: { title: $('#ann_t').value, body: $('#ann_b').value } }); toast('✅'); refreshAdmin(); } catch (e) { toast(e.message); } }
async function replyTicket(id) { try { await api('/api/admin/reply-ticket', { method: 'POST', body: { id, reply: $('#rep_' + id).value } }); refreshAdmin(); } catch (e) { toast(e.message); } }

function staticPage(p) {
  const bn = lang === 'bn';
  const bodies = {
    rules: bn ? 'প্রতিটি টুর্নামেন্টের নিয়ম ম্যাচ কার্ডে দেওয়া থাকবে। হ্যাক/চিট ব্যবহার করলে অ্যাকাউন্ট ব্যান হবে। রুম আইডি শুধু জয়েন করা প্লেয়ারদের জন্য।' : 'Each tournament rules are on its card. Hacking/cheating = ban. Room ID is only for joined players.',
    privacy: bn ? 'আপনার ইমেইল, নম্বর ও ওয়ালেটের তথ্য শুধু আপনার অ্যাকাউন্টের জন্য ব্যবহার হয়, অন্য প্লেয়াররা দেখতে পায় না।' : 'Your email, phone and wallet data are private to your account.',
    terms: bn ? 'টুর্নামেন্টে অংশ নিলে এই নিয়ম মেনে চলতে হবে। ভুল TrxID দিলে ডিপোজিট যোগ হবে না।' : 'By joining tournaments you accept these terms. Wrong TrxID deposits will not be credited.',
    help: bn ? 'সমস্যা হলে প্রোফাইল থেকে সাপোর্ট টিকিট খুলুন।' : 'Open a support ticket from your profile for help.'
  };
  return `<div class="card"><h2>${p}</h2><p>${bodies[p] || ''}</p></div>`;
}
async function load(rerender = true) {
  state = await api('/api/state');
  if (token) { try { me = await api('/api/me'); } catch { me = null; token = ''; localStorage.removeItem('token'); } }
  if (rerender) render();
}
async function render() {
  document.documentElement.lang = lang;
  $('#langBn').className = lang === 'bn' ? 'on' : ''; $('#langEn').className = lang === 'en' ? 'on' : '';
  document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
  $('#mainNav').innerHTML = navHtml(); $('#bottomNav').innerHTML = navHtml();
  $('#userChip').textContent = me ? `${me.user.playerId} · ৳${me.user.balance}` : '';
  if (!state) { $('#app').innerHTML = '<p>Loading…</p>'; return; }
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
load().catch(e => { $('#app').innerHTML = '<p>' + esc(e.message) + '</p>'; });
