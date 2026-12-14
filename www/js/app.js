// ==========================================================
// PREDICT ARENA — Tahap 22C (Fix Total Bet & Spin)
// ==========================================================

const firebaseConfig = {
  apiKey: "AIzaSyBpRZ9I3AkyXGfKZTmQwKkOcn4J4mzfY4s",
  authDomain: "predictarena-45c9b.firebaseapp.com",
  projectId: "predictarena-45c9b",
  storageBucket: "predictarena-45c9b.firebasestorage.app",
  messagingSenderId: "386154788577",
  appId: "1:386154788577:web:575fe76355f8752142a9a0",
  measurementId: "G-R128VQB2VW"
};

if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
const auth = firebase.auth();
const db = firebase.firestore();

const ADMIN_EMAIL = "mrrobetz1717@gmail.com"; 
const API_URL = 'https://sportscore.com/api/widget/matches/?sport=football&limit=10';
const MOCK_ODDS = { home: 1.85, draw: 3.20, away: 2.40 };
const MIN_BET = 100;

let state = {
  uid: null, email: null, points: 1000, predictions: [], gameHistory: [], liveMatches: [], view: 'home',
  activeBet: null, 
  isSpinning: false,
  isFreeSpin: false,
  freeSpinsLeft: 0,
  currentBet: 100
};

// Audio Engine
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator(); const gainNode = audioCtx.createGain();
  osc.connect(gainNode); gainNode.connect(audioCtx.destination);
  if (type === 'spin') {
    osc.type = 'square'; osc.frequency.setValueAtTime(150, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime); gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
    osc.start(); osc.stop(audioCtx.currentTime + 0.1);
  } else if (type === 'stop') {
    osc.type = 'triangle'; osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime); gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
    osc.start(); osc.stop(audioCtx.currentTime + 0.2);
  } else if (type === 'win') {
    osc.type = 'sine'; osc.frequency.setValueAtTime(523.25, audioCtx.currentTime);
    osc.frequency.setValueAtTime(659.25, audioCtx.currentTime + 0.1);
    osc.frequency.setValueAtTime(783.99, audioCtx.currentTime + 0.2);
    osc.frequency.setValueAtTime(1046.50, audioCtx.currentTime + 0.3);
    gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime); gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.6);
    osc.start(); osc.stop(audioCtx.currentTime + 0.6);
  }
}

// UI Auth
window.switchAuthTab = function(type) {
  document.getElementById('auth-error').style.display = 'none';
  if (type === 'login') {
    document.getElementById('tab-login').classList.add('active'); document.getElementById('tab-register').classList.remove('active');
    document.getElementById('form-login').style.display = 'block'; document.getElementById('form-register').style.display = 'none';
  } else {
    document.getElementById('tab-register').classList.add('active'); document.getElementById('tab-login').classList.remove('active');
    document.getElementById('form-register').style.display = 'block'; document.getElementById('form-login').style.display = 'none';
  }
}
window.togglePassword = function(inputId) {
  const input = document.getElementById(inputId);
  input.type = (input.type === "password") ? "text" : "password";
}
function showAuthError(msg) { const el = document.getElementById('auth-error'); el.textContent = msg; el.style.display = 'block'; }

