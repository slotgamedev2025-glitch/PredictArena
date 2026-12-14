const firebaseConfig = {
  apiKey: "AIzaSyBpRZ9I3AkyXGfKZTmQwKkOcn4J4mzfY4s",
  authDomain: "predictarena-45c9b.firebaseapp.com",
  projectId: "predictarena-45c9b",
  storageBucket: "predictarena-45c9b.firebasestorage.app",
  messagingSenderId: "386154788577",
  appId: "1:386154788577:web:575fe76355f8752142a9a0",
  measurementId: "G-R128VQB2VW"
};
if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

const ADMIN_EMAIL = "mrrobetz1717@gmail.com";
const API_URL = 'https://sportscore.com/api/widget/matches/?sport=football&limit=10';
const MOCK_ODDS = { home: 1.85, draw: 3.20, away: 2.40 };
const MIN_BET = 100;

let state = {
  uid: null, email: null, points: 1000,
  predictions: [], gameHistory: [], liveMatches: [], view: 'home',
  activeBet: null,
  isSpinning: false, isFreeSpin: false, freeSpinsLeft: 0, currentBet: 100,
  spinStartTime: 0
};

// ============ AUTH ============
window.switchAuthTab = function(type){
  document.getElementById('auth-error').style.display='none';
  if(type==='login'){
    document.getElementById('tab-login').classList.add('active');
    document.getElementById('tab-register').classList.remove('active');
    document.getElementById('form-login').style.display='block';
    document.getElementById('form-register').style.display='none';
  } else {
    document.getElementById('tab-register').classList.add('active');
    document.getElementById('tab-login').classList.remove('active');
    document.getElementById('form-register').style.display='block';
    document.getElementById('form-login').style.display='none';
  }
};
window.togglePassword = function(id){
  const i = document.getElementById(id);
  if (i) i.type = i.type === 'password' ? 'text' : 'password';
};
function showAuthError(m){
  const e = document.getElementById('auth-error');
  if (e) { e.textContent = m; e.style.display = 'block'; }
}

