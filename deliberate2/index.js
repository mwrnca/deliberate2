const newDeliberate = document.getElementById("newDeliberateForm");
const landing = document.getElementById("landingThing");

function showScreen1() {
  const screen1 = document.getElementById("screenHome");
  
  
  if(screen1.style.display === "none") {
     
}
} 

  const STORAGE_KEY = 'opinionrooms_v1';

    // Load all rooms from localStorage (returns {} if nothing saved yet)
    function loadRooms() {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    }

    // Save the whole rooms object back to localStorage
    function saveRooms(rooms) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    }

    // Delete rooms that are older than 7 days
    function purgeExpiredRooms() {
      const rooms = loadRooms();
      const ONE_WEEK = 7 * 24 * 60 * 60 * 1000; // milliseconds
      const now = Date.now();
      let changed = false;

      for (const code in rooms) {
        if (now - rooms[code].createdAt > ONE_WEEK) {
          delete rooms[code];
          changed = true;
        }
      }

      if (changed) saveRooms(rooms);
    }

    // ═══════════════════════════════════════════════════════
    // UTILITY FUNCTIONS
    // ═══════════════════════════════════════════════════════

    // Generate a random 6-character room code like "A3F9K2"
    function generateCode() {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I (confusing)
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      return code;
    }

    // Format a timestamp into a readable string like "2:34 PM"
    function formatTime(ts) {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // Show a brief toast popup (disappears after 2s)
    function showToast(msg = 'Link copied!') {
      const toast = document.getElementById('toast');
      toast.textContent = msg;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), 2000);
    }

    // ═══════════════════════════════════════════════════════
    // SCREEN SWITCHING
    // We keep all screens in the HTML and toggle .hidden.
    // This avoids page reloads and keeps state in memory.
    // ═══════════════════════════════════════════════════════

    function showScreen(id) {
      document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
      document.getElementById(id).classList.remove('hidden');
    }

    // ═══════════════════════════════════════════════════════
    // APP STATE
    // We keep a small object tracking the current session.
    // This lives in memory (not localStorage) — it's just
    // who you are right now in this tab.
    // ═══════════════════════════════════════════════════════

    const session = {
      code: null,     // room code we're currently in
      name: null,     // our display name
    };

    // ═══════════════════════════════════════════════════════
    // ROOM SCREEN — render opinions from storage
    // ═══════════════════════════════════════════════════════

    function enterRoom(code, name) {
      session.code = code;
      session.name = name || 'Anonymous';

      const rooms = loadRooms();
      const room = rooms[code];

      // Fill in the room header
      document.getElementById('room-topic-display').textContent = room.topic;
      document.getElementById('room-code-label').textContent = code;
      document.getElementById('posting-as-name').textContent = session.name;

      renderOpinions();
      showScreen('screen-room');

      // Update the URL hash so this page is shareable
      // e.g. index.html#JOIN=A3F9K2
      window.location.hash = `JOIN=${code}`;
    }

    function renderOpinions() {
      const rooms = loadRooms();
      const room = rooms[session.code];
      const list = document.getElementById('opinions-list');
      const empty = document.getElementById('empty-state');

      if (!room || room.opinions.length === 0) {
        empty.style.display = 'block';
        // remove any existing cards
        list.querySelectorAll('.opinion-card').forEach(c => c.remove());
        return;
      }

      empty.style.display = 'none';
      list.innerHTML = ''; // clear and re-render all

      room.opinions.forEach(op => {
        const card = document.createElement('div');
        card.className = 'opinion-card';

        card.innerHTML = `
          <div class="opinion-meta">
            <div>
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

    // Prevent XSS — always escape user input before inserting into HTML
    function escapeHTML(str) {
      const d = document.createElement('div');
      d.textContent = str;
      return d.innerHTML;
    }

    // ═══════════════════════════════════════════════════════
    // EVENT HANDLERS
    // ═══════════════════════════════════════════════════════

    // CREATE ROOM
    document.getElementById('btn-create').addEventListener('click', () => {
      const topic = document.getElementById('input-topic').value.trim();
      const name  = document.getElementById('input-host-name').value.trim();

      if (!topic) { alert('Please enter a discussion topic.'); return; }
      if (!name)  { alert('Please enter your name.'); return; }

      // Generate a code that doesn't already exist
      const rooms = loadRooms();
      let code;
      do { code = generateCode(); } while (rooms[code]);

      // Build the room object
      rooms[code] = {
        topic,
        createdAt: Date.now(),
        opinions: [],
      };
      saveRooms(rooms);

      enterRoom(code, name);
    });

    // JOIN ROOM
    document.getElementById('btn-join').addEventListener('click', () => {
      const code = document.getElementById('input-join-code').value.trim().toUpperCase();
      const name = document.getElementById('input-join-name').value.trim();

      if (!code) { alert('Please enter a room code.'); return; }

      const rooms = loadRooms();
      if (!rooms[code]) { alert('Room not found. Check the code and try again.'); return; }

      enterRoom(code, name || 'Anonymous');
    });

    // POST OPINION
    document.getElementById('btn-post').addEventListener('click', () => {
      const text   = document.getElementById('input-opinion').value.trim();
      const isAnon = document.getElementById('toggle-anon').checked;

      if (!text) { alert('Write something first!'); return; }

      const rooms = loadRooms();
      const room  = rooms[session.code];

      // Push the new opinion into the array
      room.opinions.push({
        author:   isAnon ? 'Anonymous' : session.name,
        isAnon,
        text,
        postedAt: Date.now(),
      });

      saveRooms(rooms);

      // Clear the textarea and re-render
      document.getElementById('input-opinion').value = '';
      renderOpinions();
    });

    // ANONYMOUS TOGGLE — update the label live
    document.getElementById('toggle-anon').addEventListener('change', function() {
      const label = document.getElementById('posting-as-name');
      label.textContent = this.checked ? 'Anonymous' : session.name;
    });

    // COPY LINK
    document.getElementById('room-code-display').addEventListener('click', () => {
      const link = `${location.origin}${location.pathname}#JOIN=${session.code}`;
      navigator.clipboard.writeText(link).then(() => showToast('Link copied!'));
    });

    // SAVE AS PDF
    document.getElementById('btn-pdf').addEventListener('click', () => {
      window.print(); // triggers our @media print CSS
    });

    // LEAVE ROOM
    document.getElementById('btn-leave').addEventListener('click', () => {
      session.code = null;
      session.name = null;
      window.location.hash = '';
      showScreen('screen-home');
    });

    // ═══════════════════════════════════════════════════════
    // DEEP LINK — if URL has #JOIN=CODE, auto-open join form
    // This is how the shareable link works.
    // ═══════════════════════════════════════════════════════

    function checkDeepLink() {
      const hash = window.location.hash; // e.g. "#JOIN=A3F9K2"
      const match = hash.match(/^#JOIN=([A-Z0-9]{6})$/);
      if (match) {
        const code = match[1];
        const rooms = loadRooms();
        if (rooms[code]) {
          // Pre-fill the join code input and scroll down to it
          document.getElementById('input-join-code').value = code;
          document.getElementById('input-join-name').focus();
        }
      }
    }

    // ═══════════════════════════════════════════════════════
    // INIT — runs on page load
    // ═══════════════════════════════════════════════════════

    purgeExpiredRooms(); // clean up old rooms first
    checkDeepLink();     // handle shareable links