document.getElementById('btn-login').addEventListener('click', () => {
  const email = document.getElementById('login-email').value; const pass = document.getElementById('login-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  auth.signInWithEmailAndPassword(email, pass).catch(err => showAuthError("Gagal masuk: " + err.message));
});

document.getElementById('btn-register').addEventListener('click', async () => {
  const name = document.getElementById('reg-name').value.trim(); const email = document.getElementById('reg-email').value.trim();
  const phone = document.getElementById('reg-phone').value.trim(); const pass = document.getElementById('reg-password').value;
  const confirm = document.getElementById('reg-confirm').value; const terms = document.getElementById('reg-terms').checked;
  if (!name || !email || !phone || !pass || !confirm) return showAuthError('Semua kolom wajib diisi!');
  if (pass !== confirm) return showAuthError('Konfirmasi password tidak cocok!');
  if (pass.length < 6) return showAuthError('Password minimal 6 karakter!');
  if (!terms) return showAuthError('Kamu harus menyetujui Syarat & Ketentuan!');
  try {
    const userCredential = await auth.createUserWithEmailAndPassword(email, pass);
    await db.collection('users').doc(userCredential.user.uid).set({
      email: email, fullName: name, phone: phone, points: 1000, predictions: [], gameHistory: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) { showAuthError("Gagal daftar: " + error.message); }
});

document.getElementById('btn-logout').addEventListener('click', () => { if(confirm('Keluar?')) auth.signOut(); });

auth.onAuthStateChanged(user => {
  if (user) {
    document.getElementById('auth-screen').style.display = 'none'; document.getElementById('main-app').style.display = 'block';
    document.getElementById('profile-email').textContent = user.email; 
    loadUserData(user.uid, user.email); fetchLiveMatches();
    document.getElementById('nav-admin').style.display = (user.email === ADMIN_EMAIL) ? 'flex' : 'none';
  } else {
    document.getElementById('auth-screen').style.display = 'flex'; document.getElementById('main-app').style.display = 'none';
    document.getElementById('login-password').value = ''; document.getElementById('reg-password').value = '';
    document.getElementById('reg-confirm').value = ''; document.getElementById('auth-error').style.display = 'none';
  }
});

async function saveStateToCloud() {
  if (!state.uid) return;
  try {
    await db.collection('users').doc(state.uid).set({
      email: state.email, points: state.points, predictions: state.predictions, gameHistory: state.gameHistory,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (error) { console.error(error); }
}

async function loadUserData(uid, email) {
  state.uid = uid; state.email = email;
  try {
    const doc = await db.collection('users').doc(uid).get();
    if (doc.exists) {
      const data = doc.data();
      state.points = data.points || 1000;
      state.predictions = data.predictions || [];
      state.gameHistory = data.gameHistory || [];
    } else {
      state.points = 1000; state.predictions = []; state.gameHistory = [];
      await saveStateToCloud();
    }
    renderStats(); renderMatches(); renderHistory();
    ensureValidSlotBet();
  } catch (error) { console.error(error); }
}

function ensureValidSlotBet() {
  const input = document.getElementById('slot-stake');
  if (!input) return;
  let val = parseInt(input.value) || 0;
  if (val < MIN_BET) {
    val = Math.min(MIN_BET, Math.max(0, state.points));
    input.value = val;
  }
}

window.adjustBet = function(type, amount) {
  if (state.isSpinning || state.isFreeSpin) return;
  const inputId = type === 'coin' ? 'coin-stake' : 'slot-stake';
  const input = document.getElementById(inputId);
  if (!input) return;
  let current = parseInt(input.value) || 0;
  if (amount === 'max') {
    input.value = Math.max(MIN_BET, state.points);
  } else {
    let newValue = current + amount;
    if (newValue < MIN_BET) newValue = MIN_BET;
    if (newValue > state.points) newValue = state.points;
    input.value = newValue;
  }
}
window.multiplyBet = function(type, multiplier) {
  if (state.isSpinning || state.isFreeSpin) return;
  const inputId = type === 'coin' ? 'coin-stake' : 'slot-stake';
  const input = document.getElementById(inputId);
  if (!input) return;
  let current = parseInt(input.value) || 0;
  let newValue = Math.floor(current * multiplier);
  if (newValue < MIN_BET) newValue = MIN_BET;
  if (newValue > state.points) newValue = state.points;
  input.value = newValue;
}

document.getElementById('btn-add-balance').addEventListener('click', async () => {
  const targetEmail = document.getElementById('admin-email').value.trim();
  const amount = parseInt(document.getElementById('admin-amount').value);
  if (!targetEmail || !amount || amount <= 0) return showToast('Email dan Jumlah Poin tidak valid!');
  try {
    const snapshot = await db.collection('users').where('email', '==', targetEmail).get();
    if (snapshot.empty) return showToast('Pemain tidak ditemukan!');
    snapshot.forEach(async (doc) => {
      const currentPoints = doc.data().points || 1000;
      await db.collection('users').doc(doc.id).update({ points: currentPoints + amount });
    });
    showToast(`Berhasil menambahkan ${amount} Poin ke ${targetEmail}`);
    document.getElementById('admin-email').value = ''; document.getElementById('admin-amount').value = '';
    if (targetEmail === state.email) loadUserData(state.uid, state.email);
  } catch (error) { console.error(error); }
});

// --- MESIN SLOT WILD BANDITO ---
const IMAGES = {
  'SCATTER': 'assets/scatter.png', 'WILD': 'assets/wild.png', 'SKULL': 'assets/skull.png',
  'GUITAR': 'assets/guitar.png', 'DRINK': 'assets/drink.png', 'MARACAS': 'assets/maracas.png',
  'A': 'assets/letter_a.png', 'K': 'assets/letter_k.png', 'Q': 'assets/letter_q.png',
  'J': 'assets/letter_j.png', '10': 'assets/number_10.png'
};
const PAYOUTS = { 
  'SKULL': [10, 25, 50], 'GUITAR': [8, 20, 40], 'DRINK': [6, 15, 30], 'MARACAS': [5, 10, 15], 
  'A': [3, 5, 12], 'K': [3, 5, 12], 'Q': [2, 4, 10], 'J': [1, 3, 6], '10': [1, 3, 6], 'WILD': [0, 0, 0] 
};

function getRandomSymbol() {
  const rand = Math.random();
  if (rand < 0.03) return 'SCATTER';
  if (rand < 0.08) return 'WILD';
  const normal = ['SKULL', 'GUITAR', 'DRINK', 'MARACAS', 'A', 'K', 'Q', 'J', '10']; 
  return normal[Math.floor(Math.random() * normal.length)];
}

function createBoard() {
  const board = [];
  for (let i = 0; i < 20; i++) {
    let sym = getRandomSymbol();
    let isGolden = (sym !== 'WILD' && sym !== 'SCATTER') && Math.random() < 0.20;
    board.push({ symbol: sym, isGolden: isGolden });
  }
  return board;
}

function renderBoard(board) {
  const grid = document.getElementById('slot-grid');
  if (!grid) return;
  grid.innerHTML = '';
  board.forEach(cell => {
    let cellDiv = document.createElement('div');
    cellDiv.className = 'slot-cell spin-anim';
    if (cell.isGolden) cellDiv.classList.add('golden');
    cellDiv.innerHTML = `<div class="slot-symbol"><img src="${IMAGES[cell.symbol]}"></div>`;
    grid.appendChild(cellDiv);
  });
}

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function checkWins(board) {
  let winningIndices = new Set();
  let totalWinBase = 0;
  let linesWon = [];

  for (let row = 0; row < 4; row++) {
    let firstSym = board[row * 5].symbol;
    let matchCount = 1;
    let currentLine = [row * 5];

    for (let col = 1; col < 5; col++) {
      let idx = row * 5 + col;
      let sym = board[idx].symbol;
      if (sym === firstSym || sym === 'WILD' || firstSym === 'WILD') {
        matchCount++;
        currentLine.push(idx);
        if (firstSym === 'WILD' && sym !== 'WILD') firstSym = sym;
      } else { break; }
    }

    if (matchCount >= 3 && firstSym !== 'SCATTER' && firstSym !== 'WILD') {
      let payoutArr = PAYOUTS[firstSym];
      if (payoutArr) {
        let payout = matchCount === 3 ? payoutArr[0] : matchCount === 4 ? payoutArr[1] : payoutArr[2];
        totalWinBase += payout;
        currentLine.slice(0, matchCount).forEach(i => winningIndices.add(i));
        linesWon.push({ symbol: firstSym, count: matchCount, baseWin: payout });
      }
    }
  }
  return { winningIndices, totalWinBase, linesWon };
}

function lockUI(lock) {
  const disable = lock || state.isFreeSpin;
  ['btn-spin','btn-bet-minus','btn-bet-plus','btn-max-bet'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = disable;
  });
}

async function playRound() {
  if (state.isSpinning) return;
  ensureValidSlotBet();
  
  if (!state.isFreeSpin) {
    let bet = parseInt(document.getElementById('slot-stake').value) || 0;
    if (bet < MIN_BET) {
      bet = Math.min(MIN_BET, state.points);
      document.getElementById('slot-stake').value = bet;
    }
    if (!bet || bet < MIN_BET) return showToast('Minimal taruhan 100 Poin!');
    if (bet > state.points) return showToast('Poin tidak cukup!');
    state.points -= bet;
    state.currentBet = bet;
    await saveStateToCloud();
    renderStats();
  }

  state.isSpinning = true;
  lockUI(true);
  document.getElementById('slot-result').innerHTML = 'Memutar...';
  
  let board = createBoard();
  let currentMultiplier = 1;
  let totalRoundWin = 0;
  let scatterCount = 0;
  let isFirstDrop = true;

  while (true) {
    renderBoard(board);
    await sleep(600);

    if (isFirstDrop) {
      board.forEach(c => { if (c.symbol === 'SCATTER') scatterCount++; });
      isFirstDrop = false;
    }

    let { winningIndices, totalWinBase, linesWon } = checkWins(board);

    if (winningIndices.size === 0) {
      break; 
    }

    let winAmount = Math.floor((state.currentBet * (totalWinBase / 20)) * currentMultiplier);
    totalRoundWin += winAmount;
    
    document.getElementById('slot-result').innerHTML = `MENANG x${currentMultiplier}<br>+${winAmount} Poin`;
    winningIndices.forEach(idx => {
      if (document.getElementById('slot-grid').children[idx])
        document.getElementById('slot-grid').children[idx].classList.add('win-glow');
    });

    await sleep(800);

    winningIndices.forEach(idx => {
      if (board[idx].isGolden) {
        board[idx] = { symbol: 'WILD', isGolden: false };
      }
    });

    winningIndices.forEach(idx => {
      if (board[idx].symbol !== 'WILD') {
        if (document.getElementById('slot-grid').children[idx])
          document.getElementById('slot-grid').children[idx].classList.add('explode-anim');
      }
    });
    await sleep(300);

    winningIndices.forEach(idx => {
      if (board[idx].symbol !== 'WILD') {
        board[idx] = null;
      }
    });

    for (let col = 0; col < 5; col++) {
      let columnSyms = [];
      for (let row = 0; row < 4; row++) {
        let cell = board[row * 5 + col];
        if (cell !== null) columnSyms.push(cell);
      }
      while (columnSyms.length < 4) {
        let sym = getRandomSymbol();
        let isGolden = (sym !== 'WILD' && sym !== 'SCATTER') && Math.random() < 0.20;
        columnSyms.unshift({ symbol: sym, isGolden: isGolden });
      }
      for (let row = 0; row < 4; row++) {
        board[row * 5 + col] = columnSyms[row];
      }
    }

    currentMultiplier++;
    document.getElementById('slot-result').innerHTML = `Tumble! Multiplier: x${currentMultiplier}`;
  }

  if (scatterCount >= 3 && !state.isFreeSpin) {
    let extraSpins = (scatterCount - 3) * 2;
    state.freeSpinsLeft = 12 + extraSpins;
    state.isFreeSpin = true;
    showToast(`SELAMAT! Kamu dapat ${state.freeSpinsLeft} Free Spins!`);
    const badge = document.getElementById('freespin-badge');
    if (badge) badge.style.display = 'block';
    await sleep(2000);
    if (badge) badge.style.display = 'none';
  } else if (scatterCount >= 3 && state.isFreeSpin) {
    let extraSpins = (scatterCount - 3) * 2;
    state.freeSpinsLeft += (12 + extraSpins);
    showToast(`RETRIGGER! +${12 + extraSpins} Free Spins!`);
  }

  if (totalRoundWin > 0) {
    state.points += totalRoundWin;
    await saveStateToCloud();
    renderStats();
    playSound('win');
    const floatText = document.createElement('div'); floatText.className = 'floating-win'; floatText.innerText = `+${totalRoundWin}`;
    const box = document.getElementById('slot-machine-box');
    if (box) { box.appendChild(floatText); setTimeout(() => floatText.remove(), 1500); }
    document.getElementById('slot-result').innerHTML = `TOTAL MENANG: +${totalRoundWin} Poin`;
  } else {
    document.getElementById('slot-result').innerHTML = `<span style="color:#f87171;">Belum hoki. Coba lagi!</span>`;
  }

  state.isSpinning = false;
  lockUI(false);

  if (state.isFreeSpin && state.freeSpinsLeft > 0) {
    state.freeSpinsLeft--;
    const badge = document.getElementById('freespin-badge');
    if (badge) badge.style.display = 'block';
    document.getElementById('freespin-text').innerText = `Sisa Free Spin: ${state.freeSpinsLeft}`;
    await sleep(1500);
    if (badge) badge.style.display = 'none';
    
    if (state.freeSpinsLeft > 0) {
      playRound();
    } else {
      state.isFreeSpin = false;
      lockUI(false);
      showToast("Free Spins Selesai!");
    }
  }
}

document.getElementById('btn-spin').addEventListener('click', playRound);

// --- LOGIKA LAINNYA ---
function formatTime(isoString) { try { return new Date(isoString).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'; } catch (e) { return ''; } }
function renderMatchCard(match, index) {
  const matchId = `api_${index}`; const isPredicted = state.predictions.some(p => p.matchId === matchId);
  let scoreDisplay = (match.home_score !== null && match.away_score !== null) ? `<div style="font-size: 20px; font-weight: 800; color: var(--gold); margin: 8px 0;">${match.home_score} - ${match.away_score}</div>` : `<div class="vs">VS</div>`;
  let statusBadge = `<span style="color: var(--blue-soft);">${formatTime(match.time) || 'UPCOMING'}</span>`;
  const homeName = match.home.length > 15 ? match.home.substring(0, 12) + '...' : match.home;
  const awayName = match.away.length > 15 ? match.away.substring(0, 12) + '...' : match.away;
  return `
    <div class="match-card" data-id="${matchId}">
      <div class="match-meta"><span class="match-league">${match.competition || 'Football'}</span>${statusBadge}</div>
      <div class="match-teams">
        <div class="team"><div class="team-badge">${match.home.substring(0,3).toUpperCase()}</div><div class="team-name">${homeName}</div></div>
        ${scoreDisplay}
        <div class="team"><div class="team-badge">${match.away.substring(0,3).toUpperCase()}</div><div class="team-name">${awayName}</div></div>
      </div>
      <div class="match-actions">
        ${isPredicted ? `<button class="btn-predict" style="grid-column: span 3; color: var(--text-3); background: transparent; border: 1px dashed var(--text-3);" disabled>✓ SUDAH DIPASANG</button>` :
          `<button class="btn-predict home" data-action="predict" data-id="${matchId}" data-pick="home" data-index="${index}">HOME <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.home}</span></button>
           <button class="btn-predict draw" data-action="predict" data-id="${matchId}" data-pick="draw" data-index="${index}">DRAW <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.draw}</span></button>
           <button class="btn-predict away" data-action="predict" data-id="${matchId}" data-pick="away" data-index="${index}">AWAY <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.away}</span></button>`}
      </div>
    </div>`;
}
function renderMatches() {
  const list = document.getElementById('match-list'); if (!list) return;
  if (!state.liveMatches || state.liveMatches.length === 0) { list.innerHTML = `<div class="empty-state"><p>Saat ini tidak ada jadwal.</p></div>`; return; }
  list.innerHTML = state.liveMatches.map(renderMatchCard).join('');
}
async function fetchLiveMatches() {
  try { const res = await fetch(API_URL); const data = await res.json();
    if (data && data.matches) { state.liveMatches = data.matches.map(m => ({ ...m, status: 'notstarted' })); renderMatches(); }
  } catch (error) { console.error(error); }
}
function renderStats() {
  const formatted = state.points.toLocaleString('id-ID');
  if (document.getElementById('stat-points')) document.getElementById('stat-points').textContent = formatted;
  if (document.getElementById('header-points')) document.getElementById('header-points').textContent = formatted;
  if (document.getElementById('stat-predictions')) document.getElementById('stat-predictions').textContent = state.predictions.length;
  if (document.getElementById('profile-points')) document.getElementById('profile-points').textContent = formatted;
  if (document.getElementById('profile-preds')) document.getElementById('profile-preds').textContent = state.predictions.length + state.gameHistory.length;
  ensureValidSlotBet();
}
function renderHistory() {
  const historyList = document.getElementById('history-list'); const emptyState = document.getElementById('history-empty');
  if (!historyList || !emptyState) return;
  if (state.predictions.length === 0) { historyList.innerHTML = ''; emptyState.style.display = 'block'; } 
  else {
    emptyState.style.display = 'none';
    historyList.innerHTML = state.predictions.slice().reverse().map(pred => {
      let badgeColor = 'var(--gold)'; let badgeBg = 'rgba(245,197,66,0.15)';
      if (pred.status === 'won') { badgeColor = 'var(--success)'; badgeBg = 'rgba(34,197,94,0.15)'; }
      if (pred.status === 'lost') { badgeColor = '#f87171'; badgeBg = 'rgba(239,68,68,0.15)'; }
      return `<div class="match-card" style="padding: 16px;">
        <div class="match-meta"><span class="match-league">${pred.competition || 'Football'}</span><span style="color: ${badgeColor}; font-weight: bold;">${pred.status.toUpperCase()}</span></div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;"><div style="font-weight: 600;">${pred.home} vs ${pred.away}</div><div style="font-size: 11px; background: ${badgeBg}; color: ${badgeColor}; padding: 4px 8px; border-radius: 4px;">${pred.pick.toUpperCase()} @ ${pred.odds}</div></div>
        <div style="font-size: 12px; color: var(--text-2); margin-top: 8px;">Taruhan: <strong style="color: var(--text-1);">${pred.stake} Poin</strong></div></div>`;
    }).join('');
  }
}
function switchView(target) {
  state.view = target;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (document.getElementById('view-' + target)) document.getElementById('view-' + target).classList.add('active');
  if (document.querySelector(`.nav-item[data-target="${target}"]`)) document.querySelector(`.nav-item[data-target="${target}"]`).classList.add('active');
  if (target === 'predictions') renderHistory(); if (target === 'leaderboard') loadLeaderboard();
  if (target === 'admin') loadAdminBets();
  if (target === 'games') ensureValidSlotBet();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
let toastTimer = null;
function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; document.body.appendChild(toast); }
  toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}
function bindEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.target)));
  if (document.getElementById('btn-close-slip')) document.getElementById('btn-close-slip').addEventListener('click', closeBetSlip);
  if (document.getElementById('bet-slip-overlay')) document.getElementById('bet-slip-overlay').addEventListener('click', closeBetSlip);
  if (document.getElementById('btn-heads')) document.getElementById('btn-heads').addEventListener('click', () => playCoinFlip('heads'));
  if (document.getElementById('btn-tails')) document.getElementById('btn-tails').addEventListener('click', () => playCoinFlip('tails'));
  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="predict"]');
    if (btn && !btn.disabled) openBetSlip(btn.dataset.id, btn.dataset.pick, parseInt(btn.dataset.index));
  });
}

