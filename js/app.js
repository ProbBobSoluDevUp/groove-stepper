'use strict';
// Wires the page together: Edit and Practice, stepping through notes, the
// current-bar card, the full score, keyboard and touch controls, saving the tab.

/* ---------- app ---------- */
const $ = id => document.getElementById(id);
const input = $('tab'), sheet = $('sheet'), focusEl = $('focus');
const editView = $('editView'), practiceView = $('practiceView');
const STORE_KEY = 'groove-stepper-tab';
const SCORE_KEY = 'groove-stepper-score';
let song = null, cur = 0, mode = 'edit';
let lastWidth = 0, focusBar = -1, focusWidth = 0;
let parsedText = null, baseMeta = '', scoreOpen = false;

const ICON_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICON_WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.5"/></svg>';
const ICON_BAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>';

/* ---------- the kit and the "now" row ---------- */

function setKitCue(col){
  const upcoming = new Set((col || []).map(hit => hit.inst));
  Object.entries(kitEls).forEach(([inst, el]) => el.classList.toggle('cue', upcoming.has(inst)));
}

// col: the drums hit now. cueCol: the drums one subdivision ahead.
function setKit(col, cueCol){
  Object.values(kitEls).forEach(el => el.classList.remove('on', 'accent', 'ghost', 'open'));
  void kitSvg.getBoundingClientRect();
  (col || []).forEach(h => {
    const el = kitEls[h.inst];
    el.classList.add('on');
    if (h.accent) el.classList.add('accent');
    if (h.ghost) el.classList.add('ghost');
    if (h.open) el.classList.add('open');
  });
  setKitCue(cueCol);
}

function nextHitAfter(k){
  for (let j = k + 1; j < song.flat.length; j++){
    const {mi, s} = song.flat[j];
    const c = song.measures[mi].cols[s];
    if (c.length) return c;
  }
  return null;
}

const names = col => col.map(h => INST[h.inst].name).join(' + ');

function describe(col){
  if (!col.length) return 'Rest';
  return col.map(h => {
    const tags = [h.open && 'open', h.accent && 'accent', h.ghost && 'ghost'].filter(Boolean);
    return INST[h.inst].name + (tags.length ? ` (${tags.join(', ')})` : '');
  }).join(' + ');
}

// Beat dots: n dots, dot i lit, pulse on the start of a beat.
const beatsEl = $('beats');
function setBeats(n, i, pulse){
  if (beatsEl.childElementCount !== n) beatsEl.innerHTML = '<i></i>'.repeat(n);
  [...beatsEl.children].forEach((d, j) => d.classList.toggle('on', j === i));
  const d = beatsEl.children[i];
  if (pulse && d){ d.classList.remove('pulse'); void d.offsetWidth; d.classList.add('pulse'); }
}

/* ---------- moving to a note ---------- */

// opts comes from the player: which repeat pass this is, and the next hit in play order.
function go(k, opts){
  if (!song || !song.flat.length) return;
  cur = Math.max(0, Math.min(song.flat.length - 1, k));
  const {mi, s} = song.flat[cur];
  const m = song.measures[mi], col = m.cols[s];

  if (mi !== focusBar) drawFocus();
  document.querySelectorAll('.sheetview .cur').forEach(e => e.classList.remove('cur'));
  document.querySelectorAll(`.sheetview [data-k="${cur}"]`).forEach(e => e.classList.add('cur'));
  if (scoreOpen){
    const colEl = sheet.querySelector(`.col[data-k="${cur}"]`);
    if (colEl) keepVisible(colEl);
  }

  const nextCol = opts ? opts.nextCol : nextHitAfter(cur);
  let cueCol = opts?.cueCol;
  if (!opts){
    let nextStep = cur + 1;
    if (Loop.on && Loop.sel){
      const [start, end] = loopRange();
      if (nextStep === end) nextStep = start;
    }
    const step = song.flat[nextStep];
    if (step) cueCol = song.measures[step.mi].cols[step.s];
  }
  setKit(col, cueCol);
  $('nowCount').textContent = m.counts[s];
  $('nowHits').textContent = describe(col);
  $('nowNext').textContent = nextCol ? `Next: ${names(nextCol)}` : '';
  $('nowWhere').textContent = `Bar ${mi + 1} · beat ${Math.floor(s / m.g.S) + 1}`;
  setBeats(m.g.odd ? 1 : m.g.G, Math.floor(s / m.g.S), !!opts && s % m.g.S === 0);
  $('nowLabel').hidden = Loop.on;
  $('loopPill').hidden = !Loop.on;
  if (Loop.on) $('loopPillText').textContent = barsText(Loop.sel);

  $('barLabel').textContent = `Bar ${mi + 1} of ${song.measures.length}` + (m.secName ? ` · ${m.secName}` : '');
  $('upNext').textContent = upNextText(mi, opts);
  updateProgress();
  $('prev').disabled = cur === 0;
  $('next').disabled = cur === song.flat.length - 1;
}

