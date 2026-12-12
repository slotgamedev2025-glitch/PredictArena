// ==========================================================
// PREDICT ARENA — Tahap 4 (Firebase Auth & User Data)
// ==========================================================

// 1. Konfigurasi Firebase (Dari kunci yang kamu kirim)
const firebaseConfig = {
  apiKey: "AIzaSyBpRZ9I3AkyXGfKZTmQwKkOcn4J4mzfY4s",
  authDomain: "predictarena-45c9b.firebaseapp.com",
  projectId: "predictarena-45c9b",
  storageBucket: "predictarena-45c9b.firebasestorage.app",
  messagingSenderId: "386154788577",
  appId: "1:386154788577:web:575fe76355f8752142a9a0",
  measurementId: "G-R128VQB2VW"
};

// Inisialisasi Firebase
if (!firebase.apps.length) { firebase.initializeApp(firebaseConfig); }
const auth = firebase.auth();

const API_URL = 'https://sportscore.com/api/widget/matches/?sport=football&limit=10';

// State data user
let state = {
  uid: null,
  points: 1000,
  predictions: [],
  liveMatches: [],
  view: 'home'
};

// Fungsi menyimpan data berdasarkan UID (agar user berbeda punya data beda di HP yang sama)
function saveState() {
  if (!state.uid) return;
  localStorage.setItem(`pa_points_${state.uid}`, state.points);
  localStorage.setItem(`pa_preds_${state.uid}`, JSON.stringify(state.predictions));
}

function loadUserData(uid) {
  state.uid = uid;
  state.points = parseInt(localStorage.getItem(`pa_points_${uid}`)) || 1000;
  state.predictions = JSON.parse(localStorage.getItem(`pa_preds_${uid}`)) || [];
  renderStats();
  renderMatches();
  renderHistory();
}

// ---------- LOGIKA AUTENTIKASI (LOGIN/REGISTER) ----------
function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.style.display = 'block';
}

document.getElementById('btn-login').addEventListener('click', () => {
  const email = document.getElementById('auth-email').value;
  const pass = document.getElementById('auth-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  
  auth.signInWithEmailAndPassword(email, pass)
    .catch(err => showAuthError("Gagal masuk: " + err.message));
});

document.getElementById('btn-register').addEventListener('click', () => {
  const email = document.getElementById('auth-email').value;
  const pass = document.getElementById('auth-password').value;
  if (!email || !pass) return showAuthError('Email dan Password wajib diisi!');
  if (pass.length < 6) return showAuthError('Password minimal 6 karakter!');
  
  auth.createUserWithEmailAndPassword(email, pass)
    .catch(err => showAuthError("Gagal daftar: " + err.message));
});

document.getElementById('btn-logout').addEventListener('click', () => {
  if(confirm('Yakin ingin keluar?')) auth.signOut();
});

// Pantau status login pengguna
auth.onAuthStateChanged(user => {
  if (user) {
    // Jika sudah login
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';
    document.getElementById('profile-email').textContent = user.email;
    loadUserData(user.uid);
    fetchLiveMatches(); // Ambil data pertandingan
  } else {
    // Jika belum login / logout
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('auth-password').value = '';
    document.getElementById('auth-error').style.display = 'none';
  }
});


// ---------- RENDER MATCH CARD (Live Data) ----------
function formatTime(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
  } catch (e) { return ''; }
}

