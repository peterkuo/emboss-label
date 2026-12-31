'use strict';

(() => {
  const el = id => document.getElementById(id);
  const LANG_KEY = 'emboss-label.language';
  const STATE_KEY = 'emboss-label.state';
  const SCHEMA_VERSION = 1;
  const MAX_LEN = 48;
  const MAX_TRAY = 36;

  // Classic 42-slot Dymo rotary character wheel
  const WHEEL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-/&!?'.split('');
  const STEP_RAD = (Math.PI * 2) / WHEEL_CHARS.length;

  const languageSel = el('language');
  const helpDialog = el('helpDialog');
  const printDialog = el('printDialog');
  const tapeCanvas = el('tapeCanvas');
  const wheelCanvas = el('wheelCanvas');
  const labelInput = el('labelInput');
  const a4Canvas = el('a4PreviewCanvas');
  const printSheet = el('printSheet');

  // --- Global Error Escape Hatch ---
  function showErrorBanner() {
    const banner = el('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showErrorBanner);
  window.addEventListener('unhandledrejection', showErrorBanner);
  el('errorReload').onclick = () => history.go(0);
  el('errorReset').onclick = () => {
    try { localStorage.removeItem(STATE_KEY); } catch {}
    try { localStorage.removeItem(LANG_KEY); } catch {}
    history.go(0);
  };

  // --- Safe State Persistence ---
  const DEFAULT_SAMPLES = {
    en: 'COFFEE',
    'zh-TW': '咖啡豆',
    'zh-CN': '咖啡豆',
    ja: 'コーヒー',
    ko: '커피',
    es: 'CAFE',
    pt: 'CAFE',
    fr: 'CAFE',
    de: 'KAFFEE',
    it: 'CAFFE',
    ru: 'КОФЕ',
    tr: 'KAHVE',
    ar: 'قهوة',
    hi: 'COFFEE',
    bn: 'COFFEE',
    id: 'KOPI',
    vi: 'CA PHE',
    th: 'COFFEE'
  };

  function safeReadState() {
    let raw = null;
    try { raw = localStorage.getItem(STATE_KEY); } catch { return null; }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function safeSaveState() {
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      text: state.text,
      color: state.color,
      widthMm: state.widthMm,
      sound: state.sound,
      craft: state.craft,
      tray: state.tray.slice(0, MAX_TRAY)
    };
    try { localStorage.setItem(STATE_KEY, JSON.stringify(payload)); } catch {}
  }

  function validColor(c) {
    return window.EmbossRender.COLOR_IDS.includes(c) ? c : 'black';
  }

  // --- Language Setup ---
  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { if (!choice) choice = matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

  function currentLang() {
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  // --- Load Initial State (with optional # deep-link parameters) ---
  const saved = safeReadState();
  const hashParams = new URLSearchParams(location.hash.startsWith('#') ? location.hash.slice(1) : '');
  const hasHashText = hashParams.has('text');
  const hasHashColor = hashParams.has('color');
  const hasHashWidth = hashParams.has('w');

  const initialLang = currentLang();
  const state = {
    text: saved && typeof saved.text === 'string'
      ? saved.text.slice(0, MAX_LEN)
      : (DEFAULT_SAMPLES[initialLang] || 'COFFEE'),
    color: validColor(saved?.color),
    widthMm: saved?.widthMm === 12 ? 12 : 9,
    sound: saved?.sound !== false,
    craft: saved?.craft === 'strong' ? 'strong' : 'subtle',
    tray: Array.isArray(saved?.tray)
      ? saved.tray
          .filter(it => it && typeof it.text === 'string' && it.text.trim())
          .slice(0, MAX_TRAY)
          .map((it, i) => ({
            id: typeof it.id === 'string' ? it.id : 't' + Date.now() + '-' + i,
            text: it.text.slice(0, MAX_LEN),
            color: validColor(it.color),
            widthMm: it.widthMm === 12 ? 12 : 9,
            craft: it.craft === 'strong' ? 'strong' : 'subtle'
          }))
      : [],
    panX: 0,
    wheelAngle: 0,
    wheelVel: 0,
    wheelIndex: 0,
    flashIndex: -1,
    flashAmount: 0,
    recoilY: 0,
    shearX: 0,
    printPage: 0,
    isDirty: false,
    cursorIndex: null
  };

  if (hasHashText) {
    const t = (hashParams.get('text') || '').slice(0, MAX_LEN);
    state.text = t;
    state.isDirty = true;
  }
  if (hasHashColor) state.color = validColor(hashParams.get('color'));
  if (hasHashWidth) state.widthMm = hashParams.get('w') === '12' ? 12 : 9;
  if ((hasHashText || hasHashColor || hasHashWidth) && location.protocol !== 'file:') {
    try {
      const cleanUrl = new URL(location.href);
      cleanUrl.hash = '';
      history.replaceState(null, '', cleanUrl.href);
    } catch {}
  }

  window.EmbossSound.setEnabled(state.sound);
  el('version').textContent = RELEASE;
  languageSel.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) languageSel.add(new Option(text.name, code));

  // --- Toast Helper (Top Layer popover + optional Undo, R098) ---
  let toastTimer = null;
  let undoHandler = null;

  function hideToast() {
    const toast = el('toast');
    if (!toast) return;
    try {
      if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) {
        toast.hidePopover();
      }
    } catch {}
    toast.hidden = true;
    toast.classList.remove('toast-wrap');
    undoHandler = null;
  }

  function showToast(msg, undoFn = null, opts = {}) {
    const toast = el('toast');
    const txt = el('toastText');
    const undoBtn = el('toastUndo');
    txt.textContent = msg;
    undoHandler = undoFn;
    undoBtn.hidden = !undoFn;
    toast.classList.toggle('toast-wrap', Boolean(opts.wrap));
    toast.hidden = false;
    try {
      if (typeof toast.showPopover === 'function') {
        if (toast.matches(':popover-open')) toast.hidePopover();
        toast.showPopover();
      }
    } catch {}
    clearTimeout(toastTimer);
    const duration = typeof opts.duration === 'number' ? opts.duration : (undoFn ? 4200 : 1800);
    toastTimer = setTimeout(hideToast, duration);
  }
  el('toastUndo').onclick = () => {
    if (undoHandler) {
      const fn = undoHandler;
      clearTimeout(toastTimer);
      hideToast();
      fn();
    }
  };

  // --- Translation ---
  function translate() {
    const code = currentLang();
    const t = messages[code] || messages.en;
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', t.appDesc);
    el('appTitle').textContent = t.appTitle;
    languageSel.options[0].textContent = t.auto;
    languageSel.value = choice || 'auto';

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key]) node.textContent = t[key];
    }

    languageSel.setAttribute('aria-label', t.language);
    el('help').setAttribute('aria-label', t.help);
    el('close').setAttribute('aria-label', t.close);
    el('closePrint').setAttribute('aria-label', t.close);
    labelInput.setAttribute('aria-label', t.inputLabel);
    labelInput.setAttribute('placeholder', t.inputPlaceholder);
    el('clearText').setAttribute('aria-label', t.clearTape);
    el('spaceBtn').setAttribute('aria-label', t.space);
    el('backspaceBtn').setAttribute('aria-label', t.backspace);
    el('stampBtn').setAttribute('aria-label', t.stampLabel);
    el('cutBtn').setAttribute('aria-label', t.cutLabel);
    el('copyPng').setAttribute('aria-label', t.copyPngLabel);
    el('exportPng').setAttribute('aria-label', t.exportPngLabel);
    el('openPrint').setAttribute('aria-label', t.printA4Label);
    el('shareBtn').setAttribute('aria-label', t.shareLabel);
    el('wheelCanvas').setAttribute('aria-label', t.dialLabel);
    el('colorGroup').setAttribute('aria-label', t.tapeColors);
    const more = el('moreApps');
    if (more) more.setAttribute('aria-label', t.moreAppsLabel);

    const swatchLabels = {
      black: t.colorBlack,
      red: t.colorRed,
      green: t.colorGreen,
      navy: t.colorNavy
    };
    for (const btn of document.querySelectorAll('.swatch')) {
      btn.setAttribute('aria-label', swatchLabels[btn.dataset.color] || btn.dataset.color);
    }

    // Update print pager & tray button labels
    renderTray();
    if (printDialog.open) renderA4Preview();
  }

  languageSel.onchange = () => {
    choice = matchLanguage(languageSel.value);
    try {
      if (choice) localStorage.setItem(LANG_KEY, choice);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    if (location.protocol !== 'file:') {
      try {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url.href);
      } catch {}
    }
    if (!saved && !state.isDirty && !hasHashText) {
      state.text = DEFAULT_SAMPLES[currentLang()] || 'COFFEE';
      syncInputFromState();
      renderTape();
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  // --- Controls Sync ---
  function syncInputFromState() {
    if (labelInput.value !== state.text) labelInput.value = state.text;
    labelInput.dataset.dirty = state.isDirty ? '1' : '0';
  }

  function syncSwatchesAndPrefs() {
    for (const btn of document.querySelectorAll('.swatch')) {
      btn.setAttribute('aria-checked', String(btn.dataset.color === state.color));
    }
    for (const btn of document.querySelectorAll('[data-width]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.width) === state.widthMm));
    }
    for (const btn of document.querySelectorAll('[data-sound]')) {
      btn.setAttribute('aria-pressed', String((btn.dataset.sound === 'on') === state.sound));
    }
    for (const btn of document.querySelectorAll('[data-craft]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.craft === state.craft));
    }
    const mark = document.querySelector('.nozzle-mark');
    if (mark) mark.textContent = state.widthMm + 'mm';
  }

  // --- Canvas Sizing Helpers ---
  function fitCanvasDPR(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w: rect.width, h: rect.height, dpr };
  }

  // --- Render Embossed Vinyl Tape Stage ---
  let lastLayoutWidth = 0;
  let lastVisibleWidth = 0;
  let maxPanX = 0;

  function renderTape(followEnd = false) {
    const { w, h, dpr } = fitCanvasDPR(tapeCanvas);
    if (w < 10 || h < 10) return;
    const ctx = tapeCanvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Tape visual height proportional to real 9mm vs 12mm ratio
    const pxHeight = Math.round(Math.min(h * (state.widthMm === 12 ? 0.68 : 0.56), state.widthMm === 12 ? 90 : 74));
    const padLeft = 18;
    const padRight = 24;
    const text = state.text;
    const layout = window.EmbossRender.measureTapeStrip(text || ' ', {
      widthMm: state.widthMm,
      pxHeight,
      craft: state.craft,
      ctx
    });

    lastLayoutWidth = layout.totalWidth;
    lastVisibleWidth = Math.max(1, w - padLeft - padRight);
    maxPanX = Math.max(0, lastLayoutWidth - lastVisibleWidth);
    if (followEnd) state.panX = maxPanX;
    state.panX = Math.max(0, Math.min(maxPanX, state.panX));

    // Scale gently down only when user zooms out? No: authentic constant height + smooth carriage pan!
    const drawX = padLeft - state.panX + state.shearX;
    const drawY = (h - pxHeight) / 2 + state.recoilY;

    // Subtle anvil center guide shadow on bench bed
    ctx.fillStyle = 'rgba(0,0,0,0.035)';
    ctx.fillRect(0, drawY - 12, w, pxHeight + 24);

    // Draw the embossed vinyl tape emerging from the nozzle slot
    const glyphs = window.EmbossRender.splitGlyphs(text);
    const activeCursor = state.cursorIndex === null
      ? glyphs.length
      : Math.max(0, Math.min(state.cursorIndex, glyphs.length));

    window.EmbossRender.drawTapeStrip(ctx, text, {
      color: state.color,
      widthMm: state.widthMm,
      craft: state.craft,
      pxHeight,
      x: drawX,
      y: drawY,
      showShadow: true,
      peelTab: false,
      showCursor: true,
      cursorIndex: activeCursor,
      flashIndex: state.flashIndex,
      flashAmount: state.flashAmount
    });

    ctx.restore();

    const stage = tapeCanvas.parentElement;
    if (stage) {
      stage.dataset.canPanLeft = state.panX > 2 ? '1' : '0';
      stage.dataset.canPanRight = (maxPanX - state.panX) > 2 ? '1' : '0';
    }

    // Update tabular numeric readouts (zero jitter)
    el('lengthReadout').textContent = (glyphs.length === 0 ? 0 : layout.lengthMm).toFixed(1) + ' mm';
    el('countReadout').textContent = String(glyphs.length);
  }

  // Horizontal drag to inspect long tape strips
  let tapeDragging = false;
  let tapeDragStartX = 0;
  let tapeDragStartPan = 0;
  tapeCanvas.addEventListener('pointerdown', e => {
    if (maxPanX <= 1) return;
    tapeDragging = true;
    tapeDragStartX = e.clientX;
    tapeDragStartPan = state.panX;
    tapeCanvas.setPointerCapture(e.pointerId);
  });
  tapeCanvas.addEventListener('pointermove', e => {
    if (!tapeDragging) return;
    state.panX = Math.max(0, Math.min(maxPanX, tapeDragStartPan - (e.clientX - tapeDragStartX)));
    renderTape(false);
  });
  const endTapeDrag = () => { tapeDragging = false; };
  tapeCanvas.addEventListener('pointerup', endTapeDrag);
  tapeCanvas.addEventListener('pointercancel', endTapeDrag);

  // --- Rotary Wheel Canvas 2D Renderer ---
  function normalizeIndex(i) {
    const n = WHEEL_CHARS.length;
    return ((i % n) + n) % n;
  }

  function updateActiveCharUI() {
    const ch = WHEEL_CHARS[state.wheelIndex];
    el('activeChar').textContent = ch;
    el('stampGlyph').textContent = ch;
    wheelCanvas.setAttribute('aria-valuenow', String(state.wheelIndex));
    wheelCanvas.setAttribute('aria-valuetext', ch);
  }

  function renderWheel() {
    const { w, h, dpr } = fitCanvasDPR(wheelCanvas);
    if (w < 20 || h < 20) return;
    const ctx = wheelCanvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(cx, cy) - 2;

    // Outer shadow ring
    const bodyGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.28, r * 0.1, cx, cy, r);
    bodyGrad.addColorStop(0, '#454a46');
    bodyGrad.addColorStop(0.72, '#282c29');
    bodyGrad.addColorStop(0.92, '#1d201e');
    bodyGrad.addColorStop(1, '#141615');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Knurled rim notches rotating with wheel
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.wheelAngle);

    const n = WHEEL_CHARS.length;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * STEP_RAD;
      // Outer molded tooth
      const tx1 = Math.cos(a) * (r - 1.5);
      const ty1 = Math.sin(a) * (r - 1.5);
      const tx2 = Math.cos(a) * (r - 8);
      const ty2 = Math.sin(a) * (r - 8);
      ctx.beginPath();
      ctx.moveTo(tx1, ty1);
      ctx.lineTo(tx2, ty2);
      ctx.lineWidth = i === state.wheelIndex ? 2.4 : 1.4;
      ctx.strokeStyle = i === state.wheelIndex ? 'rgba(235, 118, 108, 0.92)' : 'rgba(255, 255, 255, 0.16)';
      ctx.stroke();

      // Subtle slot divider tick
      const da = a + STEP_RAD / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(da) * (r - 10), Math.sin(da) * (r - 10));
      ctx.lineTo(Math.cos(da) * (r - 14), Math.sin(da) * (r - 14));
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.stroke();
    }

    // Inner recessed character track groove
    const trackOuter = r - 12;
    const trackInner = r * 0.56;
    ctx.beginPath();
    ctx.arc(0, 0, trackOuter, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, trackInner, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.stroke();

    // Molded raised characters around the ring
    const textR = r * 0.77;
    const fontSize = Math.max(10, Math.round(r * 0.112));
    ctx.font = `700 ${fontSize}px "Arial Narrow", "Helvetica Neue", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i * STEP_RAD;
      const isSelected = i === state.wheelIndex;
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      ctx.translate(0, -textR);
      if (isSelected) {
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(220,76,66,0.7)';
        ctx.shadowBlur = 4;
      } else {
        ctx.fillStyle = 'rgba(232,230,224,0.78)';
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowOffsetY = 1;
        ctx.shadowBlur = 0;
      }
      ctx.fillText(WHEEL_CHARS[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Fixed overhead specular lens shine
    const gloss = ctx.createRadialGradient(cx, cy - r * 0.42, 2, cx, cy, r);
    gloss.addColorStop(0, 'rgba(255,255,255,0.09)');
    gloss.addColorStop(0.55, 'rgba(255,255,255,0.0)');
    gloss.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
    ctx.fillStyle = gloss;
    ctx.fill();

    ctx.restore();
  }

  // --- Unified Animation Loop (with strict cancelAnimationFrame when idle or hidden) ---
  let rafId = 0;
  let lastFrameTime = 0;
  let targetWheelAngle = 0;
  let wheelSnapping = false;
  let lastTickSlot = 0;

  function scheduleAnim() {
    if (rafId || document.visibilityState === 'hidden') return;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(stepAnim);
  }

  function stopAnim() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function stepAnim(now) {
    rafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    let active = false;

    // Tape punch recoil & shear decay
    if (Math.abs(state.recoilY) > 0.08) {
      state.recoilY *= Math.pow(0.0015, dt);
      active = true;
    } else state.recoilY = 0;

    if (Math.abs(state.shearX) > 0.15) {
      state.shearX *= Math.pow(0.002, dt);
      active = true;
    } else state.shearX = 0;

    if (state.flashAmount > 0.01) {
      state.flashAmount = Math.max(0, state.flashAmount - dt * 5.2);
      active = true;
    } else {
      state.flashAmount = 0;
      state.flashIndex = -1;
    }

    // Rotary wheel inertia + magnetic detent snap
    if (!wheelDragging) {
      if (Math.abs(state.wheelVel) > 0.04) {
        state.wheelAngle += state.wheelVel * dt;
        state.wheelVel *= Math.pow(0.012, dt);
        checkWheelDetentSound();
        active = true;
      } else if (state.wheelVel !== 0) {
        state.wheelVel = 0;
        const slot = Math.round(-state.wheelAngle / STEP_RAD);
        targetWheelAngle = -slot * STEP_RAD;
        wheelSnapping = true;
      }

      if (wheelSnapping) {
        const diff = targetWheelAngle - state.wheelAngle;
        if (Math.abs(diff) < 0.0025) {
          state.wheelAngle = targetWheelAngle;
          wheelSnapping = false;
          state.wheelIndex = normalizeIndex(Math.round(-state.wheelAngle / STEP_RAD));
          updateActiveCharUI();
        } else {
          state.wheelAngle += diff * Math.min(1, dt * 16);
          checkWheelDetentSound();
          active = true;
        }
      }
    }

    renderTape(false);
    renderWheel();

    if (active && document.visibilityState !== 'hidden') {
      rafId = requestAnimationFrame(stepAnim);
    }
  }

  function checkWheelDetentSound() {
    const slot = Math.round(-state.wheelAngle / STEP_RAD);
    if (slot !== lastTickSlot) {
      lastTickSlot = slot;
      state.wheelIndex = normalizeIndex(slot);
      updateActiveCharUI();
      window.EmbossSound.click();
    }
  }

  function rotateWheelToChar(ch, silent = false) {
    const idx = WHEEL_CHARS.indexOf(String(ch).toUpperCase());
    if (idx === -1) return;
    if (idx === state.wheelIndex) return;
    const n = WHEEL_CHARS.length;
    const currentSlot = Math.round(-state.wheelAngle / STEP_RAD);
    const currentMod = normalizeIndex(currentSlot);
    let delta = idx - currentMod;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    targetWheelAngle = -(currentSlot + delta) * STEP_RAD;
    state.wheelVel = 0;
    wheelSnapping = true;
    if (silent) {
      state.wheelAngle = targetWheelAngle;
      wheelSnapping = false;
      lastTickSlot = Math.round(-state.wheelAngle / STEP_RAD);
      state.wheelIndex = idx;
      updateActiveCharUI();
      renderWheel();
    } else {
      scheduleAnim();
    }
  }

  // --- Wheel Pointer & Scroll Interactions ---
  let wheelDragging = false;
  let lastPointerAngle = 0;
  let lastPointerTime = 0;
  let dragMovedDist = 0;
  let pointerStartPos = { x: 0, y: 0 };

  function pointerAngleOnWheel(e) {
    const rect = wheelCanvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  }

  wheelCanvas.addEventListener('pointerdown', e => {
    wheelDragging = true;
    wheelSnapping = false;
    state.wheelVel = 0;
    lastPointerAngle = pointerAngleOnWheel(e);
    lastPointerTime = performance.now();
    dragMovedDist = 0;
    pointerStartPos = { x: e.clientX, y: e.clientY };
    wheelCanvas.setPointerCapture(e.pointerId);
  });

  wheelCanvas.addEventListener('pointermove', e => {
    if (!wheelDragging) return;
    const ang = pointerAngleOnWheel(e);
    let delta = ang - lastPointerAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    const now = performance.now();
    const dt = Math.max(0.004, (now - lastPointerTime) / 1000);
    state.wheelAngle += delta;
    state.wheelVel = Math.max(-14, Math.min(14, delta / dt * 0.72));
    lastPointerAngle = ang;
    lastPointerTime = now;
    dragMovedDist += Math.hypot(e.clientX - pointerStartPos.x, e.clientY - pointerStartPos.y);
    pointerStartPos = { x: e.clientX, y: e.clientY };
    checkWheelDetentSound();
    renderWheel();
  });

  function finishWheelDrag(e) {
    if (!wheelDragging) return;
    wheelDragging = false;
    // Tap on a character ring directly snaps to that slot
    if (dragMovedDist < 7 && e.type === 'pointerup') {
      const rect = wheelCanvas.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const r = rect.width / 2;
      if (dist > r * 0.44 && dist <= r) {
        const tapAngle = Math.atan2(dy, dx) + Math.PI / 2 - state.wheelAngle;
        const slot = normalizeIndex(Math.round(tapAngle / STEP_RAD));
        rotateWheelToChar(WHEEL_CHARS[slot]);
        return;
      }
    }
    if (performance.now() - lastPointerTime > 70) {
      state.wheelVel = 0;
    }
    if (Math.abs(state.wheelVel) < 0.8) {
      state.wheelVel = 0;
      const slot = Math.round(-state.wheelAngle / STEP_RAD);
      targetWheelAngle = -slot * STEP_RAD;
      wheelSnapping = true;
    }
    scheduleAnim();
  }
  wheelCanvas.addEventListener('pointerup', finishWheelDrag);
  wheelCanvas.addEventListener('pointercancel', finishWheelDrag);

  wheelCanvas.addEventListener('wheel', e => {
    e.preventDefault();
    const step = e.deltaY > 0 ? 1 : -1;
    const baseSlot = wheelSnapping ? Math.round(-targetWheelAngle / STEP_RAD) : Math.round(-state.wheelAngle / STEP_RAD);
    const nextSlot = baseSlot + step;
    targetWheelAngle = -nextSlot * STEP_RAD;
    state.wheelVel = 0;
    wheelSnapping = true;
    state.wheelIndex = normalizeIndex(nextSlot);
    updateActiveCharUI();
    window.EmbossSound.click();
    scheduleAnim();
  }, { passive: false });

  wheelCanvas.addEventListener('keydown', e => {
    const baseSlot = wheelSnapping ? Math.round(-targetWheelAngle / STEP_RAD) : Math.round(-state.wheelAngle / STEP_RAD);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextSlot = baseSlot + 1;
      targetWheelAngle = -nextSlot * STEP_RAD;
      state.wheelVel = 0;
      wheelSnapping = true;
      state.wheelIndex = normalizeIndex(nextSlot);
      updateActiveCharUI();
      window.EmbossSound.click();
      scheduleAnim();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const nextSlot = baseSlot - 1;
      targetWheelAngle = -nextSlot * STEP_RAD;
      state.wheelVel = 0;
      wheelSnapping = true;
      state.wheelIndex = normalizeIndex(nextSlot);
      updateActiveCharUI();
      window.EmbossSound.click();
      scheduleAnim();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const idx = wheelSnapping ? normalizeIndex(Math.round(-targetWheelAngle / STEP_RAD)) : state.wheelIndex;
      stampChar(WHEEL_CHARS[idx]);
    }
  });

  // --- Core Actions: Stamp, Space, Backspace, Cut ---
  function triggerPunchEffect(flashIdx) {
    state.recoilY = 4.2;
    state.flashIndex = flashIdx;
    state.flashAmount = 1;
    const hub = el('stampBtn');
    hub.classList.add('is-pressed');
    setTimeout(() => hub.classList.remove('is-pressed'), 110);
    scheduleAnim();
  }

  function stampChar(ch) {
    if (!state.isDirty) {
      state.text = '';
      state.cursorIndex = null;
    }
    if (state.text.length >= MAX_LEN) {
      showToast(messages[currentLang()].toastMaxLen);
      return;
    }
    state.text += ch;
    state.isDirty = true;
    state.cursorIndex = null;
    syncInputFromState();
    safeSaveState();
    window.EmbossSound.stamp();
    const glyphs = window.EmbossRender.splitGlyphs(state.text);
    renderTape(true);
    triggerPunchEffect(glyphs.length - 1);
  }

  el('stampBtn').onclick = () => {
    const idx = wheelSnapping ? normalizeIndex(Math.round(-targetWheelAngle / STEP_RAD)) : state.wheelIndex;
    state.wheelIndex = idx;
    updateActiveCharUI();
    stampChar(WHEEL_CHARS[idx]);
  };

  el('spaceBtn').onclick = () => {
    if (!state.isDirty) {
      state.text = '';
      state.cursorIndex = null;
    }
    if (state.text.length >= MAX_LEN) {
      showToast(messages[currentLang()].toastMaxLen);
      return;
    }
    state.text += ' ';
    state.isDirty = true;
    state.cursorIndex = null;
    syncInputFromState();
    safeSaveState();
    window.EmbossSound.feed(false);
    renderTape(true);
  };

  el('backspaceBtn').onclick = () => {
    const glyphs = window.EmbossRender.splitGlyphs(state.text);
    if (!glyphs.length) return;
    glyphs.pop();
    state.text = glyphs.join('');
    state.isDirty = true;
    state.cursorIndex = null;
    syncInputFromState();
    safeSaveState();
    window.EmbossSound.feed(true);
    renderTape(true);
  };

  el('clearText').onclick = () => {
    if (!state.text) return;
    const prev = state.text;
    state.text = '';
    state.isDirty = true;
    state.cursorIndex = null;
    syncInputFromState();
    safeSaveState();
    window.EmbossSound.feed(true);
    renderTape(true);
    showToast(messages[currentLang()].toastCleared, () => {
      state.text = prev;
      state.cursorIndex = null;
      syncInputFromState();
      safeSaveState();
      renderTape(true);
    });
  };

  function cutCurrentLabel() {
    const t = messages[currentLang()];
    const clean = state.text.trim();
    if (!clean) {
      showToast(t.toastEmptyCut);
      return;
    }
    const prevText = state.text;
    const prevDirty = state.isDirty;
    const item = {
      id: 'lbl-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      text: clean,
      color: state.color,
      widthMm: state.widthMm,
      craft: state.craft
    };
    state.tray.unshift(item);
    if (state.tray.length > MAX_TRAY) state.tray.pop();
    state.text = '';
    state.isDirty = true;
    state.cursorIndex = null;
    state.shearX = 16;
    syncInputFromState();
    safeSaveState();
    window.EmbossSound.cut();
    renderTray();
    renderTape(true);
    scheduleAnim();
    showToast(t.toastCut, () => {
      state.tray = state.tray.filter(x => x.id !== item.id);
      state.text = prevText;
      state.isDirty = prevDirty;
      state.cursorIndex = null;
      syncInputFromState();
      safeSaveState();
      renderTray();
      renderTape(true);
    });
  }

  el('cutBtn').onclick = cutCurrentLabel;

  // --- Direct Keyboard Input (IME-safe) ---
  function cursorGlyphIndex() {
    const pos = typeof labelInput.selectionStart === 'number' ? labelInput.selectionStart : labelInput.value.length;
    return window.EmbossRender.splitGlyphs(labelInput.value.slice(0, pos)).length;
  }

  let isComposing = false;
  labelInput.addEventListener('compositionstart', () => { isComposing = true; });
  labelInput.addEventListener('compositionend', () => {
    isComposing = false;
    handleInputChange(true);
  });
  labelInput.addEventListener('input', () => {
    handleInputChange(!isComposing);
  });
  labelInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !isComposing) {
      e.preventDefault();
      cutCurrentLabel();
    }
  });
  const syncInputCursor = () => {
    state.cursorIndex = cursorGlyphIndex();
    renderTape(false);
  };
  labelInput.addEventListener('keyup', syncInputCursor);
  labelInput.addEventListener('click', syncInputCursor);
  labelInput.addEventListener('select', syncInputCursor);

  function handleInputChange(commitFeedback) {
    const prevLen = state.text.length;
    const rawVal = labelInput.value;
    if (rawVal.length > MAX_LEN) {
      showToast(messages[currentLang()].toastMaxLen);
    }
    state.text = rawVal.slice(0, MAX_LEN);
    state.isDirty = true;
    labelInput.dataset.dirty = '1';
    const glyphs = window.EmbossRender.splitGlyphs(state.text);
    const curIdx = Math.min(cursorGlyphIndex(), glyphs.length);
    state.cursorIndex = curIdx;
    safeSaveState();
    if (commitFeedback && state.text.length > prevLen) {
      const targetIdx = Math.max(0, curIdx - 1);
      const ch = glyphs[targetIdx];
      if (ch === ' ') {
        window.EmbossSound.feed(false);
      } else if (ch) {
        rotateWheelToChar(ch, false);
        window.EmbossSound.stamp();
        triggerPunchEffect(targetIdx);
      }
    } else if (commitFeedback && state.text.length < prevLen) {
      window.EmbossSound.feed(true);
    }
    renderTape(curIdx >= glyphs.length);
  }

  // --- Tape Color Swatches ---
  for (const btn of document.querySelectorAll('.swatch')) {
    btn.onclick = () => {
      state.color = validColor(btn.dataset.color);
      syncSwatchesAndPrefs();
      safeSaveState();
      window.EmbossSound.click(0.05);
      renderTape(false);
    };
  }

  // --- Saved Cut Tray Rendering ---
  function renderTray() {
    const t = messages[currentLang()];
    const list = el('trayList');
    const empty = el('trayEmpty');
    el('trayCount').textContent = String(state.tray.length);
    empty.hidden = state.tray.length > 0;
    list.replaceChildren();

    for (const item of state.tray) {
      const row = document.createElement('div');
      row.className = 'tray-item';

      const chip = document.createElement('span');
      chip.className = 'tray-chip c-' + item.color;
      chip.textContent = item.text;
      chip.dir = 'auto';

      const btns = document.createElement('div');
      btns.className = 'tray-btns';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'tray-mini';
      editBtn.textContent = t.trayLoad;
      editBtn.onclick = () => {
        state.text = item.text;
        state.color = item.color;
        state.widthMm = item.widthMm;
        state.craft = item.craft;
        state.isDirty = true;
        syncInputFromState();
        syncSwatchesAndPrefs();
        safeSaveState();
        renderTape(true);
      };

      const pngBtn = document.createElement('button');
      pngBtn.type = 'button';
      pngBtn.className = 'tray-mini';
      pngBtn.textContent = t.trayDownload;
      pngBtn.onclick = () => downloadSinglePng(item);

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'tray-mini';
      rmBtn.setAttribute('aria-label', t.trayRemove + ' ' + item.text);
      rmBtn.textContent = '×';
      rmBtn.onclick = () => {
        const snapshot = [...state.tray];
        state.tray = state.tray.filter(x => x.id !== item.id);
        safeSaveState();
        renderTray();
        showToast(t.toastCleared, () => {
          state.tray = snapshot;
          safeSaveState();
          renderTray();
        });
      };

      btns.append(editBtn, pngBtn, rmBtn);
      row.append(chip, btns);
      list.append(row);
    }
  }

  // --- Downloads & Exports (100% client-side) ---
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', filename);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function safeSlug(text) {
    const s = String(text || 'label').trim().slice(0, 20).replace(/[^a-zA-Z0-9\u4e00-\u9fff-]+/g, '-').replace(/^-+|-+$/g, '');
    return s || 'label';
  }

  async function downloadSinglePng(item) {
    const t = messages[currentLang()];
    try {
      const blob = await window.EmbossRender.renderTransparentPngBlob(item.text || ' ', {
        color: item.color,
        widthMm: item.widthMm,
        craft: item.craft
      });
      triggerBlobDownload(blob, `emboss-label-${safeSlug(item.text)}.png`);
      showToast(t.toastPngSaved);
    } catch {
      showErrorBanner();
    }
  }

  el('copyPng').onclick = async () => {
    const t = messages[currentLang()];
    const item = {
      text: state.text || ' ',
      color: state.color,
      widthMm: state.widthMm,
      craft: state.craft
    };
    try {
      const blob = await window.EmbossRender.renderTransparentPngBlob(item.text, {
        color: item.color,
        widthMm: item.widthMm,
        craft: item.craft
      });
      if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast(t.toastPngCopied);
          return;
        } catch {}
      }
      // Graceful fallback to file download if ClipboardItem image copy is unsupported
      triggerBlobDownload(blob, `emboss-label-${safeSlug(item.text)}.png`);
      showToast(t.toastPngSaved);
    } catch {
      showErrorBanner();
    }
  };

  el('exportPng').onclick = () => {
    downloadSinglePng({
      text: state.text || ' ',
      color: state.color,
      widthMm: state.widthMm,
      craft: state.craft
    });
  };

  // --- Share Button (R053, client-side # fragment only) ---
  function fallbackCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  el('shareBtn').onclick = async () => {
    const t = messages[currentLang()];
    const base = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/emboss-label/'
      : (location.origin + location.pathname);
    const params = new URLSearchParams();
    if (state.text) params.set('text', state.text);
    params.set('color', state.color);
    params.set('w', String(state.widthMm));
    const shareUrl = base + '#' + params.toString();

    if (navigator.share) {
      try {
        await navigator.share({ title: t.appTitle, url: shareUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.toastCopied);
    } catch {
      if (fallbackCopyText(shareUrl)) {
        showToast(t.toastCopied);
      } else {
        showToast(shareUrl, null, { wrap: true, duration: 6000 });
      }
    }
  };

  // --- A4 Label Sheet Print Preview Modal ---
  function activePrintItems() {
    if (state.tray.length > 0) return { items: state.tray, usingLive: false };
    return {
      items: [{
        id: 'live',
        text: state.text || 'COFFEE',
        color: state.color,
        widthMm: state.widthMm,
        craft: state.craft
      }],
      usingLive: true
    };
  }

  function renderA4Preview() {
    const { items, usingLive } = activePrintItems();
    const copies = Number(el('printCopies').value) || 1;
    const cropMarks = el('printGuides').checked;
    el('printLiveHint').hidden = !usingLive;

    const info = window.EmbossRender.renderA4SheetCanvas(a4Canvas, items, {
      copies,
      cropMarks,
      page: state.printPage,
      pxPerMm: 3.6,
      showMarginGuide: true
    });
    if (state.printPage >= info.pageCount) {
      state.printPage = Math.max(0, info.pageCount - 1);
      window.EmbossRender.renderA4SheetCanvas(a4Canvas, items, {
        copies, cropMarks, page: state.printPage, pxPerMm: 3.6, showMarginGuide: true
      });
    }
    el('printPager').hidden = info.pageCount <= 1;
    el('pageLabel').textContent = `${state.printPage + 1} / ${info.pageCount}`;
    el('prevPage').disabled = state.printPage <= 0;
    el('nextPage').disabled = state.printPage >= info.pageCount - 1;
  }

  el('openPrint').onclick = () => {
    state.printPage = 0;
    renderA4Preview();
    printDialog.showModal();
  };
  el('printCopies').onchange = () => { state.printPage = 0; renderA4Preview(); };
  el('printGuides').onchange = () => renderA4Preview();
  el('prevPage').onclick = () => { if (state.printPage > 0) { state.printPage--; renderA4Preview(); } };
  el('nextPage').onclick = () => { state.printPage++; renderA4Preview(); };

  el('saveA4PngBtn').onclick = () => {
    const { items } = activePrintItems();
    const copies = Number(el('printCopies').value) || 1;
    const cropMarks = el('printGuides').checked;
    const hi = document.createElement('canvas');
    window.EmbossRender.renderA4SheetCanvas(hi, items, {
      copies,
      cropMarks,
      page: state.printPage,
      pxPerMm: window.EmbossRender.MM_TO_PX_300DPI,
      showMarginGuide: false
    });
    hi.toBlob(blob => {
      if (!blob) return showErrorBanner();
      triggerBlobDownload(blob, `emboss-label-A4-p${state.printPage + 1}.png`);
      showToast(messages[currentLang()].toastA4Saved);
    }, 'image/png');
  };

  el('doPrintBtn').onclick = () => {
    const { items } = activePrintItems();
    const copies = Number(el('printCopies').value) || 1;
    const cropMarks = el('printGuides').checked;
    const plan = window.EmbossRender.planA4Layout(items, { copies });
    printSheet.replaceChildren();
    for (let p = 0; p < plan.pageCount; p++) {
      const hi = document.createElement('canvas');
      window.EmbossRender.renderA4SheetCanvas(hi, items, {
        copies,
        cropMarks,
        page: p,
        pxPerMm: 8, // crisp ~203 DPI keeps print payload fast & razor sharp
        showMarginGuide: false
      });
      const div = document.createElement('div');
      div.className = 'print-page';
      const img = document.createElement('img');
      img.alt = 'A4 label sheet page ' + (p + 1);
      img.setAttribute('src', hi.toDataURL('image/png'));
      div.append(img);
      printSheet.append(div);
    }
    window.print();
  };

  // --- Help & Preferences Controls ---
  el('help').onclick = () => helpDialog.showModal();

  for (const btn of document.querySelectorAll('[data-width]')) {
    btn.onclick = () => {
      state.widthMm = Number(btn.dataset.width) === 12 ? 12 : 9;
      syncSwatchesAndPrefs();
      safeSaveState();
      renderTape(false);
    };
  }
  for (const btn of document.querySelectorAll('[data-sound]')) {
    btn.onclick = () => {
      state.sound = btn.dataset.sound === 'on';
      window.EmbossSound.setEnabled(state.sound);
      syncSwatchesAndPrefs();
      safeSaveState();
      if (state.sound) window.EmbossSound.click();
    };
  }
  for (const btn of document.querySelectorAll('[data-craft]')) {
    btn.onclick = () => {
      state.craft = btn.dataset.craft === 'strong' ? 'strong' : 'subtle';
      syncSwatchesAndPrefs();
      safeSaveState();
      renderTape(false);
    };
  }

  el('clearTrayBtn').onclick = () => {
    if (!state.tray.length) return;
    const prev = [...state.tray];
    state.tray = [];
    safeSaveState();
    renderTray();
    showToast(messages[currentLang()].toastCleared, () => {
      state.tray = prev;
      safeSaveState();
      renderTray();
    });
  };

  // Keyboard shortcut: '?' opens Help when not typing in an input
  document.addEventListener('keydown', e => {
    if (e.key === '?' && document.activeElement !== labelInput && !helpDialog.open && !printDialog.open) {
      e.preventDefault();
      helpDialog.showModal();
    }
  });

  // Pause animation cleanly when page goes hidden
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopAnim();
  });

  // Re-render canvases cleanly on resize/orientation change
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderTape(false);
      renderWheel();
    }, 60);
  });

  // --- Initial Render ---
  syncInputFromState();
  syncSwatchesAndPrefs();
  updateActiveCharUI();
  translate();
  renderTape(true);
  renderWheel();
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