function upNextText(mi, opts){
  const ms = song.measures;
  if (Loop.on && Loop.sel){
    const {from, to} = Loop.sel;
    if (from === to) return `Looping bar ${from + 1}`;
    return mi >= to || mi < from ? `Up next: back to bar ${from + 1}` : `Up next: bar ${mi + 2}`;
  }
  if (opts && opts.passes > 1 && opts.pass < opts.passes && ms[mi].repeat){
    let start = mi;
    while (start > 0 && !ms[start].sysStart) start--;
    return `Up next: back to bar ${start + 1}, repeat ${opts.pass + 1} of ${opts.passes}`;
  }
  if (mi >= ms.length - 1) return 'Last bar';
  const next = ms[mi + 1];
  return `Up next: bar ${mi + 2}` + (next.section ? ` · ${next.section}` : '');
}

const clock = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// The progress line, "Step 5 of 80", and the time (or which bars are looping).
function updateProgress(){
  const n = song.flat.length, c = Math.min(cur, n - 1);
  $('progFill').style.width = ((c + 1) / n * 100) + '%';
  $('posMain').textContent = `Step ${c + 1} of ${n}`;
  const seg = $('loopSeg'), t = $('posTime');
  if (Loop.on && Loop.sel){
    const a = song.offsets[Loop.sel.from], b = song.offsets[Loop.sel.to] + song.measures[Loop.sel.to].steps;
    seg.hidden = false;
    seg.style.left = (a / n * 100) + '%';
    seg.style.width = ((b - a) / n * 100) + '%';
    t.textContent = `Looping ${barsText(Loop.sel).toLowerCase()}`;
    t.classList.add('looping');
  } else {
    seg.hidden = true;
    const p = (Player.pos >= 0 && song.seq[Player.pos] && song.seq[Player.pos].k === c) ? Player.pos : song.firstPos[c];
    const at = p >= 0 ? song.seqStart[p] : 0;
    t.textContent = `${clock(at / speed)} / ${clock(song.totalSec / speed)}`;
    t.classList.remove('looping');
  }
}

function updateMeta(){
  if (!song){ $('songMeta').textContent = ''; return; }
  $('songMeta').textContent = Player.playing && speed < 1
    ? `Playing at ${Math.round(speed * 100)}% · ${Math.round((song.tempo || DEFAULT_BPM) * speed)} BPM`
    : baseMeta;
}

function jumpBar(dir){
  if (!song) return;
  const {mi, s} = song.flat[cur];
  let target = mi + dir;
  if (dir < 0 && s > 0) target = mi;
  target = Math.max(0, Math.min(song.measures.length - 1, target));
  go(song.offsets[target]);
}

// Moving by hand pauses playback first, so you never lose your place.
// With sound on, you also hear the step you land on.
function stepTo(k){ pausePlayback(); go(k); audition(); }
function barJump(dir){ pausePlayback(); jumpBar(dir); audition(); }

/* ---------- the current bar and the full score ---------- */

function drawFocus(){
  if (!song) return;
  const mi = song.flat[cur].mi;
  const w = Math.max(260, focusEl.clientWidth - 4);
  focusEl.innerHTML = renderRow(song, [mi], 1, w, false, true);
  focusBar = mi;
  focusWidth = focusEl.clientWidth;
  paintLoop();
}

// Keeps the current row at the top of the score box, like turning a page.
function keepVisible(el){
  const r = el.getBoundingClientRect(), c = sheet.getBoundingClientRect();
  const row = el.closest('svg.row');
  if (row){
    const dy = row.getBoundingClientRect().top - c.top - 4;
    if (Math.abs(dy) > 1) sheet.scrollTop += dy;
  }
  if (r.left < c.left + 4) sheet.scrollLeft += r.left - c.left - 40;
  else if (r.right > c.right - 4) sheet.scrollLeft += r.right - c.right + 40;
}

function drawSheet(){
  if (!song) return;
  const avail = Math.max(300, sheet.clientWidth - 8);
  lastWidth = sheet.clientWidth;
  const rows = layout(song, avail);
  sheet.innerHTML = rows.map((row, ri) => renderRow(song, row, ri, avail, ri === rows.length - 1)).join('');
  // empty space after the last row so every row can scroll up to the top of the box
  if (rows.length > 1){
    const tail = document.createElement('div');
    tail.className = 'tail';
    tail.style.height = Math.max(0, Math.round((parseFloat(getComputedStyle(sheet).maxHeight) || 360) - ROW_H - 16)) + 'px';
    sheet.appendChild(tail);
  }
  paintLoop();
}

