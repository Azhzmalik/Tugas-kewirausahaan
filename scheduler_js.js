/* ============================================================
   StudyWork Scheduler — app.js
   ============================================================ */

// ── State ──────────────────────────────────────────────────
let tasks = [];          // all tasks
let schedule = [];       // sorted + merged schedule
let currentIdx = -1;     // index in schedule of active task
let countdown = null;    // setInterval id
let remainSec = 0;       // seconds left on current task
let totalSec = 0;        // circumference reference for ring
let pendingNext = null;  // task staged for recommendation modal
let activeFilter = 'all';

// ── Utility ────────────────────────────────────────────────
const $ = id => document.getElementById(id);

function timeToMin(t) {           // "08:30" → 510
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}
function minToLabel(m) {          // 510 → "08:30"
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${String(h).padStart(2,'0')}:${String(mm).padStart(2,'0')}`;
}
function durLabel(min) {
  if (min <= 0) return '0 menit';
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} jam ${m} menit` : `${m} menit`;
}
function secToDisplay(s) {
  const m = Math.floor(s / 60), ss = s % 60;
  return `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;
}
function uid() { return '_' + Math.random().toString(36).slice(2,9); }

// ── Tab Switch ─────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
  $('formWork').classList.toggle('hidden', tab !== 'work');
  $('formCourse').classList.toggle('hidden', tab !== 'course');
}

// ── Add Task ───────────────────────────────────────────────
function addTask(type) {
  const name     = $(type === 'work' ? 'workName'     : 'courseName').value.trim();
  const start    = $(type === 'work' ? 'workStart'    : 'courseStart').value;
  const end      = $(type === 'work' ? 'workEnd'      : 'courseEnd').value;
  const priority = $(type === 'work' ? 'workPriority' : 'coursePriority').value;

  if (!name)  { alert('Masukkan nama task.'); return; }
  if (!start || !end) { alert('Masukkan jam mulai & selesai.'); return; }
  if (timeToMin(end) <= timeToMin(start)) {
    alert('Jam selesai harus lebih dari jam mulai.'); return;
  }

  const task = { id: uid(), type, name, start, end, priority,
                 dur: timeToMin(end) - timeToMin(start),
                 status: 'pending' };
  tasks.push(task);

  // clear inputs
  $(type === 'work' ? 'workName'  : 'courseName').value  = '';
  $(type === 'work' ? 'workStart' : 'courseStart').value = '';
  $(type === 'work' ? 'workEnd'   : 'courseEnd').value   = '';

  renderSidebar();
  renderMonitor();
  updateEstimation();
}

// ── Delete Task ─────────────────────────────────────────────
function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  renderSidebar();
  renderMonitor();
  updateEstimation();
}

// ── Sidebar Preview ─────────────────────────────────────────
function renderSidebar() {
  const work   = tasks.filter(t => t.type === 'work');
  const course = tasks.filter(t => t.type === 'course');
  $('workCount').textContent   = work.length;
  $('courseCount').textContent = course.length;

  function li(t) {
    const el = document.createElement('li');
    el.className = 'mini-item';
    el.innerHTML = `
      <span class="mini-item-name">${t.name}</span>
      <span class="mini-item-time">${t.start}–${t.end}</span>
      <button class="mini-delete" onclick="deleteTask('${t.id}')">✕</button>`;
    return el;
  }

  const wl = $('workList');   wl.innerHTML = '';
  const cl = $('courseList'); cl.innerHTML = '';
  if (!work.length)   wl.innerHTML   = '<li style="color:var(--muted);font-size:.78rem;padding:6px 0">Belum ada</li>';
  if (!course.length) cl.innerHTML   = '<li style="color:var(--muted);font-size:.78rem;padding:6px 0">Belum ada</li>';
  work.forEach(t   => wl.appendChild(li(t)));
  course.forEach(t => cl.appendChild(li(t)));
}

// ── Monitor Table ───────────────────────────────────────────
function renderMonitor() {
  const body = $('monitorBody');
  const prio = { high: 3, medium: 2, low: 1 };

  // build display list (sorted by start time, then priority)
  const list = [...tasks]
    .filter(t => activeFilter === 'all' || t.type === activeFilter)
    .sort((a, b) => timeToMin(a.start) - timeToMin(b.start)
                 || prio[b.priority] - prio[a.priority]);

  if (!list.length) {
    body.innerHTML = '<tr class="empty-row"><td colspan="8">Belum ada task. Tambahkan task di sidebar kiri.</td></tr>';
    return;
  }

  const prioLabel = { high: '🔴 Tinggi', medium: '🟡 Sedang', low: '🟢 Rendah' };

  body.innerHTML = list.map((t, i) => {
    const rowCls = t.status === 'done'    ? 'row-done'
                 : t.status === 'active'  ? 'row-active' : '';
    const stBadge = { pending:'pending', active:'active', done:'done', skipped:'skipped' }[t.status] || 'pending';
    const stLabel = { pending:'Menunggu', active:'Aktif ▶', done:'Selesai ✓', skipped:'Dilewati ↷' }[t.status];
    return `
    <tr class="${rowCls}" data-id="${t.id}">
      <td>${i+1}</td>
      <td><span class="chip ${t.type}">${t.type === 'work' ? '💼 Work' : '📚 Course'}</span></td>
      <td><strong>${t.name}</strong></td>
      <td>${t.start} – ${t.end}</td>
      <td>${durLabel(t.dur)}</td>
      <td><div class="prio"><div class="prio-dot ${t.priority}"></div>${prioLabel[t.priority]}</div></td>
      <td><span class="status-badge ${stBadge}">${stLabel}</span></td>
      <td>${t.status === 'pending' || t.status === 'skipped'
        ? `<button class="btn-tbl" onclick="deleteTask('${t.id}')">🗑</button>`
        : '—'}</td>
    </tr>`;
  }).join('');
}

// ── Filter Monitor ──────────────────────────────────────────
function filterMonitor(f, btn) {
  activeFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderMonitor();
}

// ── Estimation ──────────────────────────────────────────────
function updateEstimation() {
  const mins = tasks
    .filter(t => t.status !== 'done')
    .reduce((s, t) => s + t.dur, 0);
  $('totalEstimation').textContent = durLabel(mins);
}

// ── Build Schedule ──────────────────────────────────────────
function buildSchedule() {
  const prio = { high: 3, medium: 2, low: 1 };
  return [...tasks]
    .filter(t => t.status === 'pending')
    .sort((a, b) => timeToMin(a.start) - timeToMin(b.start)
                 || prio[b.priority] - prio[a.priority]);
}

// ── Start Schedule ──────────────────────────────────────────
function startSchedule() {
  schedule = buildSchedule();
  if (!schedule.length) { alert('Tidak ada task yang tersedia. Tambahkan dulu!'); return; }
  currentIdx = 0;
  activateTask(schedule[0]);
}

// ── Activate a Task ─────────────────────────────────────────
function activateTask(task) {
  // Update state
  task.status = 'active';
  renderMonitor();

  // Update header display
  $('activeType').textContent      = task.type === 'work' ? '💼 WORK' : '📚 COURSE';
  $('activeName').textContent      = task.name;
  $('activeTimeRange').textContent = `${task.start} – ${task.end}`;
  $('countdownSub').textContent    = 'tersisa';

  // Ring color
  $('ringProgress').style.stroke = task.type === 'work' ? '#3b82f6' : '#8b5cf6';

  // Controls
  $('btnDone').disabled  = false;
  $('btnSkip').disabled  = false;
  $('btnStart').disabled = true;

  // Start countdown
  clearInterval(countdown);
  remainSec = task.dur * 60;
  totalSec  = remainSec;
  tickCountdown();
  countdown = setInterval(tickCountdown, 1000);
}

// ── Countdown Tick ──────────────────────────────────────────
function tickCountdown() {
  $('countdownDisplay').textContent = secToDisplay(remainSec);

  // Ring progress
  const ratio  = remainSec / totalSec;
  const circum = 2 * Math.PI * 88; // r=88 → ~553
  $('ringProgress').style.strokeDashoffset = circum * (1 - ratio);

  if (remainSec <= 0) {
    clearInterval(countdown);
    playAlarm();
    onTaskTimeUp();
    return;
  }
  remainSec--;
}

// ── Time's Up ───────────────────────────────────────────────
function onTaskTimeUp() {
  const cur = schedule[currentIdx];
  $('countdownSub').textContent = 'waktu habis!';
  cur.status = 'done';
  updateEstimation();
  renderMonitor();
  suggestNext();
}

// ── Mark Done (manual) ─────────────────────────────────────
function markDone() {
  clearInterval(countdown);
  stopAlarm();
  const cur = schedule[currentIdx];
  cur.status = 'done';
  updateEstimation();
  renderMonitor();
  $('countdownSub').textContent = 'selesai!';
  suggestNext();
}

// ── Skip Task ───────────────────────────────────────────────
function skipTask() {
  clearInterval(countdown);
  stopAlarm();
  const cur = schedule[currentIdx];
  cur.status = 'skipped';
  renderMonitor();
  goToNext();
}

// ── Suggest Next ────────────────────────────────────────────
function suggestNext() {
  const remaining = schedule.slice(currentIdx + 1).filter(t => t.status === 'pending');
  if (!remaining.length) {
    showAllDone();
    return;
  }
  pendingNext = remaining[0];
  const card = $('recTaskCard');
  card.innerHTML = `
    <div class="chip ${pendingNext.type}" style="margin-bottom:10px">
      ${pendingNext.type === 'work' ? '💼 Work' : '📚 Course'}
    </div>
    <div class="rec-task-name">${pendingNext.name}</div>
    <div class="rec-task-meta">
      <span>🕐 ${pendingNext.start} – ${pendingNext.end}</span>
      <span>⏱ ${durLabel(pendingNext.dur)}</span>
    </div>`;
  $('recTitle').textContent   = '✅ Task Selesai!';
  $('recMessage').textContent = 'Task berikutnya yang direkomendasikan:';
  $('recModal').classList.remove('hidden');
}

function acceptRecommendation() {
  closeModal();
  if (!pendingNext) return;
  currentIdx = schedule.indexOf(pendingNext);
  stopAlarm();
  activateTask(pendingNext);
  pendingNext = null;
}

function closeModal() {
  $('recModal').classList.add('hidden');
  stopAlarm();
  // If user closes without accepting, update UI to idle
  const cur = schedule[currentIdx];
  if (cur && cur.status === 'done') {
    $('btnDone').disabled  = true;
    $('btnSkip').disabled  = true;
    $('btnStart').disabled = false;
    $('activeName').textContent = 'Task Selesai — Tekan ▶ untuk lanjut';
  }
}

function goToNext() {
  const next = schedule.slice(currentIdx + 1).find(t => t.status === 'pending');
  if (!next) { showAllDone(); return; }
  currentIdx = schedule.indexOf(next);
  activateTask(next);
}

function showAllDone() {
  clearInterval(countdown);
  stopAlarm();
  $('activeName').textContent      = '🎉 Semua Task Selesai!';
  $('activeType').textContent      = 'SELESAI';
  $('activeTimeRange').textContent = '—';
  $('countdownDisplay').textContent = '00:00';
  $('countdownSub').textContent    = 'semua task selesai';
  $('btnDone').disabled  = true;
  $('btnSkip').disabled  = true;
  $('btnStart').disabled = false;
  $('ringProgress').style.strokeDashoffset = 0;
}

// ── Alarm ───────────────────────────────────────────────────
function playAlarm() {
  // Web Audio API beep as fallback (works without external file)
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    function beep(freq, start, dur) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.3, ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      o.start(ctx.currentTime + start);
      o.stop(ctx.currentTime + start + dur + 0.05);
    }
    [0, 0.35, 0.7, 1.05].forEach(t => beep(880, t, 0.28));
    window._alarmCtx = ctx;
    // Repeat every 3s
    window._alarmInterval = setInterval(() => {
      [0, 0.35, 0.7, 1.05].forEach(t => beep(880, t, 0.28));
    }, 3000);
  } catch(e) {}
}

function stopAlarm() {
  clearInterval(window._alarmInterval);
  try { if (window._alarmCtx) window._alarmCtx.close(); } catch(e) {}
}

// ── Init ────────────────────────────────────────────────────
renderSidebar();
renderMonitor();
updateEstimation();