async function loadLeaderboard() {
  const list = document.getElementById('leaderboard-list'); if (!list) return; list.innerHTML = `<div class="empty-state"><p>Memuat peringkat...</p></div>`;
  try {
    const snapshot = await db.collection('users').orderBy('points', 'desc').limit(10).get();
    if (snapshot.empty) { list.innerHTML = `<div class="empty-state"><p>Belum ada pemain.</p></div>`; return; }
    let html = ''; let rank = 1;
    snapshot.forEach(doc => {
      const data = doc.data(); const isMe = doc.id === state.uid;
      const bgColor = isMe ? 'rgba(245,197,66,0.1)' : 'var(--bg-2)';
      html += `<div class="match-card" style="background: ${bgColor}; border-color: ${isMe ? 'var(--gold)' : 'var(--border)'}; display: flex; justify-content: space-between; align-items: center; padding: 14px;">
          <div style="display: flex; align-items: center; gap: 12px;"><div style="font-weight: 800; font-size: 16px; color: ${rank <= 3 ? 'var(--gold)' : 'var(--text-2)'}; width: 20px;">#${rank}</div><div style="font-size: 12px; font-weight: 600; color: var(--text-1); overflow: hidden; text-overflow: ellipsis; max-width: 150px;">${data.email.split('@')[0]}</div></div>
          <div style="font-weight: 800; color: var(--success); font-size: 14px;">${data.points.toLocaleString('id-ID')}</div>
        </div>`;
      rank++;
    });
    list.innerHTML = html;
  } catch (error) { console.error(error); }
}
async function loadAdminBets() {
  const list = document.getElementById('admin-bets-list'); if (!list) return; list.innerHTML = `<div class="empty-state"><p>Memuat taruhan...</p></div>`;
  try {
    const snapshot = await db.collection('users').get();
    let html = '';
    snapshot.forEach(doc => {
      const user = doc.data();
      if (user.predictions && user.predictions.length > 0) {
        user.predictions.forEach((pred, index) => {
          if (pred.status === 'pending') {
            html += `<div class="match-card" style="border-left-color: var(--gold); margin-bottom: 10px;">
                <div class="match-meta"><span class="match-league">${user.email}</span><span style="color: var(--gold);">PENDING</span></div>
                <div style="font-size: 13px; font-weight: 600; margin-bottom: 8px;">${pred.home} vs ${pred.away}</div>
                <div style="display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); margin-bottom: 12px;"><span>Pilihan: <strong style="color:var(--blue-soft);">${pred.pick.toUpperCase()} @ ${pred.odds}</strong></span><span>Taruhan: <strong style="color:var(--gold);">${pred.stake} Poin</strong></span></div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                  <button onclick="settleBet('${doc.id}', ${index}, 'won')" style="padding: 8px; background: rgba(34,197,94,0.2); border: 1px solid var(--success); color: var(--success); border-radius: 6px; font-weight: bold; cursor: pointer;">MENANG</button>
                  <button onclick="settleBet('${doc.id}', ${index}, 'lost')" style="padding: 8px; background: rgba(239,68,68,0.2); border: 1px solid #f87171; color: #f87171; border-radius: 6px; font-weight: bold; cursor: pointer;">KALAH</button>
                </div>
              </div>`;
          }
        });
      }
    });
    list.innerHTML = html === '' ? `<div class="empty-state"><p>Tidak ada taruhan menggantung.</p></div>` : html;
  } catch (error) { console.error(error); }
}
window.settleBet = async function(uid, betIndex, outcome) {
  try {
    const userRef = db.collection('users').doc(uid); const doc = await userRef.get();
    if (!doc.exists) return; const data = doc.data(); const bet = data.predictions[betIndex];
    if (bet.status !== 'pending') return;
    let newPoints = data.points; if (outcome === 'won') newPoints += Math.floor(bet.stake * bet.odds);
    data.predictions[betIndex].status = outcome;
    await userRef.update({ points: newPoints, predictions: data.predictions });
    showToast(`Taruhan di-settle!`); loadAdminBets();
    if (uid === state.uid) loadUserData(state.uid, state.email);
  } catch (error) { console.error(error); }
}
function openBetSlip(matchId, pick, matchIndex) {
  const match = state.liveMatches[matchIndex]; if (!match) return;
  if (state.predictions.find(p => p.matchId === matchId)) return showToast('Kamu sudah bertaruh.');
  const odds = MOCK_ODDS[pick]; state.activeBet = { matchId, match, pick, odds };
  document.getElementById('slip-match-name').textContent = `${match.home} vs ${match.away}`;
  document.getElementById('slip-pick-name').textContent = pick.toUpperCase();
  document.getElementById('slip-odds').textContent = odds.toFixed(2);
  document.getElementById('slip-stake').value = ''; document.getElementById('slip-payout').textContent = '0 Poin';
  document.getElementById('bet-slip-overlay').style.display = 'block';
  const slip = document.getElementById('bet-slip'); slip.style.display = 'block';
  setTimeout(() => { slip.style.transform = 'translateY(0)'; }, 10);
}
function closeBetSlip() {
  const slip = document.getElementById('bet-slip'); slip.style.transform = 'translateY(100%)';
  setTimeout(() => { slip.style.display = 'none'; document.getElementById('bet-slip-overlay').style.display = 'none'; state.activeBet = null; }, 300);
}
if (document.getElementById('slip-stake')) {
  document.getElementById('slip-stake').addEventListener('input', (e) => {
    const stake = parseInt(e.target.value) || 0;
    if (state.activeBet && stake > 0) document.getElementById('slip-payout').textContent = `+${Math.floor(stake * state.activeBet.odds).toLocaleString('id-ID')} Poin`;
    else document.getElementById('slip-payout').textContent = '0 Poin';
  });
}
if (document.getElementById('btn-place-bet')) {
  document.getElementById('btn-place-bet').addEventListener('click', async () => {
    if (!state.activeBet) return;
    const stake = parseInt(document.getElementById('slip-stake').value);
    if (!stake || stake < MIN_BET) return showToast(`Minimal taruhan ${MIN_BET} Poin!`);
    if (stake > state.points) return showToast('Poin tidak cukup!');
    state.points -= stake;
    state.predictions.push({ matchId: state.activeBet.matchId, home: state.activeBet.match.home, away: state.activeBet.match.away, competition: state.activeBet.match.competition, pick: state.activeBet.pick, odds: state.activeBet.odds, stake: stake, status: 'pending', createdAt: Date.now() });
    await saveStateToCloud(); renderStats(); renderMatches(); closeBetSlip(); showToast(`Taruhan ${stake} Poin berhasil!`);
  });
}

