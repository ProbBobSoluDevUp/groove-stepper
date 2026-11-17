'use strict';
// The Practice options panel (loop bars, speed, switches) and keeping the screen awake.

/* ---------- options panel ---------- */
const optionsDlg = document.getElementById('options');
const WAKE_KEY = 'groove-stepper-wake';

function openOptions(){
  updateLoopButton();
  if (typeof optionsDlg.showModal === 'function') optionsDlg.showModal();
  else optionsDlg.setAttribute('open', '');
}

function closeOptions(){
  if (typeof optionsDlg.close === 'function') optionsDlg.close();
  else optionsDlg.removeAttribute('open');
}

document.getElementById('speedChip').addEventListener('click', openOptions);
document.getElementById('closeOptions').addEventListener('click', closeOptions);
// A tap on the dimmed area outside the panel closes it.
optionsDlg.addEventListener('click', e => {
  const r = optionsDlg.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) closeOptions();
});

// The −/+ buttons move the first or last bar of the loop, and turn looping on.
function nudgeLoop(end, delta){
  if (!song) return;
  const here = song.flat[cur].mi;
  const from = Loop.sel ? Loop.sel.from : here, to = Loop.sel ? Loop.sel.to : here;
  if (end === 'from') setLoopBars(Math.min(to, from + delta), to);
  else setLoopBars(from, Math.max(from, to + delta));
}
document.getElementById('fromDown').addEventListener('click', () => nudgeLoop('from', -1));
document.getElementById('fromUp').addEventListener('click', () => nudgeLoop('from', 1));
document.getElementById('toDown').addEventListener('click', () => nudgeLoop('to', -1));
document.getElementById('toUp').addEventListener('click', () => nudgeLoop('to', 1));
document.getElementById('loopThisBar').addEventListener('click', () => {
  if (!song) return;
  const b = song.flat[cur].mi;
  setLoopBars(b, b);
});
document.getElementById('clearLoopBtn').addEventListener('click', () => clearLoop());

/* ---------- keep the screen on ---------- */
// While you're in Practice, ask the browser not to dim or lock the screen.
// Browsers that can't do this simply ignore it.
const wakeSwitch = document.getElementById('wakeSwitch');
const canWake = 'wakeLock' in navigator;
let wakeOn = true, wakeLock = null;

async function applyWake(){
  const want = canWake && wakeOn && mode === 'practice' && document.visibilityState === 'visible';
  if (want && !wakeLock){
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (_) { wakeLock = null; }
  } else if (!want && wakeLock){
    const lock = wakeLock;
    wakeLock = null;
    try { await lock.release(); } catch (_) {}
  }
}

// quiet: used at startup, before app.js has set the mode
function setWake(on, quiet){
  wakeOn = on;
  wakeSwitch.setAttribute('aria-checked', String(on && canWake));
  if (quiet) return;
  try { localStorage.setItem(WAKE_KEY, on ? '1' : '0'); } catch (_) {}
  applyWake();
}

wakeSwitch.addEventListener('click', () => setWake(!wakeOn));
document.addEventListener('visibilitychange', () => applyWake());

(() => {
  if (!canWake){
    wakeSwitch.disabled = true;
    document.getElementById('wakeSub').textContent = "This browser can't keep the screen on";
  }
  let saved = null;
  try { saved = localStorage.getItem(WAKE_KEY); } catch (_) {}
  setWake(saved !== '0', true);
})();