function renderMatchCard(match, index) {
  const matchId = `api_${index}`;
  const isPredicted = state.predictions.some(p => p.matchId === matchId);
  
  let scoreDisplay = (match.home_score !== null && match.away_score !== null) 
    ? `<div style="font-size: 20px; font-weight: 800; color: var(--gold); margin: 8px 0;">${match.home_score} - ${match.away_score}</div>`
    : `<div class="vs">VS</div>`;

  let statusBadge = '';
  if (match.status === 'live') {
    statusBadge = `<span style="color: var(--success); font-weight: bold; animation: pulse 1.5s infinite;">● ${match.status_text.toUpperCase()}</span>`;
  } else if (match.status === 'finished') {
    statusBadge = `<span style="color: var(--text-3);">SELESAI</span>`;
  } else {
    statusBadge = `<span style="color: var(--blue-soft);">${formatTime(match.time) || 'UPCOMING'}</span>`;
  }

  const homeName = match.home.length > 15 ? match.home.substring(0, 12) + '...' : match.home;
  const awayName = match.away.length > 15 ? match.away.substring(0, 12) + '...' : match.away;

  return `
    <div class="match-card" data-id="${matchId}">
      <div class="match-meta">
        <span class="match-league">${match.competition || 'Football'}</span>
        ${statusBadge}
      </div>
      <div class="match-teams">
        <div class="team"><div class="team-badge">${match.home.substring(0,3).toUpperCase()}</div><div class="team-name">${homeName}</div></div>
        ${scoreDisplay}
        <div class="team"><div class="team-badge">${match.away.substring(0,3).toUpperCase()}</div><div class="team-name">${awayName}</div></div>
      </div>
      <div class="match-actions">
        ${isPredicted 
          ? `<button class="btn-predict" style="grid-column: span 3; color: var(--text-3); background: transparent; border: 1px dashed var(--text-3);" disabled>✓ SUDAH DIPILIH</button>`
          : `<button class="btn-predict home" data-action="predict" data-id="${matchId}" data-pick="home" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>HOME</button>
             <button class="btn-predict draw" data-action="predict" data-id="${matchId}" data-pick="draw" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>DRAW</button>
             <button class="btn-predict away" data-action="predict" data-id="${matchId}" data-pick="away" ${match.status !== 'notstarted' ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}>AWAY</button>`
        }
      </div>
    </div>
  `;
}

function renderMatches() {
  const list = document.getElementById('match-list');
  if (!list) return;
  if (!state.liveMatches || state.liveMatches.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">⚽</div><h3>Belum Ada Pertandingan</h3><p>Saat ini tidak ada jadwal pertandingan.</p></div>`;
    return;
  }
  list.innerHTML = state.liveMatches.map(renderMatchCard).join('');
}

async function fetchLiveMatches() {
  try {
    const response = await fetch(API_URL);
    const data = await response.json();
    if (data && data.matches) {
      state.liveMatches = data.matches;
      renderMatches();
    }
  } catch (error) { console.error('Gagal mengambil data live:', error); }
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

  if (state.predictions.length === 0) {
    historyList.innerHTML = '';
    emptyState.style.display = 'block';
  } else {
    emptyState.style.display = 'none';
    historyList.innerHTML = state.predictions.slice().reverse().map(pred => `
      <div class="match-card" style="padding: 16px;">
        <div class="match-meta">
          <span class="match-league">${pred.competition || 'Football'}</span>
          <span style="color: var(--success); font-weight: bold;">+${pred.reward} Poin</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
          <div style="font-weight: 600;">${pred.home} vs ${pred.away}</div>
          <div style="font-size: 11px; background: rgba(245,197,66,0.15); color: var(--gold); padding: 4px 8px; border-radius: 4px;">PILIHAN: ${pred.pick.toUpperCase()}</div>
        </div>
      </div>
    `).join('');
  }
}

function switchView(target) {
  state.view = target;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (document.getElementById('view-' + target)) document.getElementById('view-' + target).classList.add('active');
  if (document.querySelector(`.nav-item[data-target="${target}"]`)) document.querySelector(`.nav-item[data-target="${target}"]`).classList.add('active');
  
  if (target === 'predictions') renderHistory();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

let toastTimer = null;
function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function handlePredict(matchId, pick, matchIndex) {
  const match = state.liveMatches[matchIndex];
  if (!match) return;
  if (state.predictions.find(p => p.matchId === matchId)) return showToast('Kamu sudah memprediksi pertandingan ini.');

  const reward = pick === 'draw' ? 20 : 50;
  state.points += reward;

  state.predictions.push({ matchId, home: match.home, away: match.away, competition: match.competition, pick, reward, createdAt: Date.now() });
  
  saveState();
  renderStats();
  renderMatches();
  showToast('Prediksi ' + pick.toUpperCase() + ' tersimpan · +' + reward + ' poin');
}

function bindEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.target));
  });

  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="predict"]');
    if (btn && !btn.disabled) {
      const matchIndex = parseInt(btn.dataset.id.split('_')[1]);
      handlePredict(btn.dataset.id, btn.dataset.pick, matchIndex);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  setInterval(fetchLiveMatches, 30000); 
});