document.getElementById('btn-login').addEventListener('click', ()=>{
  const email = document.getElementById('login-email').value;
  const pass = document.getElementById('login-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  auth.signInWithEmailAndPassword(email, pass)
    .catch(err => showAuthError("Gagal masuk: " + err.message));
});

document.getElementById('btn-register').addEventListener('click', async ()=>{
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const pass = document.getElementById('reg-password').value;
  const confirm = document.getElementById('reg-confirm').value;
  const terms = document.getElementById('reg-terms').checked;
  if (!name||!email||!phone||!pass||!confirm) return showAuthError('Semua kolom wajib diisi!');
  if (pass !== confirm) return showAuthError('Konfirmasi password tidak cocok!');
  if (pass.length < 6) return showAuthError('Password minimal 6 karakter!');
  if (!terms) return showAuthError('Setujui Syarat & Ketentuan!');
  try {
    const u = await auth.createUserWithEmailAndPassword(email, pass);
    await db.collection('users').doc(u.user.uid).set({
      email, fullName: name, phone, points: 1000,
      predictions: [], gameHistory: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch(e){ showAuthError("Gagal daftar: " + e.message); }
});

document.getElementById('btn-logout').addEventListener('click', ()=>{
  if (confirm('Keluar?')) auth.signOut();
});

auth.onAuthStateChanged(user=>{
  if (user) {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';
    document.getElementById('profile-email').textContent = user.email;
    loadUserData(user.uid, user.email);
    fetchLiveMatches();
    document.getElementById('nav-admin').style.display = (user.email === ADMIN_EMAIL) ? 'flex' : 'none';
  } else {
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
  }
});

// ============ DATA ============
function saveStateToCloud(){
  if (!state.uid) return Promise.resolve();
  return db.collection('users').doc(state.uid).set({
    email: state.email, points: state.points,
    predictions: state.predictions, gameHistory: state.gameHistory,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  }, {merge:true}).catch(e => console.error('save:', e));
}

async function loadUserData(uid, email){
  state.uid = uid; state.email = email;
  try {
    const doc = await db.collection('users').doc(uid).get();
    if (doc.exists) {
      const d = doc.data();
      state.points = typeof d.points === 'number' ? d.points : 1000;
      state.predictions = d.predictions || [];
      state.gameHistory = d.gameHistory || [];
    } else {
      state.points = 1000;
      state.predictions = [];
      state.gameHistory = [];
    }
  } catch(e){ console.error(e); }
  state.isSpinning = false;
  state.isFreeSpin = false;
  state.freeSpinsLeft = 0;
  renderStats(); renderMatches(); renderHistory(); ensureBet();
  if (typeof renderBoard === 'function' && typeof createBoard === 'function') {
    renderBoard(createBoard());
  }
}

function ensureBet(){
  const inp = document.getElementById('slot-stake');
  if (!inp) return;
  const pts = state.points || 0;
  let v = parseInt(inp.value) || 0;
  if (pts < MIN_BET) { inp.value = pts; return; }
  if (v < MIN_BET) v = MIN_BET;
  if (v > pts) v = pts;
  inp.value = v;
}

window.adjustBet = function(type, amount){
  if (state.isSpinning || state.isFreeSpin) return;
  const inp = document.getElementById('slot-stake');
  if (!inp) return;
  const pts = state.points || 0;
  if (pts < MIN_BET) return showToast('Poin tidak cukup!');
  let cur = parseInt(inp.value) || MIN_BET;
  if (amount === 'max') { inp.value = pts; return; }
  let nv = cur + amount;
  if (nv < MIN_BET) nv = MIN_BET;
  if (nv > pts) nv = pts;
  inp.value = nv;
};

document.getElementById('btn-add-balance').addEventListener('click', async ()=>{
  const target = document.getElementById('admin-email').value.trim();
  const amt = parseInt(document.getElementById('admin-amount').value);
  if (!target || !amt || amt <= 0) return showToast('Data tidak valid!');
  try {
    const snap = await db.collection('users').where('email','==',target).get();
    if (snap.empty) return showToast('Pemain tidak ditemukan!');
    for (const d of snap.docs) {
      const cur = d.data().points || 0;
      await db.collection('users').doc(d.id).update({ points: cur + amt });
    }
    showToast(`+${amt} Poin ke ${target}`);
    document.getElementById('admin-email').value = '';
    document.getElementById('admin-amount').value = '';
    if (target === state.email) loadUserData(state.uid, state.email);
  } catch(e){ showToast('Gagal: ' + e.message); }
});

// ============ SLOT ============
const IMAGES = {
  SCATTER:'assets/scatter.png', WILD:'assets/wild.png', SKULL:'assets/skull.png',
  GUITAR:'assets/guitar.png', DRINK:'assets/drink.png', MARACAS:'assets/maracas.png',
  A:'assets/letter_a.png', K:'assets/letter_k.png', Q:'assets/letter_q.png',
  J:'assets/letter_j.png', '10':'assets/number_10.png'
};
const PAYOUTS = {
  SKULL:[10,25,50], GUITAR:[8,20,40], DRINK:[6,15,30], MARACAS:[5,10,15],
  A:[3,5,12], K:[3,5,12], Q:[2,4,10], J:[1,3,6], '10':[1,3,6], WILD:[0,0,0]
};

function randSym(){
  const r = Math.random();
  if (r < 0.03) return 'SCATTER';
  if (r < 0.08) return 'WILD';
  const arr = ['SKULL','GUITAR','DRINK','MARACAS','A','K','Q','J','10'];
  return arr[Math.floor(Math.random()*arr.length)];
}
function createBoard(){
  const b = [];
  for (let i=0; i<20; i++){
    const s = randSym();
    b.push({ symbol:s, isGolden: (s!=='WILD' && s!=='SCATTER') && Math.random()<0.2 });
  }
  return b;
}
function renderBoard(b){
  const g = document.getElementById('slot-grid');
  if (!g) return;
  g.innerHTML = '';
  b.forEach(c => {
    const d = document.createElement('div');
    d.className = 'slot-cell' + (c.isGolden ? ' golden' : '');
    d.innerHTML = `<div class="slot-symbol"><img src="${IMAGES[c.symbol]}"></div>`;
    g.appendChild(d);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function checkWins(b){
  const winSet = new Set();
  let baseTotal = 0;
  for (let row=0; row<4; row++){
    let first = b[row*5].symbol;
    let count = 1;
    let idxs = [row*5];
    for (let col=1; col<5; col++){
      const idx = row*5+col;
      const s = b[idx].symbol;
      if (s===first || s==='WILD' || first==='WILD'){
        count++; idxs.push(idx);
        if (first==='WILD' && s!=='WILD') first = s;
      } else break;
    }
    if (count>=3 && first!=='SCATTER' && first!=='WILD'){
      const p = PAYOUTS[first];
      if (p){
        const val = count===3 ? p[0] : count===4 ? p[1] : p[2];
        baseTotal += val;
        idxs.slice(0,count).forEach(i => winSet.add(i));
      }
    }
  }
  return { winSet, baseTotal };
}

function setSpinVisual(busy){
  const btn = document.getElementById('btn-spin');
  if (btn) btn.classList.toggle('busy', !!busy);
  ['btn-bet-minus','btn-bet-plus','btn-max-bet'].forEach(id=>{
    const el = document.getElementById(id);
    if (el) el.classList.toggle('disabled', !!busy || state.isFreeSpin);
  });
}

window.playRound = async function(){
  try {
    if (state.isSpinning) { showToast('Sedang berputar...'); return; }
    if (state.isFreeSpin) { showToast('Free Spins otomatis berjalan'); return; }

    ensureBet();
    const inp = document.getElementById('slot-stake');
    if (!inp) { showToast('Slot belum siap'); return; }

    let bet = parseInt(inp.value) || 0;
    if (bet < MIN_BET) {
      bet = MIN_BET;
      inp.value = bet;
    }
    if (state.points < bet) {
      showToast('Poin tidak cukup! Isi saldo di Admin.');
      return;
    }

    state.isSpinning = true;
    state.spinStartTime = Date.now();
    state.currentBet = bet;
    state.points -= bet;
    setSpinVisual(true);
    renderStats();
    saveStateToCloud(); // fire and forget

    const res = document.getElementById('slot-result');
    if (res) res.innerHTML = 'Memutar...';

    let board = createBoard();
    let mult = 1, totalWin = 0, scatters = 0, firstDrop = true;

    while (true) {
      renderBoard(board);
      await sleep(500);

      if (firstDrop) {
        scatters = board.filter(c => c.symbol === 'SCATTER').length;
        firstDrop = false;
      }

      const { winSet, baseTotal } = checkWins(board);
      if (winSet.size === 0) break;

      const winAmt = Math.floor((state.currentBet * (baseTotal / 20)) * mult);
      totalWin += winAmt;

      if (res) res.innerHTML = `MENANG x${mult}<br>+${winAmt} Poin`;
      winSet.forEach(i=>{
        const el = document.getElementById('slot-grid').children[i];
        if (el) el.classList.add('win-glow');
      });
      await sleep(700);

      winSet.forEach(i=>{
        if (board[i].isGolden) board[i] = { symbol:'WILD', isGolden:false };
      });
      winSet.forEach(i=>{
        if (board[i].symbol !== 'WILD') {
          const el = document.getElementById('slot-grid').children[i];
          if (el) el.classList.add('explode-anim');
        }
      });
      await sleep(250);
      winSet.forEach(i=>{ if (board[i].symbol !== 'WILD') board[i] = null; });

      for (let col=0; col<5; col++){
        let colSyms = [];
        for (let row=0; row<4; row++){
          const c = board[row*5+col];
          if (c) colSyms.push(c);
        }
        while (colSyms.length < 4) {
          const s = randSym();
          colSyms.unshift({ symbol:s, isGolden:(s!=='WILD'&&s!=='SCATTER')&&Math.random()<0.2 });
        }
        for (let row=0; row<4; row++) board[row*5+col] = colSyms[row];
      }
      mult++;
      if (res) res.innerHTML = `Tumble! Multiplier x${mult}`;
    }

    // Free Spins trigger
    if (scatters >= 3 && !state.isFreeSpin) {
      state.freeSpinsLeft = 12 + (scatters - 3) * 2;
      state.isFreeSpin = true;
      showToast(`FREE SPINS: ${state.freeSpinsLeft}!`);
      const badge = document.getElementById('freespin-badge');
      if (badge) badge.style.display = 'block';
      await sleep(1500);
      if (badge) badge.style.display = 'none';
    }

    if (totalWin > 0) {
      state.points += totalWin;
      saveStateToCloud();
      renderStats();
      if (res) res.innerHTML = `TOTAL MENANG: +${totalWin} Poin`;
    } else {
      if (res) res.innerHTML = '<span style="color:#f87171;">Belum hoki. Coba lagi!</span>';
    }

    state.isSpinning = false;
    setSpinVisual(false);

    // Auto lanjut Free Spins
    if (state.isFreeSpin && state.freeSpinsLeft > 0) {
      state.freeSpinsLeft--;
      const badge = document.getElementById('freespin-badge');
      if (badge) badge.style.display = 'block';
      const ft = document.getElementById('freespin-text');
      if (ft) ft.innerText = `Sisa: ${state.freeSpinsLeft}`;
      await sleep(1200);
      if (badge) badge.style.display = 'none';
      if (state.freeSpinsLeft > 0) {
        // Panggil spin berikutnya tanpa potong saldo (free)
        state.isSpinning = false;
        freeSpinRound();
      } else {
        state.isFreeSpin = false;
        setSpinVisual(false);
        showToast('Free Spins selesai!');
      }
    }
  } catch(err) {
    console.error('playRound error:', err);
    state.isSpinning = false;
    setSpinVisual(false);
    const res = document.getElementById('slot-result');
    if (res) res.innerHTML = '<span style="color:#f87171;">Error: ' + (err.message || err) + '</span>';
  }
};

// Versi ringan untuk Free Spin (tanpa potong saldo)
async function freeSpinRound(){
  try {
    state.isSpinning = true;
    setSpinVisual(true);
    const res = document.getElementById('slot-result');
    if (res) res.innerHTML = 'FREE SPIN...';

    let board = createBoard();
    let mult = 1, totalWin = 0, scatters = 0, firstDrop = true;

    while (true) {
      renderBoard(board);
      await sleep(500);
      if (firstDrop) {
        scatters = board.filter(c => c.symbol === 'SCATTER').length;
        firstDrop = false;
      }
      const { winSet, baseTotal } = checkWins(board);
      if (winSet.size === 0) break;

      const winAmt = Math.floor((state.currentBet * (baseTotal / 20)) * mult);
      totalWin += winAmt;
      if (res) res.innerHTML = `MENANG x${mult}<br>+${winAmt} Poin`;
      winSet.forEach(i=>{
        const el = document.getElementById('slot-grid').children[i];
        if (el) el.classList.add('win-glow');
      });
      await sleep(700);
      winSet.forEach(i=>{ if (board[i].isGolden) board[i] = { symbol:'WILD', isGolden:false }; });
      winSet.forEach(i=>{
        if (board[i].symbol !== 'WILD') {
          const el = document.getElementById('slot-grid').children[i];
          if (el) el.classList.add('explode-anim');
        }
      });
      await sleep(250);
      winSet.forEach(i=>{ if (board[i].symbol !== 'WILD') board[i] = null; });
      for (let col=0; col<5; col++){
        let colSyms = [];
        for (let row=0; row<4; row++){ const c = board[row*5+col]; if (c) colSyms.push(c); }
        while (colSyms.length < 4) {
          const s = randSym();
          colSyms.unshift({ symbol:s, isGolden:(s!=='WILD'&&s!=='SCATTER')&&Math.random()<0.2 });
        }
        for (let row=0; row<4; row++) board[row*5+col] = colSyms[row];
      }
      mult++;
    }

    // Retrigger
    if (scatters >= 3) {
      state.freeSpinsLeft += 12 + (scatters - 3) * 2;
      showToast(`+${12 + (scatters-3)*2} Free Spins!`);
    }

    if (totalWin > 0) {
      state.points += totalWin;
      saveStateToCloud();
      renderStats();
      if (res) res.innerHTML = `FREE WIN: +${totalWin} Poin`;
    } else {
      if (res) res.innerHTML = '<span style="color:#f87171;">Free Spin: belum hoki</span>';
    }

    state.isSpinning = false;
    setSpinVisual(false);

    if (state.freeSpinsLeft > 0) {
      state.freeSpinsLeft--;
      const badge = document.getElementById('freespin-badge');
      if (badge) badge.style.display = 'block';
      const ft = document.getElementById('freespin-text');
      if (ft) ft.innerText = `Sisa: ${state.freeSpinsLeft}`;
      await sleep(1200);
      if (badge) badge.style.display = 'none';
      if (state.freeSpinsLeft > 0) freeSpinRound();
      else {
        state.isFreeSpin = false;
        setSpinVisual(false);
        showToast('Free Spins selesai!');
      }
    }
  } catch(err) {
    console.error('freeSpinRound error:', err);
    state.isSpinning = false;
    state.isFreeSpin = false;
    setSpinVisual(false);
    const res = document.getElementById('slot-result');
    if (res) res.innerHTML = '<span style="color:#f87171;">Error: ' + (err.message || err) + '</span>';
  }
}

// ============ FOOTBALL BETTING ============
function formatTime(iso){
  try { return new Date(iso).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})+' WIB'; }
  catch(e){ return ''; }
}
function renderMatches(){
  const l = document.getElementById('match-list');
  if (!l) return;
  if (!state.liveMatches || !state.liveMatches.length) {
    l.innerHTML = '<div class="empty-state"><p>Tidak ada jadwal.</p></div>'; return;
  }
  l.innerHTML = state.liveMatches.map((m,i)=>{
    const id = `api_${i}`;
    const done = state.predictions.some(p => p.matchId === id);
    return `<div class="match-card">
      <div class="match-meta"><span class="match-league">${m.competition||'Football'}</span><span style="color:var(--blue-soft)">${formatTime(m.time)||'UPCOMING'}</span></div>
      <div class="match-teams">
        <div class="team"><div class="team-badge">${m.home.substring(0,3).toUpperCase()}</div><div class="team-name">${m.home}</div></div>
        <div class="vs">VS</div>
        <div class="team"><div class="team-badge">${m.away.substring(0,3).toUpperCase()}</div><div class="team-name">${m.away}</div></div>
      </div>
      <div class="match-actions">
        ${done ? '<button class="btn-predict" style="grid-column:span 3" disabled>✓ SUDAH DIPASANG</button>' : `
        <button class="btn-predict home" data-action="predict" data-id="${id}" data-pick="home" data-index="${i}">HOME ${MOCK_ODDS.home}</button>
        <button class="btn-predict draw" data-action="predict" data-id="${id}" data-pick="draw" data-index="${i}">DRAW ${MOCK_ODDS.draw}</button>
        <button class="btn-predict away" data-action="predict" data-id="${id}" data-pick="away" data-index="${i}">AWAY ${MOCK_ODDS.away}</button>`}
      </div>
    </div>`;
  }).join('');
}
async function fetchLiveMatches(){
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    if (data && data.matches) {
      state.liveMatches = data.matches.map(m=>({...m, status:'notstarted'}));
      renderMatches();
    }
  } catch(e){ console.error(e); }
}
function renderStats(){
  const f = state.points.toLocaleString('id-ID');
  ['stat-points','header-points','profile-points'].forEach(id=>{
    const e = document.getElementById(id); if (e) e.textContent = f;
  });
  const sp = document.getElementById('stat-predictions');
  if (sp) sp.textContent = state.predictions.length;
  const pp = document.getElementById('profile-preds');
  if (pp) pp.textContent = state.predictions.length + state.gameHistory.length;
  ensureBet();
}
function renderHistory(){
  const l = document.getElementById('history-list');
  const es = document.getElementById('history-empty');
  if (!l || !es) return;
  if (!state.predictions.length) { l.innerHTML = ''; es.style.display = 'block'; return; }
  es.style.display = 'none';
  l.innerHTML = state.predictions.slice().reverse().map(p=>`
    <div class="match-card" style="padding:16px">
      <div class="match-meta"><span class="match-league">${p.competition||'Football'}</span><span>${p.status.toUpperCase()}</span></div>
      <div style="display:flex;justify-content:space-between;margin-top:8px"><strong>${p.home} vs ${p.away}</strong><span>${p.pick.toUpperCase()} @ ${p.odds}</span></div>
    </div>`).join('');
}
function switchView(t){
  state.view = t;
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  const tv = document.getElementById('view-'+t); if (tv) tv.classList.add('active');
  const nb = document.querySelector(`.nav-item[data-target="${t}"]`); if (nb) nb.classList.add('active');
  if (t === 'predictions') renderHistory();
  if (t === 'leaderboard') loadLeaderboard();
  if (t === 'admin') loadAdminBets();
  if (t === 'games') ensureBet();
  window.scrollTo({top:0, behavior:'smooth'});
}
let toastTimer = null;
function showToast(msg){
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className='toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>t.classList.remove('show'), 2200);
}
async function loadLeaderboard(){
  const l = document.getElementById('leaderboard-list'); if (!l) return;
  l.innerHTML = '<div class="empty-state"><p>Memuat...</p></div>';
  const snap = await db.collection('users').orderBy('points','desc').limit(10).get();
  if (snap.empty) { l.innerHTML = '<div class="empty-state"><p>Belum ada pemain.</p></div>'; return; }
  let html = '', rank = 1;
  snap.forEach(d=>{
    const u = d.data();
    html += `<div class="match-card" style="display:flex;justify-content:space-between;padding:14px"><div>#${rank} ${u.email.split('@')[0]}</div><strong>${(u.points||0).toLocaleString('id-ID')}</strong></div>`;
    rank++;
  });
  l.innerHTML = html;
}
async function loadAdminBets(){
  const l = document.getElementById('admin-bets-list'); if (!l) return;
  l.innerHTML = '<div class="empty-state"><p>Memuat...</p></div>';
  const snap = await db.collection('users').get();
  let html = '';
  snap.forEach(d=>{
    const u = d.data();
    (u.predictions||[]).forEach((p,i)=>{
      if (p.status === 'pending') {
        html += `<div class="match-card" style="padding:12px;margin-bottom:10px">
          <div>${u.email}</div><div>${p.home} vs ${p.away}</div>
          <div style="display:flex;gap:10px;margin-top:8px">
            <button onclick="settleBet('${d.id}',${i},'won')">MENANG</button>
            <button onclick="settleBet('${d.id}',${i},'lost')">KALAH</button>
          </div>
        </div>`;
      }
    });
  });
  l.innerHTML = html || '<div class="empty-state"><p>Tidak ada taruhan.</p></div>';
}
window.settleBet = async function(uid, idx, outcome){
  const ref = db.collection('users').doc(uid);
  const doc = await ref.get();
  if (!doc.exists) return;
  const data = doc.data();
  const bet = data.predictions[idx];
  if (!bet || bet.status !== 'pending') return;
  let pts = data.points || 1000;
  if (outcome === 'won') pts += Math.floor(bet.stake * bet.odds);
  data.predictions[idx].status = outcome;
  await ref.update({ points: pts, predictions: data.predictions });
  showToast('Taruhan diselesaikan');
  loadAdminBets();
  if (uid === state.uid) loadUserData(state.uid, state.email);
};

// ============ BET SLIP FOOTBALL ============
function openBetSlip(id, pick, idx){
  const m = state.liveMatches[idx];
  if (!m) return;
  if (state.predictions.some(p=>p.matchId===id)) return showToast('Sudah bertaruh.');
  state.activeBet = { matchId:id, match:m, pick, odds:MOCK_ODDS[pick] };
  document.getElementById('slip-match-name').textContent = `${m.home} vs ${m.away}`;
  document.getElementById('slip-pick-name').textContent = pick.toUpperCase();
  document.getElementById('slip-odds').textContent = MOCK_ODDS[pick].toFixed(2);
  document.getElementById('slip-stake').value = '';
  document.getElementById('slip-payout').textContent = '0 Poin';
  document.getElementById('bet-slip-overlay').style.display = 'block';
  const s = document.getElementById('bet-slip'); s.style.display = 'block';
  setTimeout(()=>s.style.transform='translateY(0)',10);
}
function closeBetSlip(){
  const s = document.getElementById('bet-slip'); if (!s) return;
  s.style.transform = 'translateY(100%)';
  setTimeout(()=>{
    s.style.display = 'none';
    document.getElementById('bet-slip-overlay').style.display = 'none';
    state.activeBet = null;
  }, 300);
}

// ============ BIND ============
function bindEvents(){
  document.querySelectorAll('.nav-item').forEach(b=>{
    b.addEventListener('click', ()=>switchView(b.dataset.target));
  });
  const bc = document.getElementById('btn-close-slip'); if (bc) bc.addEventListener('click', closeBetSlip);
  const bo = document.getElementById('bet-slip-overlay'); if (bo) bo.addEventListener('click', closeBetSlip);
  const ss = document.getElementById('slip-stake');
  if (ss) ss.addEventListener('input', e=>{
    const v = parseInt(e.target.value) || 0;
    document.getElementById('slip-payout').textContent = (state.activeBet && v>0)
      ? `+${Math.floor(v * state.activeBet.odds).toLocaleString('id-ID')} Poin` : '0 Poin';
  });
  const bpb = document.getElementById('btn-place-bet');
  if (bpb) bpb.addEventListener('click', async ()=>{
    if (!state.activeBet) return;
    const v = parseInt(document.getElementById('slip-stake').value) || 0;
    if (v < MIN_BET) return showToast('Minimal 100 Poin!');
    if (v > state.points) return showToast('Poin tidak cukup!');
    state.points -= v;
    state.predictions.push({...state.activeBet, stake:v, status:'pending', createdAt:Date.now()});
    saveStateToCloud();
    renderStats(); renderMatches(); closeBetSlip();
    showToast('Taruhan berhasil!');
  });
  // SPIN BUTTON (dipasang di sini, bukan onclick, agar tidak bergantung inline attribute)
  const btnSpin = document.getElementById('btn-spin');
  if (btnSpin) {
    btnSpin.addEventListener('click', ()=>{
      try {
        if (typeof window.playRound === 'function') {
          window.playRound();
        } else {
          showToast('Game belum siap, coba lagi');
        }
      } catch(e) {
        console.error('spin click:', e);
        showToast('Error: ' + (e.message||e));
      }
    });
  }
  document.body.addEventListener('click', e=>{
    const b = e.target.closest('[data-action="predict"]');
    if (b && !b.disabled) openBetSlip(b.dataset.id, b.dataset.pick, parseInt(b.dataset.index));
  });
}

// ============ WATCHDOG ============
setInterval(()=>{
  if (state.isSpinning && state.spinStartTime && (Date.now()-state.spinStartTime) > 30000) {
    console.log('Watchdog reset');
    state.isSpinning = false;
    state.isFreeSpin = false;
    state.freeSpinsLeft = 0;
    setSpinVisual(false);
    const r = document.getElementById('slot-result');
    if (r) r.innerHTML = '<span style="color:#f87171;">Spin di-reset (timeout). Coba lagi.</span>';
  }
}, 5000);

// ============ INIT ============
document.addEventListener('DOMContentLoaded', ()=>{
  state.isSpinning = false;
  state.isFreeSpin = false;
  bindEvents();
  ensureBet();
  renderBoard(createBoard());
  setInterval(fetchLiveMatches, 30000);
});

// Global error handler
window.addEventListener('error', e=>{
  console.error('Global:', e.error);
});