async function playCoinFlip(pick) {
  const stake = parseInt(document.getElementById('coin-stake').value);
  const resultEl = document.getElementById('coin-result');
  if (!stake || stake < MIN_BET) return showToast(`Minimal taruhan ${MIN_BET} Poin!`);
  if (stake > state.points) return showToast('Poin tidak cukup!');
  resultEl.textContent = "Koin berputar..."; playSound('spin');
  let flips = 0;
  const flipInterval = setInterval(() => {
    document.getElementById('coin-display').textContent = flips % 2 === 0 ? "🪙" : "👑"; flips++;
  }, 100);
  setTimeout(async () => {
    clearInterval(flipInterval); playSound('stop');
    const isHeads = Math.random() < 0.5; const result = isHeads ? 'heads' : 'tails'; const won = (pick === result);
    document.getElementById('coin-display').textContent = isHeads ? "👑" : "🪙";
    state.points -= stake;
    if (won) { state.points += (stake * 2); playSound('win'); }
    state.gameHistory.push({ type: 'CoinFlip', desc: `Pilih ${pick} | Hasil ${result}`, stake: stake, won: won, createdAt: Date.now() });
    await saveStateToCloud(); renderStats();
    if (won) { resultEl.textContent = `MENANG! +${stake} Poin`; resultEl.style.color = "var(--success)"; }
    else { resultEl.textContent = `KALAH. -${stake} Poin`; resultEl.style.color = "#f87171"; }
  }, 1500);
}

document.addEventListener('DOMContentLoaded', () => { 
  bindEvents(); 
  ensureValidSlotBet();
  renderBoard(createBoard());
  setInterval(fetchLiveMatches, 30000); 
});
