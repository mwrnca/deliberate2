// ═══════════════════════════════════════════════════════
// STORAGE KEYS
// ═══════════════════════════════════════════════════════

const ROOMS_KEY       = 'opinionrooms_v1';
const STATS_KEY       = 'opinionrooms_stats_v1';
const LAST_DL_KEY     = 'opinionrooms_lastdl';
const FIRST_ROOM_KEY  = 'opinionrooms_firstroom';

// ── Read / write helpers ─────────────────────────────

function loadRooms() {
  const raw = localStorage.getItem(ROOMS_KEY);
  return raw ? JSON.parse(raw) : {};
}
function saveRooms(rooms) {
  localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms));
}

function loadStats() {
  const raw = localStorage.getItem(STATS_KEY);
  return raw ? JSON.parse(raw) : [];
}
function saveStats(stats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

// ── Purge rooms older than 7 days ────────────────────

function purgeExpiredRooms() {
  const rooms = loadRooms();
  const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let changed = false;

  for (const code in rooms) {
    if (now - rooms[code].createdAt > ONE_WEEK) {
      snapshotRoomToStats(code, rooms[code]);
      delete rooms[code];
      changed = true;
    }
  }
  if (changed) saveRooms(rooms);
}

function snapshotRoomToStats(code, room) {
  const stats = loadStats();
  if (stats.find(s => s.code === code)) return;

  const participants = new Set();
  room.opinions.forEach(op => {
    if (!op.isAnon) participants.add(op.author);
  });

  stats.push({
    code,
    topic:            room.topic,
    createdAt:        room.createdAt,
    closedAt:         Date.now(),
    opinionCount:     room.opinions.length,
    participantCount: participants.size +
                      (room.opinions.some(o => o.isAnon) ? 1 : 0),
  });

  saveStats(stats);
}

// ── Monthly reminder logic ───────────────────────────

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

function checkReminder() {
  const lastDl    = parseInt(localStorage.getItem(LAST_DL_KEY) || '0');
  const firstRoom = parseInt(localStorage.getItem(FIRST_ROOM_KEY) || '0');

  if (!firstRoom) return;

  const reference = lastDl || firstRoom;
  const due = Date.now() - reference > THIRTY_DAYS;

  const banner = document.getElementById('reminder-banner');
  if (due) {
    banner.classList.remove('hidden');
    document.body.classList.add('banner-active');
  } else {
    banner.classList.add('hidden');
    document.body.classList.remove('banner-active');
  }
}

// ═══════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++)
    code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString([], {
    day: 'numeric', month: 'short', year: 'numeric'
  });
}

