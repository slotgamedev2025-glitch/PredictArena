// ==========================================================
// PREDICT ARENA — Tahap 3 (Live Score Integration)
// ==========================================================

const API_URL = 'https://sportscore.com/api/widget/matches/?sport=football&limit=10';

let state = {
  points: parseInt(localStorage.getItem('pa_points')) || 1000,
  predictions: JSON.parse(localStorage.getItem('pa_preds')) || [],
  liveMatches: [],
  view: 'home'
};

function saveState() {
  localStorage.setItem('pa_points', state.points);
  localStorage.setItem('pa_preds', JSON.stringify(state.predictions));
}

// Helper untuk memformat waktu dari API (format ISO)
function formatTime(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
  } catch (e) {
    return '';
  }
}

// ---------- Render Match Card ----------
function renderMatchCard(match, index) {
  const matchId = `api_${index}`;
  const isPredicted = state.predictions.some(p => p.matchId === matchId);
  
  // Tentukan tampilan skor atau VS
  let scoreDisplay = '';
  if (match.home_score !== null && match.away_score !== null) {
    scoreDisplay = `<div style="font-size: 20px; font-weight: 800; color: var(--gold); margin: 8px 0;">${match.home_score} - ${match.away_score}</div>`;
  } else {
    scoreDisplay = `<div class="vs">VS</div>`;
  }

  // Tentukan badge status (LIVE / UPCOMING / SELESAI)
  let statusBadge = '';
  if (match.status === 'live') {
    statusBadge = `<span style="color: var(--success); font-weight: bold; animation: pulse 1.5s infinite;">● ${match.status_text.toUpperCase()}</span>`;
  } else if (match.status === 'finished') {
    statusBadge = `<span style="color: var(--text-3);">SELESAI</span>`;
  } else {
    statusBadge = `<span style="color: var(--blue-soft);">${formatTime(match.time) || 'UPCOMING'}</span>`;
  }

  // Potong nama tim jika terlalu panjang
  const homeName = match.home.length > 15 ? match.home.substring(0, 12) + '...' : match.home;
  const awayName = match.away.length > 15 ? match.away.substring(0, 12) + '...' : match.away;

  return `
    <div class="match-card" data-id="${matchId}">
      <div class="match-meta">
        <span class="match-league">${match.competition || 'Football'}</span>
        ${statusBadge}
      </div>
      <div class="match-teams">
        <div class="team">
          <div class="team-badge">${match.home.substring(0,3).toUpperCase()}</div>
          <div class="team-name">${homeName}</div>
        </div>
        ${scoreDisplay}
        <div class="team">
          <div class="team-badge">${match.away.substring(0,3).toUpperCase()}</div>
          <div class="team-name">${awayName}</div>
        </div>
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
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">⚽</div><h3>Belum Ada Pertandingan</h3><p>Saat ini tidak ada jadwal pertandingan. Coba lagi nanti.</p></div>`;
    return;
  }

  list.innerHTML = state.liveMatches.map(renderMatchCard).join('');
}

// ---------- Fetch Data dari API ----------
async function fetchLiveMatches() {
  try {
    const response = await fetch(API_URL);
    const data = await response.json();
    
    if (data && data.matches) {
      state.liveMatches = data.matches;
      renderMatches();
    }
  } catch (error) {
    console.error('Gagal mengambil data live:', error);
  }
}

// ---------- Render Stats & Profile ----------
function renderStats() {
  const formatted = state.points.toLocaleString('id-ID');
  if (document.getElementById('stat-points')) document.getElementById('stat-points').textContent = formatted;
  if (document.getElementById('header-points')) document.getElementById('header-points').textContent = formatted;
  if (document.getElementById('stat-predictions')) document.getElementById('stat-predictions').textContent = state.predictions.length;
  
  if (document.getElementById('profile-points')) document.getElementById('profile-points').textContent = formatted;
  if (document.getElementById('profile-preds')) document.getElementById('profile-preds').textContent = state.predictions.length;
}

// ---------- Render History ----------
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

// ---------- Navigation ----------
function switchView(target) {
  state.view = target;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (document.getElementById('view-' + target)) document.getElementById('view-' + target).classList.add('active');
  if (document.querySelector('.nav-item[data-target="' + target + '"]')) document.querySelector('.nav-item[data-target="' + target + '"]').classList.add('active');
  
  if (target === 'predictions') renderHistory();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Toast ----------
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

// ---------- Predict Action ----------
function handlePredict(matchId, pick, matchIndex) {
  const match = state.liveMatches[matchIndex];
  if (!match) return;

  if (state.predictions.find(p => p.matchId === matchId)) {
    showToast('Kamu sudah memprediksi pertandingan ini.');
    return;
  }

  const reward = pick === 'draw' ? 20 : 50;
  state.points += reward;

  state.predictions.push({ 
    matchId, 
    home: match.home, 
    away: match.away, 
    competition: match.competition,
    pick, 
    reward, 
    createdAt: Date.now() 
  });
  
  saveState();
  renderStats();
  renderMatches();
  showToast('Prediksi ' + pick.toUpperCase() + ' tersimpan · +' + reward + ' poin');
}

// ---------- Events ----------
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
    
    if (e.target.id === 'btn-reset') {
      if(confirm('Hapus semua poin dan riwayat prediksi?')) {
        localStorage.removeItem('pa_points');
        localStorage.removeItem('pa_preds');
        state.points = 1000;
        state.predictions = [];
        renderStats();
        renderMatches();
        showToast('Data berhasil di-reset');
        switchView('home');
      }
    }
  });
}

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', () => {
  renderStats();
  bindEvents();
  
  // Ambil data pertama kali
  fetchLiveMatches(); 
  
  // Auto-refresh data setiap 30 detik (lebih cepat untuk live skor)
  setInterval(fetchLiveMatches, 30000); 
});