function setScore(open, remember){
  scoreOpen = open;
  $('scoreCard').hidden = !open;
  $('scoreToggle').setAttribute('aria-expanded', String(open));
  $('scoreToggleText').textContent = open ? 'Hide score' : 'Full score';
  if (remember) try { localStorage.setItem(SCORE_KEY, open ? '1' : '0'); } catch (_) {}
  if (open && song && mode === 'practice'){
    drawSheet();
    go(cur);
    if (remember) $('scoreCard').scrollIntoView({block: 'nearest', behavior: 'smooth'});
  }
}
$('scoreToggle').addEventListener('click', () => setScore(!scoreOpen, true));

/* ---------- tapping, clicking and holding notes ---------- */
// Tap or click a note to jump there. Shift + click picks bars to loop.
// On a phone: press and hold a note to loop its bar, then tap another bar
// to loop everything between.
let hold = null, suppressClick = false, pickMode = false, pickTimer = 0, toastTimer = 0;

const barOf = t => t.dataset.mi != null ? +t.dataset.mi : song.flat[+t.dataset.k].mi;

function toast(msg){
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

function startBarPick(mi){
  setLoopBars(mi, mi);
  pickMode = true;
  clearTimeout(pickTimer);
  pickTimer = setTimeout(endPick, 8000);
  try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
  toast(`Looping bar ${mi + 1}. Tap another bar to loop everything between.`);
}

function endPick(){ pickMode = false; clearTimeout(pickTimer); }

function cancelHold(){ if (hold){ clearTimeout(hold.timer); hold = null; } }

[focusEl, sheet].forEach(view => {
  view.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (!song || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const t = e.target.closest('[data-k],[data-mi]');
    if (!t) return;
    cancelHold();
    hold = {x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      hold = null;
      suppressClick = true;
      startBarPick(barOf(t));
    }, 450)};
  });
  view.addEventListener('pointermove', e => {
    if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancelHold();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => view.addEventListener(type, cancelHold));
  view.addEventListener('contextmenu', e => { if (e.target.closest('[data-k],[data-mi]')) e.preventDefault(); });
  view.addEventListener('click', e => {
    if (!song) return;
    if (suppressClick){ suppressClick = false; return; }
    const t = e.target.closest('[data-k],[data-mi]');
    if (!t) return;
    const mi = barOf(t);
    if (e.shiftKey){ chooseBars(mi); return; }
    if (pickMode){
      chooseBars(mi);
      endPick();
      toast(`Looping ${barsText(Loop.sel).toLowerCase()}.`);
      return;
    }
    stepTo(t.dataset.k != null ? +t.dataset.k : song.offsets[mi]);
  });
});

/* ---------- reading the tab ---------- */