function escapeHTML(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function showToast(msg = 'Done!') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

// ═══════════════════════════════════════════════════════
// SCREEN MANAGEMENT
// ═══════════════════════════════════════════════════════

function showLanding() {
  // Reset ALL screens cleanly — remove any inline style then re-hide via class
  document.querySelectorAll('.screen').forEach(s => {
    s.style.display = '';
    s.classList.add('hidden');
  });
  document.getElementById('landingThing').style.display = '';
}

function showMainScreen(id) {
  // Hide landing button
  document.getElementById('landingThing').style.display = 'none';
  // Reset all screens
  document.querySelectorAll('.screen').forEach(s => {
    s.style.display = '';
    s.classList.add('hidden');
  });
  // Show the target screen
  const target = document.getElementById(id);
  target.style.display = 'block';
  target.classList.remove('hidden');
}

// ═══════════════════════════════════════════════════════
// SESSION STATE
// ═══════════════════════════════════════════════════════

const session = {
  code: null,
  name: null,
  pollInterval: null,
};

// ═══════════════════════════════════════════════════════
// ROOM SCREEN
// ═══════════════════════════════════════════════════════

function enterRoom(code, name) {
  session.code = code;
  session.name = name || 'Anonymous';

  const rooms = loadRooms();
  const room  = rooms[code];

  document.getElementById('room-topic-display').textContent = room.topic;
  document.getElementById('room-code-label').textContent    = code;
  document.getElementById('posting-as-name').textContent    = session.name;

  renderOpinions();
  showMainScreen('screen-room');

  window.location.hash = `JOIN=${code}`;

  if (session.pollInterval) clearInterval(session.pollInterval);
  session.pollInterval = setInterval(() => {
    renderOpinions();
  }, 3000);
}

function leaveRoom() {
  if (session.pollInterval) {
    clearInterval(session.pollInterval);
    session.pollInterval = null;
  }

  const rooms = loadRooms();
  if (session.code && rooms[session.code]) {
    snapshotRoomToStats(session.code, rooms[session.code]);
  }

  session.code = null;
  session.name = null;
  window.location.hash = '';
  showLanding();
}

// ── Render opinions list ─────────────────────────────

let lastRenderHash = '';

function renderOpinions() {
  const rooms = loadRooms();
  const room  = rooms[session.code];
  if (!room) return;

  const hash = JSON.stringify(room.opinions);
  if (hash === lastRenderHash) return;
  lastRenderHash = hash;

  const list  = document.getElementById('opinions-list');
  const empty = document.getElementById('empty-state');
  const pLine = document.getElementById('participant-line');

  const participants = new Set();
  room.opinions.forEach(op => { if (!op.isAnon) participants.add(op.author); });
  const anonCount = room.opinions.filter(o => o.isAnon).length;

  const pCount = participants.size + (anonCount > 0 ? 1 : 0);
  pLine.textContent = pCount > 0
    ? `👥 ${pCount} participant${pCount !== 1 ? 's' : ''} · ${room.opinions.length} opinion${room.opinions.length !== 1 ? 's' : ''}`
    : '';

  if (room.opinions.length === 0) {
    empty.style.display = 'block';
    list.querySelectorAll('.opinion-card').forEach(c => c.remove());
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = '';

  room.opinions.forEach(op => {
    const card = document.createElement('div');
    card.className = 'opinion-card';
    card.innerHTML = `
      <div class="opinion-meta">
        <div style="display:flex; align-items:center; gap:8px">
          <span class="author-name">${escapeHTML(op.author)}</span>
          ${op.isAnon ? '<span class="anon-badge">anonymous</span>' : ''}
        </div>
        <span class="opinion-time">${formatTime(op.postedAt)}</span>
      </div>
      <div class="opinion-text">${escapeHTML(op.text)}</div>
    `;
    list.appendChild(card);
  });
}

// ═══════════════════════════════════════════════════════
// STATS SCREEN
// ═══════════════════════════════════════════════════════

function renderStats() {
  const stats = loadStats();
  const rooms = loadRooms();

  const allDelibCodes = new Set(stats.map(s => s.code));
  const activeEntries = [];

  for (const code in rooms) {
    if (!allDelibCodes.has(code)) {
      const room = rooms[code];
      const participants = new Set();
      room.opinions.forEach(op => { if (!op.isAnon) participants.add(op.author); });
      activeEntries.push({
        code,
        topic:            room.topic,
        createdAt:        room.createdAt,
        closedAt:         null,
        opinionCount:     room.opinions.length,
        participantCount: participants.size +
                          (room.opinions.some(o => o.isAnon) ? 1 : 0),
        active:           true,
      });
    }
  }

  const all = [
    ...activeEntries,
    ...stats.slice().sort((a, b) => b.createdAt - a.createdAt),
  ];

  const totalOpinions     = all.reduce((s, d) => s + d.opinionCount, 0);
  const totalParticipants = all.reduce((s, d) => s + d.participantCount, 0);

  document.getElementById('stat-total-rooms').textContent        = all.length;
  document.getElementById('stat-total-participants').textContent = totalParticipants;
  document.getElementById('stat-total-opinions').textContent     = totalOpinions;

  const list = document.getElementById('delib-list');
  if (all.length === 0) {
    list.innerHTML = `<div class="empty-state">
      No deliberations yet. Create a room to get started.
    </div>`;
    return;
  }

  list.innerHTML = '';
  all.forEach(d => {
    const row = document.createElement('div');
    row.className = 'delib-row';

    row.innerHTML = `
      <div style="flex:1; min-width:0">
        <div class="delib-topic">${escapeHTML(d.topic)}</div>
        <div class="delib-meta">
          ${formatDate(d.createdAt)}
          ${d.closedAt ? '→ ' + formatDate(d.closedAt) : ''}
          · Code: <span style="font-family:var(--mono)">${d.code}</span>
        </div>
      </div>
      <div class="delib-chips">
        ${d.active ? '<span class="chip chip-green">● Active</span>' : ''}
        <span class="chip chip-green">
          👥 ${d.participantCount} participant${d.participantCount !== 1 ? 's' : ''}
        </span>
        <span class="chip">
          💬 ${d.opinionCount} opinion${d.opinionCount !== 1 ? 's' : ''}
        </span>
      </div>
    `;
    list.appendChild(row);
  });
}

// ── Download stats as JSON ───────────────────────────

function downloadStats() {
  const stats = loadStats();
  const rooms = loadRooms();

  const activeSnapshots = [];
  for (const code in rooms) {
    if (!stats.find(s => s.code === code)) {
      const room = rooms[code];
      const participants = new Set();
      room.opinions.forEach(op => { if (!op.isAnon) participants.add(op.author); });
      activeSnapshots.push({
        code,
        topic:            room.topic,
        createdAt:        room.createdAt,
        status:           'active',
        opinionCount:     room.opinions.length,
        participantCount: participants.size +
                          (room.opinions.some(o => o.isAnon) ? 1 : 0),
        opinions:         room.opinions,
      });
    }
  }

  const payload = {
    exportedAt:    new Date().toISOString(),
    totalRooms:    stats.length + activeSnapshots.length,
    deliberations: [
      ...activeSnapshots,
      ...stats.map(s => ({ ...s, status: 'closed' })),
    ],
  };

  const blob = new Blob(
    [JSON.stringify(payload, null, 2)],
    { type: 'application/json' }
  );
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `opinionroom-stats-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);

  localStorage.setItem(LAST_DL_KEY, Date.now().toString());

  document.getElementById('reminder-banner').classList.add('hidden');
  document.body.classList.remove('banner-active');

  showToast('Stats downloaded!');
}

// ═══════════════════════════════════════════════════════
// EVENT WIRING
// ═══════════════════════════════════════════════════════

// ── Landing button ────────────────────────────────────
document.getElementById('landingThing').addEventListener('click', function () {
  showMainScreen('screen-home');
});

// ── Home button → back to landing ────────────────────
document.getElementById('homeBtn').addEventListener('click', function () {
  if (session.pollInterval) {
    clearInterval(session.pollInterval);
    session.pollInterval = null;
  }
  showLanding();
});

// ── Stats button in header ────────────────────────────
document.getElementById('statsBtn').addEventListener('click', () => {
  renderStats();
  showMainScreen('screen-stats');
});

// ── Profile button (placeholder) ─────────────────────
document.getElementById('profileBtn').addEventListener('click', () => {
  showToast('Profile coming soon!');
});

// ── Home screen: create room ──────────────────────────
document.getElementById('btn-create').addEventListener('click', () => {
  const topic = document.getElementById('input-topic').value.trim();
  const name  = document.getElementById('input-host-name').value.trim();
  if (!topic) { alert('Please enter a discussion topic.'); return; }
  if (!name)  { alert('Please enter your name.'); return; }

  const rooms = loadRooms();
  let code;
  do { code = generateCode(); } while (rooms[code]);

  rooms[code] = { topic, createdAt: Date.now(), opinions: [] };
  saveRooms(rooms);

  if (!localStorage.getItem(FIRST_ROOM_KEY)) {
    localStorage.setItem(FIRST_ROOM_KEY, Date.now().toString());
  }

  enterRoom(code, name);
});

// ── Home screen: join room ────────────────────────────
document.getElementById('btn-join').addEventListener('click', () => {
  const code = document.getElementById('input-join-code').value.trim().toUpperCase();
  const name = document.getElementById('input-join-name').value.trim();
  if (!code) { alert('Please enter a room code.'); return; }
  const rooms = loadRooms();
  if (!rooms[code]) { alert('Room not found. Check the code and try again.'); return; }
  enterRoom(code, name || 'Anonymous');
});

// ── Room screen ───────────────────────────────────────
document.getElementById('btn-post').addEventListener('click', () => {
  const text   = document.getElementById('input-opinion').value.trim();
  const isAnon = document.getElementById('toggle-anon').checked;
  if (!text) { alert('Write something first!'); return; }

  const rooms = loadRooms();
  const room  = rooms[session.code];

  room.opinions.push({
    author:   isAnon ? 'Anonymous' : session.name,
    isAnon,
    text,
    postedAt: Date.now(),
  });

  saveRooms(rooms);
  document.getElementById('input-opinion').value = '';
  lastRenderHash = '';
  renderOpinions();
});

document.getElementById('toggle-anon').addEventListener('change', function () {
  document.getElementById('posting-as-name').textContent =
    this.checked ? 'Anonymous' : session.name;
});

document.getElementById('room-code-display').addEventListener('click', () => {
  const link = `${location.origin}${location.pathname}#JOIN=${session.code}`;
  navigator.clipboard.writeText(link).then(() => showToast('Link copied!'));
});

document.getElementById('btn-pdf').addEventListener('click', () => window.print());

document.getElementById('btn-leave').addEventListener('click', leaveRoom);

// ── Stats screen ──────────────────────────────────────
document.getElementById('btn-back-home').addEventListener('click', () => {
  showLanding();
});

document.getElementById('btn-download-stats').addEventListener('click', downloadStats);

document.getElementById('btn-clear-stats').addEventListener('click', () => {
  if (!confirm('This will permanently delete ALL data. Are you sure?')) return;
  localStorage.removeItem(ROOMS_KEY);
  localStorage.removeItem(STATS_KEY);
  localStorage.removeItem(LAST_DL_KEY);
  localStorage.removeItem(FIRST_ROOM_KEY);
  renderStats();
  showToast('All data cleared.');
});

// ── Reminder banner ───────────────────────────────────
document.getElementById('btn-reminder-download').addEventListener('click', downloadStats);

document.getElementById('btn-reminder-dismiss').addEventListener('click', () => {
  document.getElementById('reminder-banner').classList.add('hidden');
  document.body.classList.remove('banner-active');
});

// ═══════════════════════════════════════════════════════
// DEEP LINK
// ═══════════════════════════════════════════════════════

function checkDeepLink() {
  const match = window.location.hash.match(/^#JOIN=([A-Z0-9]{6})$/);
  if (match) {
    const code  = match[1];
    const rooms = loadRooms();
    if (rooms[code]) {
      showMainScreen('screen-home');
      document.getElementById('input-join-code').value = code;
      document.getElementById('input-join-name').focus();
    }
  }
}

// ═══════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════

purgeExpiredRooms();
checkReminder();
checkDeepLink();

// ── Profile → Donate button ───────────────────────────
document.getElementById('profileBtn').addEventListener('click', () => {
  showMainScreen('screen-donate');
});

document.getElementById('btn-back-home-donate').addEventListener('click', () => {
  showLanding();
});

// ── Donate card toggles ───────────────────────────────
document.querySelectorAll('.donate-card').forEach(card => {
  const header  = card.querySelector('.donate-card-header');
  const details = card.querySelector('.donate-details');
  const toggle  = card.querySelector('.donate-toggle');

  header.addEventListener('click', () => {
    const isOpen = !details.classList.contains('hidden');
    details.classList.toggle('hidden', isOpen);
    toggle.textContent = isOpen ? 'Show details' : 'Hide details';
  });
});

// ── Copy buttons ──────────────────────────────────────
document.querySelectorAll('.donate-copy-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const text = btn.getAttribute('data-copy');
    navigator.clipboard.writeText(text).then(() => showToast('Copied!'));
  });
});

document.getElementById('profileBtn').addEventListener('click', () => {
  showMainScreen('screen-donate');
});