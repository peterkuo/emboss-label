// Original Emboss Label app icon: matte charcoal housing with crimson vinyl embossed strip.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo = 0, hi = 255) {
  return v < lo ? lo : v > hi ? hi : Math.round(v);
}

function mix(a, b, t) {
  return [
    clamp(a[0] + (b[0] - a[0]) * t),
    clamp(a[1] + (b[1] - a[1]) * t),
    clamp(a[2] + (b[2] - a[2]) * t)
  ];
}

function roundedBoxDist(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Segment distance helper for embossed "E" / geometric label bars
function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function letterDist(u, v) {
  // Normalized coords centered around tape strip: u in [-0.5, 0.5], v in [-0.5, 0.5]
  // Draw three crisp raised bars forming an embossed "L" / "A" / tactile mark: "E-L" -> clean geometric "A" + "B" -> classic "D" or crisp "LABEL" bars?
  // Let's draw crisp "E" and "M" or minimal raised bars? Actually a single clean embossed "A" + two dots looks ultra-iconic like Dymo!
  // Let's render crisp "A B" -> "E" + "B" -> better: "A" centered? Wait: "AB" or "01" is iconic! Let's render "AB" inside the red tape!
  // Even sharper at 180px: centered tactile embossed "A" + diamond dot + "1" or pure crisp geometric "A" in raised white!
  // Wait: "ABC" scaled nicely across the horizontal red strip reads unmistakably as a label maker!
  let d = 99;
  // Letter 'A' centered at u = -0.22
  const ax = -0.225;
  d = Math.min(d, segDist(u, v, ax - 0.06, 0.06, ax, -0.062));
  d = Math.min(d, segDist(u, v, ax, -0.062, ax + 0.06, 0.06));
  d = Math.min(d, segDist(u, v, ax - 0.036, 0.015, ax + 0.036, 0.015));
  // Letter 'B' centered at u = 0.0
  const bx = -0.035;
  d = Math.min(d, segDist(u, v, bx, -0.062, bx, 0.062));
  d = Math.min(d, segDist(u, v, bx, -0.062, bx + 0.055, -0.062));
  d = Math.min(d, segDist(u, v, bx + 0.055, -0.062, bx + 0.072, -0.032));
  d = Math.min(d, segDist(u, v, bx + 0.072, -0.032, bx + 0.055, -0.002));
  d = Math.min(d, segDist(u, v, bx, -0.002, bx + 0.058, -0.002));
  d = Math.min(d, segDist(u, v, bx + 0.058, -0.002, bx + 0.078, 0.03));
  d = Math.min(d, segDist(u, v, bx + 0.078, 0.03, bx + 0.058, 0.062));
  d = Math.min(d, segDist(u, v, bx, 0.062, bx + 0.058, 0.062));
  // Letter 'C' centered at u = +0.205
  const cx = 0.215;
  const cr = 0.062;
  const cd = Math.abs(Math.hypot(u - cx, v) - cr);
  if (u <= cx + 0.045 || Math.abs(v) > 0.025) d = Math.min(d, cd);
  d = Math.min(d, segDist(u, v, cx + 0.045, -0.042, cx + 0.045, -0.042));
  d = Math.min(d, segDist(u, v, cx + 0.045, 0.042, cx + 0.045, 0.042));
  return d;
}

function renderIcon(size) {
  const rowBytes = size * 3 + 1;
  const raw = Buffer.alloc(rowBytes * size);
  const bgTop = [44, 47, 45];
  const bgBot = [24, 26, 25];
  const redMain = [156, 46, 38];
  const redSheen = [184, 68, 59];
  const redDark = [104, 25, 20];
  const white = [247, 245, 239];
  const wheelTone = [56, 60, 58];
  const wheelRim = [74, 79, 76];

  for (let y = 0; y < size; y++) {
    raw[y * rowBytes] = 0;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size - 0.5;
      const v = (y + 0.5) / size - 0.5;
      let col = mix(bgTop, bgBot, (v + 0.5));

      // Subtle concentric rotary wheel silhouette peeking behind the strip
      const wr = Math.hypot(u, v - 0.08);
      if (wr < 0.37 && wr > 0.14) {
        const angle = Math.atan2(v - 0.08, u);
        const tick = Math.pow(Math.max(0, Math.cos(angle * 28)), 6);
        const ring = Math.max(0, 1 - Math.abs(wr - 0.355) / 0.015);
        const shade = Math.max(0, 1 - Math.abs(wr - 0.255) / 0.01) * 0.45;
        col = mix(col, wheelTone, 0.85);
        col = mix(col, wheelRim, ring * 0.55 + (wr > 0.32 ? tick * 0.35 : 0) + shade * 0.35);
      }

      // Soft shadow beneath horizontal embossed vinyl tape
      const sd = roundedBoxDist(u, v, 0, -0.005 + 0.022, 0.39, 0.132, 0.032);
      if (sd < 0.05) {
        const alpha = Math.max(0, Math.min(1, 1 - (sd + 0.01) / 0.06)) * 0.55;
        col = mix(col, [10, 10, 10], alpha);
      }

      // Red matte vinyl tape body
      const td = roundedBoxDist(u, v, 0, -0.01, 0.39, 0.128, 0.03);
      if (td < 0.006) {
        const tapeEdge = Math.max(0, Math.min(1, (0.004 - td) / 0.008));
        const sheen = Math.max(0, 1 - Math.abs(v + 0.06) / 0.075);
        let tape = mix(redMain, redSheen, sheen * 0.55);
        // Bottom bevel darkness
        if (v > 0.065) {
          tape = mix(tape, redDark, Math.min(1, (v - 0.065) / 0.055) * 0.75);
        }
        // Subtle extruded top highlight
        if (v < -0.105) {
          tape = mix(tape, [215, 118, 108], Math.min(1, (-0.105 - v) / 0.035) * 0.4);
        }

        // Embossed white letters ("ABC") with dark drop shadow + top highlight rim
        const lv = v + 0.01;
        const dMain = letterDist(u, lv);
        const dShadow = letterDist(u - 0.006, lv - 0.009);
        const dSpec = letterDist(u + 0.004, lv + 0.005);
        const stroke = 0.016;
        if (dShadow < stroke + 0.009) {
          const sa = Math.max(0, Math.min(1, (stroke + 0.009 - dShadow) / 0.012)) * 0.6;
          tape = mix(tape, [65, 12, 10], sa);
        }
        if (dSpec < stroke + 0.002) {
          const ha = Math.max(0, Math.min(1, (stroke + 0.002 - dSpec) / 0.008)) * 0.7;
          tape = mix(tape, [255, 255, 255], ha);
        }
        if (dMain < stroke + 0.004) {
          const fa = Math.max(0, Math.min(1, (stroke + 0.004 - dMain) / 0.007));
          tape = mix(tape, white, fa * 0.96);
        }
        col = mix(col, tape, tapeEdge);
      }

      // Small classic brass/red indicator triangle pointing at tape from below
      const triY = v - 0.165;
      if (triY >= -0.025 && triY <= 0.032) {
        const halfW = (triY + 0.025) * 0.58;
        const ad = Math.abs(u) - halfW;
        if (ad < 0.005) {
          const a = Math.max(0, Math.min(1, (0.004 - ad) / 0.006));
          col = mix(col, [232, 224, 206], a * 0.9);
        }
      }

      const idx = y * rowBytes + 1 + x * 3;
      raw[idx] = col[0];
      raw[idx + 1] = col[1];
      raw[idx + 2] = col[2];
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync('icons/app-' + n + '.png', renderIcon(n));
}
console.log('Generated custom Emboss Label icons: 180, 192, 512');