function showStatus(p){
  const st = $('status');
  if (!input.value.trim()){
    st.className = 'status';
    st.textContent = 'Paste a tab, or load the example.';
    return;
  }
  if (!p.measures.length){
    st.className = 'status bad';
    st.innerHTML = `${ICON_BAD}<span>No drum lines found. Each drum line starts with a name and a bar line, like <code>HH|x-x-x-x-|</code></span>`;
    return;
  }
  const n = p.measures.length, bars = `${n} bar${n === 1 ? '' : 's'}`;
  if (!p.warnings.length){
    st.className = 'status ok';
    st.innerHTML = `${ICON_OK}<span>Read ${bars} with no problems.</span>`;
  } else {
    st.className = 'status warn';
    st.innerHTML = `${ICON_WARN}<div><span>Read ${bars}. Worth a look:</span><ul>${p.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
  }
}

// Check the tab as you type, so problems show up before you press Start practice.
let statusTimer = 0;
function checkSoon(){
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    const p = parseTab(input.value);
    if (p.measures.length) prepare(p);
    showStatus(p);
  }, 200);
}

function run(){
  const parsed = parseTab(input.value);
  parsedText = input.value;
  if (!parsed.measures.length){ showStatus(parsed); return false; }
  prepare(parsed);
  let section = null;
  parsed.measures.forEach(m => { if (m.section) section = m.section; m.secName = section; });
  song = parsed;
  cur = 0;
  focusBar = -1;
  playerLoad(song);
  const bars = song.measures.length;
  $('songTitle').textContent = song.title || 'Untitled groove';
  baseMeta = [song.tempo ? `${song.tempo} BPM` : null, `${song.time.showNum}/${song.time.showDen}`, `${bars} bar${bars === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
  updateMeta();
  $('scoreMeta').textContent = `${bars} bar${bars === 1 ? '' : 's'}`;
  showStatus(song);
  if (scoreOpen && mode === 'practice'){ drawSheet(); sheet.scrollTop = 0; sheet.scrollLeft = 0; }
  go(0);
  return true;
}

/* ---------- Edit and Practice ---------- */

function setMode(m){
  if (m === 'practice' && !song) m = 'edit';
  mode = m;
  $('app').dataset.mode = m;
  editView.hidden = m !== 'edit';
  practiceView.hidden = m !== 'practice';
  $('modeEdit').setAttribute('aria-pressed', String(m === 'edit'));
  $('modePractice').setAttribute('aria-pressed', String(m === 'practice'));
  if (m === 'edit'){ pausePlayback(); endPick(); }
  else {
    focusBar = -1;
    if (scoreOpen){ drawSheet(); sheet.scrollTop = 0; }
    go(cur);
  }
  applyWake();
  window.scrollTo(0, 0);
}

// Read the tab again if it changed, then go to Practice.
function startPractice(){
  if (!song || input.value !== parsedText){
    if (!run()){ setMode('edit'); return; }
  }
  setMode('practice');
}

$('modeEdit').addEventListener('click', () => setMode('edit'));
$('modePractice').addEventListener('click', startPractice);
$('start').addEventListener('click', startPractice);
$('prev').addEventListener('click', e => e.shiftKey ? barJump(-1) : stepTo(cur - 1));
$('next').addEventListener('click', e => e.shiftKey ? barJump(1) : stepTo(cur + 1));

function save(){ try { localStorage.setItem(STORE_KEY, input.value); } catch (_) {} }

// Clear empties the box; pressing it again right away puts the text back.
let undoText = null;
function setClearLabel(){ $('clearTab').textContent = undoText != null ? 'Undo clear' : 'Clear'; }
$('clearTab').addEventListener('click', () => {
  if (undoText != null){ input.value = undoText; undoText = null; }
  else if (input.value){ undoText = input.value; input.value = ''; }
  setClearLabel(); save(); checkSoon(); input.focus();
});
$('loadExample').addEventListener('click', () => {
  input.value = EXAMPLE; undoText = null;
  setClearLabel(); save(); checkSoon();
});
input.addEventListener('input', () => {
  if (undoText != null){ undoText = null; setClearLabel(); }
  save(); checkSoon();
});

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  if (e.target === input){
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); input.blur(); startPractice(); }
    return;
  }
  if (optionsDlg.open) return;   // the options panel handles its own keys (Esc closes it)
  if (mode !== 'practice' || !song) return;
  const t = e.target, tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return;
  if (e.key === ' '){ e.preventDefault(); if (!e.repeat) togglePlayback(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight'){ e.preventDefault(); e.shiftKey ? barJump(1) : stepTo(cur + 1); }
  else if (e.key === 'ArrowLeft'){ e.preventDefault(); e.shiftKey ? barJump(-1) : stepTo(cur - 1); }
  else if (e.key === 'Home'){ e.preventDefault(); stepTo(0); }
  else if (e.key === 'End'){ e.preventDefault(); stepTo(song.flat.length - 1); }
  else if (e.key === '+' || e.key === '='){ e.preventDefault(); nudgeSpeed(5); }
  else if (e.key === '-' || e.key === '_'){ e.preventDefault(); nudgeSpeed(-5); }
  else if (e.key === 'l' || e.key === 'L'){ e.preventDefault(); toggleLoop(); }
  else if (e.key === 'm' || e.key === 'M'){ e.preventDefault(); toggleSound(); }
  else if (e.key === 'Escape'){ if (pickMode) endPick(); else clearLoop(); }
});
// Stop Space from also clicking whichever button has focus.
document.addEventListener('keyup', e => {
  if (e.key === ' ' && e.target.tagName === 'BUTTON' && mode === 'practice') e.preventDefault();
});

/* ---------- redraw when the width changes ---------- */
let rz = 0;
const ro = new ResizeObserver(() => {
  cancelAnimationFrame(rz);
  rz = requestAnimationFrame(() => {
    if (!song || mode !== 'practice') return;
    let changed = false;
    if (Math.abs(focusEl.clientWidth - focusWidth) > 4){ focusBar = -1; changed = true; }
    if (scoreOpen && Math.abs(sheet.clientWidth - lastWidth) > 4){ drawSheet(); changed = true; }
    if (changed) go(cur);
  });
});
ro.observe(focusEl);
ro.observe(sheet);

/* ---------- start up ---------- */
(() => {
  let saved = null, savedScore = null;
  try { saved = localStorage.getItem(STORE_KEY); savedScore = localStorage.getItem(SCORE_KEY); } catch (_) {}
  const returning = !!(saved && saved.trim());
  input.value = returning ? saved : EXAMPLE;
  input.placeholder = 'HH|x-x-x-x-x-x-x-x-|\nSD|----o-------o---|\nBD|o-------o-------|';
  $('help').open = !returning;   // show the cheat sheet on a first visit
  setScore(savedScore != null ? savedScore === '1' : window.innerWidth >= 900, false);
  const ok = run();
  setMode(ok ? 'practice' : 'edit');
})();
