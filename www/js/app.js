// ==========================================================
// PREDICT ARENA — Tahap 1
// Data pertandingan masih contoh (sample). Login, server,
// dan data live BELUM aktif. Poin bersifat lokal di memori.
// ==========================================================

const SAMPLE_MATCHES = [
  {
    id: 'm1',
    league: 'Premier League',
    homeTeam: 'Arsenal',
    homeBadge: 'ARS',
    awayTeam: 'Chelsea',
    awayBadge: 'CHE',
    kickoff: 'Hari ini · 21:30'
  },
  {
    id: 'm2',
    league: 'La Liga',
    homeTeam: 'Real Madrid',
    homeBadge: 'RMA',
    awayTeam: 'Barcelona',
    awayBadge: 'BAR',
    kickoff: 'Hari ini · 23:00'
  },
  {
    id: 'm3',
    league: 'Serie A',
    homeTeam: 'Juventus',
    homeBadge: 'JUV',
    awayTeam: 'Inter Milan',
    awayBadge: 'INT',
    kickoff: 'Besok · 01:45'
  },
  {
    id: 'm4',
    league: 'Bundesliga',
    homeTeam: 'Bayern Munich',
    homeBadge: 'BAY',
    awayTeam: 'Dortmund',
    awayBadge: 'DOR',
    kickoff: 'Besok · 20:30'
  }
];

const POINTS = {
  START: 1000,
  WIN: 50,
  DRAW: 20,
  LOSS: 30
};

const state = {
  points: POINTS.START,
  predictions: [],
  view: 'home'
};

// ---------- Render match card ----------
function renderMatchCard(match) {
  return `
    <div class="match-card" data-id="${match.id}">
      <div class="match-meta">
        <span class="match-league">${match.league}</span>
        <span>${match.kickoff}</span>
      </div>
      <div class="match-teams">
        <div class="team">
          <div class="team-badge">${match.homeBadge}</div>
          <div class="team-name">${match.homeTeam}</div>
        </div>
        <div class="vs">VS</div>
        <div class="team">
          <div class="team-badge">${match.awayBadge}</div>
          <div class="team-name">${match.awayTeam}</div>
        </div>
      </div>
      <div class="match-actions">
        <button class="btn-predict home" data-action="predict" data-id="${match.id}" data-pick="home">HOME</button>
        <button class="btn-predict draw" data-action="predict" data-id="${match.id}" data-pick="draw">DRAW</button>
        <button class="btn-predict away" data-action="predict" data-id="${match.id}" data-pick="away">AWAY</button>
      </div>
    </div>
  `;
}

function renderMatches() {
  const list = document.getElementById('match-list');
  if (!list) return;
  list.innerHTML = SAMPLE_MATCHES.map(renderMatchCard).join('');
}

function renderStats() {
  const pointsEl = document.getElementById('stat-points');
  const headerPoints = document.getElementById('header-points');
  const predEl = document.getElementById('stat-predictions');

  const formatted = state.points.toLocaleString('id-ID');
  if (pointsEl) pointsEl.textContent = formatted;
  if (headerPoints) headerPoints.textContent = formatted;
  if (predEl) predEl.textContent = state.predictions.length;
}

// ---------- Navigation ----------
function switchView(target) {
  state.view = target;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const viewEl = document.getElementById('view-' + target);
  if (viewEl) viewEl.classList.add('active');

  const navBtn = document.querySelector('.nav-item[data-target="' + target + '"]');
  if (navBtn) navBtn.classList.add('active');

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

// ---------- Predict action ----------
function handlePredict(matchId, pick) {
  const match = SAMPLE_MATCHES.find(m => m.id === matchId);
  if (!match) return;

  const existing = state.predictions.find(p => p.matchId === matchId);
  if (existing) {
    showToast('Kamu sudah memprediksi pertandingan ini.');
    return;
  }

  // Simulasi poin masuk (belum ada sistem hasil sungguhan)
  const reward = pick === 'draw' ? POINTS.DRAW : POINTS.WIN;
  state.points += reward;

  state.predictions.push({
    matchId: matchId,
    match: match,
    pick: pick,
    reward: reward,
    createdAt: Date.now()
  });

  renderStats();
  showToast('Prediksi ' + pick.toUpperCase() + ' tersimpan · +' + reward + ' poin');
}

// ---------- Events ----------
function bindEvents() {
  document.querySelectorAll('.nav-item').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchView(btn.dataset.target);
    });
  });

  document.body.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action="predict"]');
    if (!btn) return;
    handlePredict(btn.dataset.id, btn.dataset.pick);
  });
}

// ---------- Init ----------
function init() {
  renderMatches();
  renderStats();
  bindEvents();
}

document.addEventListener('DOMContentLoaded', init);
