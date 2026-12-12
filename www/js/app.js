// ==========================================================
// PREDICT ARENA — Tahap 7 (Odds, Betting Slip, Staking)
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

const API_URL = 'https://sportscore.com/api/widget/matches/?sport=football&limit=10';

// Odds Tiruan (Karena API gratis belum ada odds)
const MOCK_ODDS = { home: 1.85, draw: 3.20, away: 2.40 };

let state = {
  uid: null, email: null, points: 1000, predictions: [], liveMatches: [], view: 'home',
  activeBet: null // Menyimpan data slip taruhan sementara
};

// ---------- DATABASE LOGIC ----------
async function saveStateToCloud() {
  if (!state.uid) return;
  try {
    await db.collection('users').doc(state.uid).set({
      email: state.email,
      points: state.points,
      predictions: state.predictions,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (error) { console.error("Gagal simpan ke cloud:", error); }
}

async function loadUserData(uid, email) {
  state.uid = uid;
  state.email = email;
  try {
    const doc = await db.collection('users').doc(uid).get();
    if (doc.exists) {
      const data = doc.data();
      state.points = data.points || 1000;
      state.predictions = data.predictions || [];
    } else {
      state.points = 1000;
      state.predictions = [];
      await saveStateToCloud();
    }
    renderStats(); renderMatches(); renderHistory();
  } catch (error) { console.error("Gagal load data:", error); }
}

// ---------- LEADERBOARD ----------
async function loadLeaderboard() {
  const list = document.getElementById('leaderboard-list');
  if (!list) return;
  list.innerHTML = `<div class="empty-state"><p>Memuat peringkat...</p></div>`;

  try {
    const snapshot = await db.collection('users').orderBy('points', 'desc').limit(10).get();
    if (snapshot.empty) { list.innerHTML = `<div class="empty-state"><p>Belum ada pemain.</p></div>`; return; }

    let html = ''; let rank = 1;
    snapshot.forEach(doc => {
      const data = doc.data(); const isMe = doc.id === state.uid;
      const bgColor = isMe ? 'rgba(245,197,66,0.1)' : 'var(--bg-2)';
      html += `
        <div class="match-card" style="background: ${bgColor}; border-color: ${isMe ? 'var(--gold)' : 'var(--border)'}; display: flex; justify-content: space-between; align-items: center; padding: 14px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="font-weight: 800; font-size: 16px; color: ${rank <= 3 ? 'var(--gold)' : 'var(--text-2)'}; width: 20px;">#${rank}</div>
            <div style="font-size: 12px; font-weight: 600; color: var(--text-1); overflow: hidden; text-overflow: ellipsis; max-width: 150px;">${data.email.split('@')[0]}</div>
          </div>
          <div style="font-weight: 800; color: var(--success); font-size: 14px;">${data.points.toLocaleString('id-ID')}</div>
        </div>`;
      rank++;
    });
    list.innerHTML = html;
  } catch (error) { console.error(error); }
}

// ---------- LOGIKA SLIP TARUHAN ----------
function openBetSlip(matchId, pick, matchIndex) {
  const match = state.liveMatches[matchIndex];
  if (!match) return;
  
  if (state.predictions.find(p => p.matchId === matchId)) return showToast('Kamu sudah bertaruh di pertandingan ini.');

  const odds = MOCK_ODDS[pick];
  state.activeBet = { matchId, match, pick, odds };
  
  document.getElementById('slip-match-name').textContent = `${match.home} vs ${match.away}`;
  document.getElementById('slip-pick-name').textContent = pick.toUpperCase();
  document.getElementById('slip-odds').textContent = odds.toFixed(2);
  document.getElementById('slip-stake').value = '';
  document.getElementById('slip-payout').textContent = '0 Poin';
  
  document.getElementById('bet-slip-overlay').style.display = 'block';
  const slip = document.getElementById('bet-slip');
  slip.style.display = 'block';
  setTimeout(() => { slip.style.transform = 'translateY(0)'; }, 10);
}

function closeBetSlip() {
  const slip = document.getElementById('bet-slip');
  slip.style.transform = 'translateY(100%)';
  setTimeout(() => {
    slip.style.display = 'none';
    document.getElementById('bet-slip-overlay').style.display = 'none';
    state.activeBet = null;
  }, 300);
}

document.getElementById('slip-stake').addEventListener('input', (e) => {
  const stake = parseInt(e.target.value) || 0;
  const payoutEl = document.getElementById('slip-payout');
  if (state.activeBet && stake > 0) {
    const potential = Math.floor(stake * state.activeBet.odds);
    payoutEl.textContent = `+${potential.toLocaleString('id-ID')} Poin`;
  } else {
    payoutEl.textContent = '0 Poin';
  }
});

document.getElementById('btn-place-bet').addEventListener('click', async () => {
  if (!state.activeBet) return;
  const stake = parseInt(document.getElementById('slip-stake').value);
  
  if (!stake || stake <= 0) return showToast('Masukkan jumlah poin yang valid!');
  if (stake > state.points) return showToast('Poin kamu tidak cukup!');

  state.points -= stake;
  
  state.predictions.push({
    matchId: state.activeBet.matchId,
    home: state.activeBet.match.home,
    away: state.activeBet.match.away,
    competition: state.activeBet.match.competition,
    pick: state.activeBet.pick,
    odds: state.activeBet.odds,
    stake: stake,
    status: 'pending', // status: pending, won, lost
    createdAt: Date.now()
  });

  await saveStateToCloud();
  renderStats();
  renderMatches();
  closeBetSlip();
  showToast(`Taruhan ${stake} Poin berhasil dipasang!`);
});

// ---------- LOGIKA AUTENTIKASI ----------
function showAuthError(msg) { const el = document.getElementById('auth-error'); el.textContent = msg; el.style.display = 'block'; }

document.getElementById('btn-login').addEventListener('click', () => {
  const email = document.getElementById('auth-email').value; const pass = document.getElementById('auth-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  auth.signInWithEmailAndPassword(email, pass).catch(err => showAuthError("Gagal masuk: " + err.message));
});

document.getElementById('btn-register').addEventListener('click', () => {
  const email = document.getElementById('auth-email').value; const pass = document.getElementById('auth-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  if (pass.length < 6) return showAuthError('Password minimal 6 karakter!');
  auth.createUserWithEmailAndPassword(email, pass).catch(err => showAuthError("Gagal daftar: " + err.message));
});

document.getElementById('btn-logout').addEventListener('click', () => { if(confirm('Yakin ingin keluar?')) auth.signOut(); });

auth.onAuthStateChanged(user => {
  if (user) {
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';
    document.getElementById('profile-email').textContent = user.email;
    loadUserData(user.uid, user.email);
    fetchLiveMatches();
  } else {
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('auth-password').value = '';
    document.getElementById('auth-error').style.display = 'none';
  }
});

// ---------- UI RENDER ----------
function formatTime(isoString) {
  if (!isoString) return '';
  try { return new Date(isoString).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'; } catch (e) { return ''; }
}

function renderMatchCard(match, index) {
  const matchId = `api_${index}`;
  const isPredicted = state.predictions.some(p => p.matchId === matchId);
  
  let scoreDisplay = (match.home_score !== null && match.away_score !== null) 
    ? `<div style="font-size: 20px; font-weight: 800; color: var(--gold); margin: 8px 0;">${match.home_score} - ${match.away_score}</div>` 
    : `<div class="vs">VS</div>`;

  let statusBadge = '';
  if (match.status === 'live') statusBadge = `<span style="color: var(--success); font-weight: bold; animation: pulse 1.5s infinite;">● ${match.status_text.toUpperCase()}</span>`;
  else if (match.status === 'finished') statusBadge = `<span style="color: var(--text-3);">SELESAI</span>`;
  else statusBadge = `<span style="color: var(--blue-soft);">${formatTime(match.time) || 'UPCOMING'}</span>`;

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
        ${isPredicted 
          ? `<button class="btn-predict" style="grid-column: span 3; color: var(--text-3); background: transparent; border: 1px dashed var(--text-3);" disabled>✓ SUDAH DIPASANG</button>`
          : `<button class="btn-predict home" data-action="predict" data-id="${matchId}" data-pick="home" data-index="${index}" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5;"' : ''}>HOME <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.home}</span></button>
             <button class="btn-predict draw" data-action="predict" data-id="${matchId}" data-pick="draw" data-index="${index}" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5;"' : ''}>DRAW <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.draw}</span></button>
             <button class="btn-predict away" data-action="predict" data-id="${matchId}" data-pick="away" data-index="${index}" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5;"' : ''}>AWAY <br><span style="font-size:10px; color:var(--text-2);">${MOCK_ODDS.away}</span></button>`
        }
      </div>
    </div>`;
}

function renderMatches() {
  const list = document.getElementById('match-list');
  if (!list) return;
  if (!state.liveMatches || state.liveMatches.length === 0) { list.innerHTML = `<div class="empty-state"><p>Saat ini tidak ada jadwal.</p></div>`; return; }
  list.innerHTML = state.liveMatches.map(renderMatchCard).join('');
}

async function fetchLiveMatches() {
  try {
    const res = await fetch(API_URL); const data = await res.json();
    if (data && data.matches) { state.liveMatches = data.matches; renderMatches(); }
  } catch (error) { console.error(error); }
}

function renderStats() {
  const formatted = state.points.toLocaleString('id-ID');
  if (document.getElementById('stat-points')) document.getElementById('stat-points').textContent = formatted;
  if (document.getElementById('header-points')) document.getElementById('header-points').textContent = formatted;
  if (document.getElementById('stat-predictions')) document.getElementById('stat-predictions').textContent = state.predictions.length;
  if (document.getElementById('profile-points')) document.getElementById('profile-points').textContent = formatted;
  if (document.getElementById('profile-preds')) document.getElementById('profile-preds').textContent = state.predictions.length;
}

function renderHistory() {
  const historyList = document.getElementById('history-list');
  const emptyState = document.getElementById('history-empty');
  if (!historyList || !emptyState) return;
  if (state.predictions.length === 0) { historyList.innerHTML = ''; emptyState.style.display = 'block'; } 
  else {
    emptyState.style.display = 'none';
    historyList.innerHTML = state.predictions.slice().reverse().map(pred => {
      let badgeColor = 'var(--gold)'; let badgeBg = 'rgba(245,197,66,0.15)';
      if (pred.status === 'won') { badgeColor = 'var(--success)'; badgeBg = 'rgba(34,197,94,0.15)'; }
      if (pred.status === 'lost') { badgeColor = '#f87171'; badgeBg = 'rgba(239,68,68,0.15)'; }

      return `
      <div class="match-card" style="padding: 16px;">
        <div class="match-meta"><span class="match-league">${pred.competition || 'Football'}</span><span style="color: ${badgeColor}; font-weight: bold;">${pred.status.toUpperCase()}</span></div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
          <div style="font-weight: 600;">${pred.home} vs ${pred.away}</div>
          <div style="font-size: 11px; background: ${badgeBg}; color: ${badgeColor}; padding: 4px 8px; border-radius: 4px;">${pred.pick.toUpperCase()} @ ${pred.odds}</div>
        </div>
        <div style="font-size: 12px; color: var(--text-2); margin-top: 8px;">Taruhan: <strong style="color: var(--text-1);">${pred.stake} Poin</strong></div>
      </div>`;
    }).join('');
  }
}

function switchView(target) {
  state.view = target;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (document.getElementById('view-' + target)) document.getElementById('view-' + target).classList.add('active');
  if (document.querySelector(`.nav-item[data-target="${target}"]`)) document.querySelector(`.nav-item[data-target="${target}"]`).classList.add('active');
  
  if (target === 'predictions') renderHistory();
  if (target === 'leaderboard') loadLeaderboard();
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
  document.getElementById('btn-close-slip').addEventListener('click', closeBetSlip);
  document.getElementById('bet-slip-overlay').addEventListener('click', closeBetSlip);

  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="predict"]');
    if (btn && !btn.disabled) {
      openBetSlip(btn.dataset.id, btn.dataset.pick, parseInt(btn.dataset.index));
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  setInterval(fetchLiveMatches, 30000); 
});
