// Input terpadu: keyboard + analog virtual (kiri) + tombol MASUK / LOMPAT (kanan) + tombol UI.
// Tidak ada lagi tombol toggle mode: mode gelap dimasuki lewat pintu di pojok kanan bawah.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput({ onMute, onReset, onRetry, onGesture, isMuted }) {
  const mk = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); const e = d.firstChild; document.body.appendChild(e); return e; };
  const mute = mk('<button class="limbo-mute" type="button" aria-label="Suara">♪</button>');
  const hud = mk('<div class="limbo-hud" aria-live="polite"></div>');
  const reset = mk('<button class="limbo-reset" type="button">RAPIKAN TEKS</button>');
  reset.addEventListener('click', () => onReset && onReset());
  const retry = mk('<button class="limbo-retry" type="button">ULANGI TEKA-TEKI</button>');   // hanya tampil di mode atmosfer (CSS)
  retry.addEventListener('click', () => onRetry && onRetry());
  mute.addEventListener('click', () => { onMute(); mute.classList.toggle('off', isMuted()); });
  mute.classList.toggle('off', isMuted());

  const keys = { l: 0, r: 0, u: 0, d: 0, run: 0, grab: 0 }; let grabBtn = false; const stick = { x: 0, y: 0 };
  let jumpHeld = false, jumpE = false, relE = false, upE = false, actE = false;
  const KEYMAP = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', ShiftLeft: 'run', ShiftRight: 'run', KeyF: 'grab', ControlLeft: 'grab', ControlRight: 'grab' };
  const pressJump = () => { if (!jumpHeld) jumpE = true; jumpHeld = true; };
  const releaseJump = () => { if (jumpHeld) relE = true; jumpHeld = false; };

  function onKey(e, down) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    const c = e.code, k = KEYMAP[c];
    if (k) { e.preventDefault(); if (down && !keys[k] && k === 'u') upE = true; if (!down && keys[k] && k === 'u') relE = true; keys[k] = down ? 1 : 0; }
    else if (c === 'Space') { e.preventDefault(); down ? pressJump() : releaseJump(); }
    else if (down && !e.repeat && c === 'KeyR') { onReset && onReset(); }
    else if (down && !e.repeat && c === 'KeyT') { onRetry && onRetry(); }
    else if (down && !e.repeat && (c === 'Enter' || c === 'NumpadEnter' || c === 'KeyE')) { e.preventDefault(); actE = true; }
    else return;
    if (down) onGesture();
  }
  window.addEventListener('keydown', e => onKey(e, true));
  window.addEventListener('keyup', e => onKey(e, false));
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = 0; releaseJump(); });
  window.addEventListener('pointerdown', () => onGesture(), { once: true });

  let enterBtn = null;
  {                                           // kontrol sentuh (tampil hanya di layar sentuh, lihat CSS)
    const pad = mk(`<div class="limbo-pad">
      <div class="lp-stick"><div class="lp-knob"></div></div>
      <div class="lp-btns"><button class="lp-b lp-grab" type="button">PEGANG</button><button class="lp-b lp-enter" type="button">MASUK</button><button class="lp-b lp-jump" type="button">LOMPAT</button></div></div>`);
    const base = pad.querySelector('.lp-stick'), knob = pad.querySelector('.lp-knob');
    let sid = null, upHeld = false;
    const move = e => {
      const r = base.getBoundingClientRect(), R = r.width / 2 - 6;
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const nx = dx / R, ny = -dy / R; stick.x = Math.abs(nx) < 0.16 ? 0 : nx; stick.y = Math.abs(ny) < 0.22 ? 0 : ny;
      const up = ny > 0.7; if (up && !upHeld) upE = true; if (!up && upHeld) relE = true; upHeld = up;
    };
    base.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; base.setPointerCapture(sid); move(e); onGesture(); });
    base.addEventListener('pointermove', e => { if (e.pointerId === sid) move(e); });
    const end = e => { if (e.pointerId !== sid) return; sid = null; stick.x = stick.y = 0; upHeld = false; knob.style.transform = ''; };
    base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
    const btn = (el, down, up) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('on'); onGesture(); down(); });
      const rel = () => { el.classList.remove('on'); up && up(); }; el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel);
    };
    btn(pad.querySelector('.lp-jump'), pressJump, releaseJump);
    btn(pad.querySelector('.lp-enter'), () => { actE = true; });
    btn(pad.querySelector('.lp-grab'), () => { grabBtn = true; }, () => { grabBtn = false; });
    pad.querySelectorAll('button,.lp-stick').forEach(el => el.addEventListener('contextmenu', e => e.preventDefault()));
    enterBtn = pad.querySelector('.lp-enter');
  }

  /* Gamepad (PlayStation / Xbox / controller Bluetooth): stik kiri / D-pad = gerak, A (✕) = lompat, X (□) / Start = masuk & tuas, B (○) / RB = pegang peti, RT / LT = lari, Select = rapikan, Y (△) = ulangi teka-teki. */
  const pad = { jump: false, act: false, up: false, reset: false, retry: false }; let padAx = 0, padAy = 0, padRun = false, padGrab = false;
  function pollPad() {
    const gp = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(g => g && g.connected);
    if (!gp) { padAx = padAy = 0; padRun = padGrab = false; return; }
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), dz = v => Math.abs(v) < 0.2 ? 0 : v;
    padAx = clamp(dz(gp.axes[0] || 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), -1, 1); padAy = clamp(-dz(gp.axes[1] || 0) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0), -1, 1);
    padRun = b(7) || b(6) || Math.abs(padAx) > 0.92; padGrab = b(1) || b(5);
    const jump = b(0), act = b(2) || b(9), up = padAy > 0.6, reset = b(8), retry = b(3);
    if (jump && !pad.jump) pressJump(); if (!jump && pad.jump) releaseJump();
    if (act && !pad.act) actE = true; if (up && !pad.up) upE = true; if (!up && pad.up) relE = true;
    if (reset && !pad.reset) onReset && onReset(); if (retry && !pad.retry) onRetry && onRetry();
    if (jump || act || reset || retry) onGesture();
    Object.assign(pad, { jump, act, up, reset, retry });
  }
  const take = f => { const v = f(); return v; };
  return {
    read() {
      pollPad();
      const o = {
        ax: clamp(stick.x + keys.r - keys.l + padAx, -1, 1), ay: clamp(stick.y + keys.u - keys.d + padAy, -1, 1),
        run: !!keys.run || Math.abs(stick.x) > 0.92 || padRun, grab: !!keys.grab || grabBtn || padGrab, jumpHeld, jump: jumpE, release: relE, up: upE, act: actE,
      };
      jumpE = relE = upE = actE = false; return o;
    },
    setHud(text) { hud.textContent = text; hud.classList.toggle('show', !!text); },
    setReady(on) { if (enterBtn) enterBtn.classList.toggle('ready', on); },
  };
}
