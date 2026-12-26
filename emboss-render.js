'use strict';

// High-DPI Canvas 2D renderer for classic Dymo-style embossed vinyl tape.
// Supports Latin, digits, punctuation, CJK, Japanese, Korean, Arabic, etc. via system fonts.
(() => {
  const TAPE_PALETTES = {
    black: {
      id: 'black',
      base: '#202225',
      top: '#32353a',
      mid: '#232629',
      bot: '#141517',
      edgeHi: 'rgba(255,255,255,0.20)',
      edgeLo: 'rgba(0,0,0,0.55)',
      groove: 'rgba(255,255,255,0.032)',
      grooveDark: 'rgba(0,0,0,0.20)',
      letterFill: '#f3f2ed',
      letterHi: 'rgba(255,255,255,0.96)',
      letterShade: 'rgba(0,0,0,0.78)',
      letterHalo: 'rgba(235,236,230,0.24)',
      stressEdge: 'rgba(248,248,242,0.50)'
    },
    red: {
      id: 'red',
      base: '#992b25',
      top: '#bb423a',
      mid: '#9f2f28',
      bot: '#6e1915',
      edgeHi: 'rgba(255,220,214,0.34)',
      edgeLo: 'rgba(48,8,6,0.58)',
      groove: 'rgba(255,235,230,0.042)',
      grooveDark: 'rgba(65,10,8,0.22)',
      letterFill: '#f8f5f0',
      letterHi: 'rgba(255,255,255,0.97)',
      letterShade: 'rgba(62,10,8,0.76)',
      letterHalo: 'rgba(255,224,216,0.26)',
      stressEdge: 'rgba(255,238,232,0.56)'
    },
    green: {
      id: 'green',
      base: '#3d4f38',
      top: '#52684b',
      mid: '#40533b',
      bot: '#293625',
      edgeHi: 'rgba(226,240,218,0.26)',
      edgeLo: 'rgba(18,26,16,0.58)',
      groove: 'rgba(232,246,224,0.036)',
      grooveDark: 'rgba(18,28,16,0.22)',
      letterFill: '#f4f4ee',
      letterHi: 'rgba(255,255,255,0.95)',
      letterShade: 'rgba(18,28,15,0.76)',
      letterHalo: 'rgba(232,242,224,0.22)',
      stressEdge: 'rgba(244,248,236,0.48)'
    },
    navy: {
      id: 'navy',
      base: '#1f3454',
      top: '#304b73',
      mid: '#22395b',
      bot: '#132138',
      edgeHi: 'rgba(216,232,255,0.28)',
      edgeLo: 'rgba(8,14,28,0.62)',
      groove: 'rgba(218,234,255,0.038)',
      grooveDark: 'rgba(8,16,34,0.24)',
      letterFill: '#f4f5f2',
      letterHi: 'rgba(255,255,255,0.96)',
      letterShade: 'rgba(7,14,30,0.80)',
      letterHalo: 'rgba(224,236,255,0.22)',
      stressEdge: 'rgba(240,246,255,0.50)'
    }
  };

  const COLOR_IDS = ['black', 'red', 'green', 'navy'];
  const A4_MM = { width: 210, height: 297, margin: 12, gapX: 5, gapY: 5 };
  const MM_TO_PX_300DPI = 300 / 25.4;

  // Deterministic pseudo-random per character for subtle tactile craft imperfection
  function hashFloat(seed) {
    let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
  }

  function isWideChar(ch) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) return false;
    return (
      (cp >= 0x2e80 && cp <= 0x9fff) ||
      (cp >= 0xac00 && cp <= 0xd7af) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xffef) ||
      (cp >= 0x3000 && cp <= 0x303f)
    );
  }

  function isArabicLike(ch) {
    const cp = ch.codePointAt(0);
    return cp !== undefined && cp >= 0x0600 && cp <= 0x06ff;
  }

  function fontForChar(ch, pxHeight) {
    if (isWideChar(ch)) {
      const size = Math.round(pxHeight * 0.62);
      return {
        font: `700 ${size}px "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Hiragino Sans", "Yu Gothic", "Malgun Gothic", system-ui, sans-serif`,
        size,
        wide: true
      };
    }
    const size = Math.round(pxHeight * 0.68);
    return {
      font: `700 ${size}px "Arial Narrow", "Helvetica Neue Condensed Bold", "Franklin Gothic Medium", "Liberation Sans Narrow", "SF Pro Display", system-ui, sans-serif`,
      size,
      wide: false
    };
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Generate subtle repeatable vinyl micro-grain tile once
  let grainCanvas = null;
  function getGrainPattern(ctx) {
    if (typeof document === 'undefined') return null;
    if (!grainCanvas) {
      grainCanvas = document.createElement('canvas');
      grainCanvas.width = 160;
      grainCanvas.height = 64;
      const g = grainCanvas.getContext('2d');
      if (!g) return null;
      const img = g.createImageData(160, 64);
      const d = img.data;
      for (let y = 0; y < 64; y++) {
        // Slight horizontal extrusion streak bias
        const streak = (hashFloat(y * 73 + 17) - 0.5) * 18;
        for (let x = 0; x < 160; x++) {
          const i = (y * 160 + x) * 4;
          const n = (hashFloat(x * 313 + y * 977 + 11) - 0.5) * 46 + streak;
          const v = n > 0 ? 255 : 0;
          const a = Math.min(24, Math.abs(n) * 0.55);
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = Math.round(a);
        }
      }
      g.putImageData(img, 0, 0);
    }
    try {
      return ctx.createPattern(grainCanvas, 'repeat');
    } catch {
      return null;
    }
  }

  function splitGlyphs(text) {
    const raw = String(text ?? '');
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      return [...seg.segment(raw)].map(s => s.segment);
    }
    return [...raw];
  }

  // Measure strip in logical units where height = pxHeight (maps to widthMm: 9 or 12)
  function measureTapeStrip(text, options = {}) {
    const widthMm = options.widthMm === 12 ? 12 : 9;
    const pxHeight = options.pxHeight || 76;
    const pxPerMm = pxHeight / widthMm;
    const craft = options.craft === 'strong' ? 1 : 0.45;
    const padStart = pxPerMm * 5.2;
    const padEnd = pxPerMm * 6.2; // extra room for peel notch on right cut edge
    const glyphs = splitGlyphs(text);
    const hasRtl = glyphs.some(isArabicLike);
    const ctx = options.ctx || null;

    let x = padStart;
    const items = [];
    const tracking = pxHeight * (widthMm === 12 ? 0.085 : 0.095);
    const spaceWidth = pxHeight * 0.34;

    if (hasRtl && ctx && glyphs.length) {
      const size = Math.round(pxHeight * 0.58);
      ctx.font = `700 ${size}px system-ui, "Segoe UI", Tahoma, sans-serif`;
      const m = ctx.measureText(text);
      const w = Math.max(spaceWidth * 2, m.width);
      items.push({
        ch: text,
        x,
        w,
        font: ctx.font,
        size,
        wide: false,
        dy: 0,
        rot: 0,
        pressure: 1,
        index: 0,
        isWholeRun: true
      });
      x += w;
    } else {
      for (let i = 0; i < glyphs.length; i++) {
        const ch = glyphs[i];
        if (ch === ' ') {
          items.push({ ch: ' ', x, w: spaceWidth, space: true, index: i });
          x += spaceWidth;
          continue;
        }
        const spec = fontForChar(ch, pxHeight);
        let w;
        if (ctx) {
          ctx.font = spec.font;
          w = Math.max(spec.size * 0.32, ctx.measureText(ch).width);
        } else {
          // Deterministic fallback for headless Node unit tests without canvas
          w = spec.wide ? spec.size * 1.02 : (/[ilI1.,!:'|]/.test(ch) ? spec.size * 0.34 : spec.size * 0.62);
        }
        const h1 = hashFloat(i * 97 + ch.codePointAt(0) * 13);
        const h2 = hashFloat(i * 193 + ch.codePointAt(0) * 29 + 5);
        const h3 = hashFloat(i * 389 + ch.codePointAt(0) * 43 + 9);
        items.push({
          ch,
          x,
          w,
          font: spec.font,
          size: spec.size,
          wide: spec.wide,
          dy: (h1 - 0.5) * pxHeight * 0.022 * craft,
          rot: (h2 - 0.5) * 0.022 * craft,
          pressure: 0.90 + h3 * 0.14 * (0.5 + craft * 0.5),
          index: i
        });
        x += w + (i < glyphs.length - 1 ? tracking * (spec.wide ? 0.65 : 1) : 0);
      }
    }

    const minBodyWidth = pxPerMm * 24;
    const totalWidth = Math.max(minBodyWidth, x + padEnd);
    const lengthMm = totalWidth / pxPerMm;
    return {
      widthMm,
      lengthMm,
      pxHeight,
      pxPerMm,
      totalWidth,
      padStart,
      padEnd,
      glyphCount: glyphs.length,
      items
    };
  }

  function drawTapeStrip(ctx, text, options = {}) {
    const colorId = TAPE_PALETTES[options.color] ? options.color : 'black';
    const pal = TAPE_PALETTES[colorId];
    const widthMm = options.widthMm === 12 ? 12 : 9;
    const pxHeight = options.pxHeight || 76;
    const craft = options.craft === 'strong' ? 1 : 0.45;
    const x0 = options.x || 0;
    const y0 = options.y || 0;
    const showShadow = options.showShadow !== false;
    const peelTab = options.peelTab !== false;
    const cursorIndex = typeof options.cursorIndex === 'number' ? options.cursorIndex : -1;
    const flashIndex = typeof options.flashIndex === 'number' ? options.flashIndex : -1;
    const flashAmount = options.flashAmount || 0;
    const forcedWidth = options.forcedWidth || 0;
    const fitWidth = Boolean(options.fitWidth);

    const layout = measureTapeStrip(text, { widthMm, pxHeight, craft, ctx });
    let fitScale = 1;
    if (fitWidth && forcedWidth > 0 && layout.totalWidth > forcedWidth) {
      fitScale = forcedWidth / layout.totalWidth;
    }
    const stripW = fitScale < 1
      ? layout.totalWidth
      : (forcedWidth > 0 ? Math.max(forcedWidth, layout.totalWidth) : layout.totalWidth);
    const stripH = pxHeight;
    const cornerR = stripH * 0.13;
    const pxPerMm = layout.pxPerMm;

    ctx.save();
    if (fitScale < 1) {
      const yOffset = (stripH - stripH * fitScale) / 2;
      ctx.translate(x0, y0 + yOffset);
      ctx.scale(fitScale, fitScale);
    } else {
      ctx.translate(x0, y0);
    }

    // Optional soft physical lift shadow beneath the plastic tape
    if (showShadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(18, 20, 18, 0.34)';
      ctx.shadowBlur = stripH * 0.22;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = stripH * 0.08;
      roundedRectPath(ctx, 0, 0, stripW, stripH, cornerR);
      ctx.fillStyle = pal.bot;
      ctx.fill();
      ctx.restore();
    }

    // Clip to rounded vinyl strip
    ctx.save();
    roundedRectPath(ctx, 0, 0, stripW, stripH, cornerR);
    ctx.clip();

    // Base plastic gradient (top-lit sheen band mimicking semi-gloss PVC)
    const grad = ctx.createLinearGradient(0, 0, 0, stripH);
    grad.addColorStop(0.0, pal.top);
    grad.addColorStop(0.18, pal.mid);
    grad.addColorStop(0.50, pal.base);
    grad.addColorStop(0.84, pal.base);
    grad.addColorStop(1.0, pal.bot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, stripW, stripH);

    // Subtle specular sheen ribbon along upper third
    const sheen = ctx.createLinearGradient(0, stripH * 0.08, 0, stripH * 0.36);
    sheen.addColorStop(0, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.11)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, stripH * 0.08, stripW, stripH * 0.28);

    // Fine horizontal PVC extrusion micro-grooves
    const grooveCount = 7;
    for (let i = 1; i < grooveCount; i++) {
      const gy = (stripH / grooveCount) * i;
      ctx.fillStyle = pal.groove;
      ctx.fillRect(0, gy, stripW, 1);
      ctx.fillStyle = pal.grooveDark;
      ctx.fillRect(0, gy + 1, stripW, 0.7);
    }

    // Subtle surface grain / craft texture
    const pattern = getGrainPattern(ctx);
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.28 + craft * 0.34;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, stripW, stripH);
      ctx.restore();
    }

    // Optional peel-tab vertical kiss-cut score near right edge
    if (peelTab && stripW > pxPerMm * 14) {
      const tabX = stripW - pxPerMm * 2.8;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(tabX, stripH * 0.06, Math.max(1, stripH * 0.018), stripH * 0.88);
      ctx.fillStyle = pal.stressEdge;
      ctx.fillRect(tabX + Math.max(1, stripH * 0.018), stripH * 0.08, Math.max(0.8, stripH * 0.014), stripH * 0.84);
      // Tiny stress whitening edge on right cut shear lip
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(stripW - stripH * 0.035, 0, stripH * 0.035, stripH);
      ctx.restore();
    }

    // Subtle top/bottom inner vinyl bevel rim
    roundedRectPath(ctx, 0.7, 0.7, stripW - 1.4, stripH - 1.4, Math.max(1, cornerR - 0.5));
    ctx.lineWidth = Math.max(1, stripH * 0.022);
    ctx.strokeStyle = pal.edgeHi;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cornerR, stripH - 0.8);
    ctx.lineTo(stripW - cornerR, stripH - 0.8);
    ctx.lineWidth = Math.max(1, stripH * 0.026);
    ctx.strokeStyle = pal.edgeLo;
    ctx.stroke();

    // Embossed letters: multi-pass stress-whitened PVC relief
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const baseCenterY = stripH * 0.525;
    const scale = stripH / 76;

    for (const item of layout.items) {
      if (item.space) continue;
      const cx = item.x + item.w / 2;
      const cy = baseCenterY + item.dy;
      const isFlash = item.index === flashIndex && flashAmount > 0;
      const p = Math.min(1, item.pressure + (isFlash ? flashAmount * 0.14 : 0));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(item.rot);
      ctx.font = item.font;

      const drawX = -item.w / 2;
      const drawY = 0;

      // 1) Broad soft recessed shadow around the stretched ridge (bottom-right)
      ctx.save();
      ctx.globalAlpha = 0.72 * p;
      ctx.fillStyle = pal.letterShade;
      ctx.shadowColor = 'rgba(0,0,0,0.62)';
      ctx.shadowBlur = 2.6 * scale;
      ctx.shadowOffsetX = 1.4 * scale;
      ctx.shadowOffsetY = 2.0 * scale;
      ctx.fillText(item.ch, drawX + 0.7 * scale, drawY + 1.0 * scale);
      ctx.restore();

      // 2) Stressed translucent halo (plastic stretching slope)
      ctx.save();
      ctx.globalAlpha = 0.55 * p;
      ctx.lineWidth = (item.wide ? 2.6 : 3.2) * scale;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.letterHalo;
      ctx.strokeText(item.ch, drawX, drawY);
      ctx.restore();

      // 3) Top-left crisp specular highlight rim (overhead drafting lamp)
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.92 * p + (isFlash ? 0.15 : 0));
      ctx.fillStyle = pal.letterHi;
      ctx.fillText(item.ch, drawX - 0.8 * scale, drawY - 0.95 * scale);
      ctx.restore();

      // 4) Bottom-right inner shoulder dark cut
      ctx.save();
      ctx.globalAlpha = 0.42 * p;
      ctx.lineWidth = 0.9 * scale;
      ctx.strokeStyle = pal.letterShade;
      ctx.strokeText(item.ch, drawX + 0.45 * scale, drawY + 0.55 * scale);
      ctx.restore();

      // 5) Raised milky-white embossed plateau fill
      ctx.save();
      ctx.globalAlpha = Math.min(1, (0.91 + (isFlash ? 0.09 : 0)) * p);
      ctx.fillStyle = isFlash ? '#ffffff' : pal.letterFill;
      ctx.fillText(item.ch, drawX, drawY);
      ctx.restore();

      // 6) Tiny subtle center ridge sheen stroke for Latin characters
      if (!item.wide) {
        ctx.save();
        ctx.globalAlpha = 0.18 * craft;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.65 * scale;
        ctx.strokeText(item.ch, drawX - 0.25 * scale, drawY - 0.25 * scale);
        ctx.restore();
      }

      ctx.restore();
    }

    // Optional live anvil cursor indicator (only shown on workbench, never exported/printed)
    if (cursorIndex >= 0 && options.showCursor) {
      let cx = layout.padStart;
      if (layout.items.length) {
        if (layout.items[0].isWholeRun) {
          const run = layout.items[0];
          cx = cursorIndex === 0 ? run.x - stripH * 0.04 : run.x + run.w + stripH * 0.08;
        } else if (cursorIndex <= 0) {
          cx = layout.padStart - stripH * 0.04;
        } else {
          const clamped = Math.min(cursorIndex, layout.items.length);
          const prev = layout.items[clamped - 1];
          cx = prev.x + prev.w + (clamped === layout.items.length ? stripH * 0.08 : stripH * 0.04);
        }
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = Math.max(1.5, stripH * 0.024);
      ctx.beginPath();
      ctx.moveTo(cx, stripH * 0.22);
      ctx.lineTo(cx, stripH * 0.78);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end clip
    ctx.restore(); // end translate
    return layout;
  }

  function renderTransparentPngBlob(text, options = {}) {
    if (typeof document === 'undefined') return Promise.reject(Error('Canvas unavailable'));
    const color = options.color || 'black';
    const widthMm = options.widthMm === 12 ? 12 : 9;
    const craft = options.craft || 'subtle';
    const pxHeight = Math.round(widthMm * 28); // ~252px or ~336px height (~700+ DPI crispness!)
    const probe = document.createElement('canvas');
    const pctx = probe.getContext('2d');
    const layout = measureTapeStrip(text || ' ', { widthMm, pxHeight, craft, ctx: pctx });
    const padX = Math.round(pxHeight * 0.22);
    const padTop = Math.round(pxHeight * 0.16);
    const padBot = Math.round(pxHeight * 0.30); // preserve realistic drop shadow alpha
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(layout.totalWidth + padX * 2);
    canvas.height = Math.ceil(pxHeight + padTop + padBot);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTapeStrip(ctx, text || ' ', {
      color, widthMm, craft, pxHeight,
      x: padX, y: padTop,
      showShadow: true, peelTab: true, showCursor: false
    });
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(Error('PNG export failed'));
      }, 'image/png');
    });
  }

  function planA4Layout(items, options = {}) {
    const copies = Math.max(1, Math.min(8, Number(options.copies) || 1));
    const expanded = [];
    for (const item of items) {
      for (let c = 0; c < copies; c++) expanded.push(item);
    }
    let measureCtx = options.ctx || null;
    if (!measureCtx && typeof document !== 'undefined') {
      try {
        const probe = document.createElement('canvas');
        measureCtx = probe.getContext('2d');
      } catch {}
    }
    const maxW = A4_MM.width - A4_MM.margin * 2;
    const maxY = A4_MM.height - A4_MM.margin;
    const placements = [];
    let curX = A4_MM.margin;
    let curY = A4_MM.margin;
    let rowH = 0;
    let page = 0;

    for (const item of expanded) {
      const wMm = item.widthMm === 12 ? 12 : 9;
      const m = measureTapeStrip(item.text || ' ', {
        widthMm: wMm,
        pxHeight: wMm * 8,
        craft: item.craft,
        ctx: measureCtx
      });
      const stripWmm = Math.min(maxW, m.lengthMm);
      if (curX > A4_MM.margin && curX + stripWmm > A4_MM.margin + maxW) {
        curX = A4_MM.margin;
        curY += rowH + A4_MM.gapY;
        rowH = 0;
      }
      if (curY + wMm > maxY) {
        page++;
        curX = A4_MM.margin;
        curY = A4_MM.margin;
        rowH = 0;
      }
      placements.push({
        page,
        xMm: curX,
        yMm: curY,
        wMm: stripWmm,
        hMm: wMm,
        clipped: m.lengthMm > maxW,
        item
      });
      curX += stripWmm + A4_MM.gapX;
      if (wMm > rowH) rowH = wMm;
    }
    return {
      pageCount: placements.length ? page + 1 : 1,
      placements,
      pageMm: { ...A4_MM }
    };
  }

  function drawCropMarks(ctx, x, y, w, h, len, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, len * 0.08);
    ctx.beginPath();
    // TL
    ctx.moveTo(x - len * 0.3, y); ctx.lineTo(x - len * 0.3 - len, y);
    ctx.moveTo(x, y - len * 0.3); ctx.lineTo(x, y - len * 0.3 - len);
    // TR
    ctx.moveTo(x + w + len * 0.3, y); ctx.lineTo(x + w + len * 0.3 + len, y);
    ctx.moveTo(x + w, y - len * 0.3); ctx.lineTo(x + w, y - len * 0.3 - len);
    // BL
    ctx.moveTo(x - len * 0.3, y + h); ctx.lineTo(x - len * 0.3 - len, y + h);
    ctx.moveTo(x, y + h + len * 0.3); ctx.lineTo(x, y + h + len * 0.3 + len);
    // BR
    ctx.moveTo(x + w + len * 0.3, y + h); ctx.lineTo(x + w + len * 0.3 + len, y + h);
    ctx.moveTo(x + w, y + h + len * 0.3); ctx.lineTo(x + w, y + h + len * 0.3 + len);
    ctx.stroke();
    ctx.restore();
  }

  function renderA4SheetCanvas(canvas, items, options = {}) {
    const pxPerMm = options.pxPerMm || 4;
    const cropMarks = options.cropMarks !== false;
    const targetPage = options.page || 0;
    canvas.width = Math.round(A4_MM.width * pxPerMm);
    canvas.height = Math.round(A4_MM.height * pxPerMm);
    const ctx = canvas.getContext('2d');
    const plan = planA4Layout(items, { ...options, ctx });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle paper margin hairline for on-screen preview only
    if (options.showMarginGuide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      const m = A4_MM.margin * pxPerMm;
      ctx.strokeRect(m, m, canvas.width - m * 2, canvas.height - m * 2);
      ctx.restore();
    }

    let renderedCount = 0;
    for (const p of plan.placements) {
      if (p.page !== targetPage) continue;
      const x = p.xMm * pxPerMm;
      const y = p.yMm * pxPerMm;
      const h = p.hMm * pxPerMm;
      const w = p.wMm * pxPerMm;
      drawTapeStrip(ctx, p.item.text || ' ', {
        color: p.item.color,
        widthMm: p.item.widthMm,
        craft: p.item.craft || 'subtle',
        pxHeight: h,
        x, y,
        forcedWidth: w,
        fitWidth: true,
        showShadow: false,
        peelTab: true,
        showCursor: false
      });
      if (cropMarks) {
        drawCropMarks(ctx, x, y, w, h, 2.2 * pxPerMm, 'rgba(60,64,62,0.55)');
      }
      renderedCount++;
    }

    return { pageCount: plan.pageCount, renderedCount, placements: plan.placements, pxPerMm };
  }

  const api = {
    TAPE_PALETTES,
    COLOR_IDS,
    A4_MM,
    MM_TO_PX_300DPI,
    splitGlyphs,
    measureTapeStrip,
    drawTapeStrip,
    renderTransparentPngBlob,
    planA4Layout,
    renderA4SheetCanvas
  };

  if (typeof window !== 'undefined') window.EmbossRender = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
