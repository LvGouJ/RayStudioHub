(function () {
  'use strict';
  const lab = globalThis.SciFigLab = globalThis.SciFigLab || {};

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function hexToRgb(hex) {
    const raw = String(hex || '').trim().replace(/^#/, '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 0, g: 0, b: 0 };
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16)
    };
  }

  function rgbToHex({ r, g, b }) {
    const part = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${part(r)}${part(g)}${part(b)}`;
  }

  function srgbToLinear(c) {
    const u = clamp(c, 0, 1);
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  }

  function linearToSrgb(c) {
    const u = clamp(c, 0, 1);
    return u <= 0.0031308 ? 12.92 * u : 1.055 * (u ** (1 / 2.4)) - 0.055;
  }

  function rgbToXyz(rgb) {
    const r = srgbToLinear(rgb.r / 255);
    const g = srgbToLinear(rgb.g / 255);
    const b = srgbToLinear(rgb.b / 255);
    return {
      x: 0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
      y: 0.2126729 * r + 0.7151522 * g + 0.0721750 * b,
      z: 0.0193339 * r + 0.1191920 * g + 0.9503041 * b
    };
  }

  function xyzToLab({ x, y, z }) {
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
    const fx = f(x / 0.95047);
    const fy = f(y / 1.0);
    const fz = f(z / 1.08883);
    return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
  }

  function rgbToLab(rgb) {
    return xyzToLab(rgbToXyz(rgb));
  }

  // Sharma et al. (2005) exact CIEDE2000 perceptual color difference (kL = kC = kH = 1).
  function deltaE2000(lab1, lab2) {
    const rad = Math.PI / 180;
    const deg = 180 / Math.PI;
    const c1 = Math.hypot(lab1.a, lab1.b);
    const c2 = Math.hypot(lab2.a, lab2.b);
    const cBar = (c1 + c2) / 2;
    const cBar7 = cBar ** 7;
    const g = 0.5 * (1 - Math.sqrt(cBar7 / (cBar7 + 25 ** 7)));
    const a1p = (1 + g) * lab1.a;
    const a2p = (1 + g) * lab2.a;
    const c1p = Math.hypot(a1p, lab1.b);
    const c2p = Math.hypot(a2p, lab2.b);
    const hPrime = (b, ap) => (Math.abs(b) < 1e-12 && Math.abs(ap) < 1e-12 ? 0 : ((Math.atan2(b, ap) * deg) + 360) % 360);
    const h1p = hPrime(lab1.b, a1p);
    const h2p = hPrime(lab2.b, a2p);

    const dLp = lab2.L - lab1.L;
    const dCp = c2p - c1p;
    let dhp = 0;
    if (c1p * c2p > 1e-12) {
      const diff = h2p - h1p;
      if (Math.abs(diff) <= 180) dhp = diff;
      else if (diff > 180) dhp = diff - 360;
      else dhp = diff + 360;
    }
    const dHp = 2 * Math.sqrt(c1p * c2p) * Math.sin((dhp / 2) * rad);

    const lBarP = (lab1.L + lab2.L) / 2;
    const cBarP = (c1p + c2p) / 2;
    let hBarP = h1p + h2p;
    if (c1p * c2p > 1e-12) {
      if (Math.abs(h1p - h2p) <= 180) hBarP = (h1p + h2p) / 2;
      else if (h1p + h2p < 360) hBarP = (h1p + h2p + 360) / 2;
      else hBarP = (h1p + h2p - 360) / 2;
    }

    const T = 1 - 0.17 * Math.cos((hBarP - 30) * rad) + 0.24 * Math.cos((2 * hBarP) * rad)
      + 0.32 * Math.cos((3 * hBarP + 6) * rad) - 0.20 * Math.cos((4 * hBarP - 63) * rad);
    const dTheta = 30 * Math.exp(-(((hBarP - 275) / 25) ** 2));
    const cBarP7 = cBarP ** 7;
    const Rc = 2 * Math.sqrt(cBarP7 / (cBarP7 + 25 ** 7));
    const lDiffSq = (lBarP - 50) ** 2;
    const Sl = 1 + (0.015 * lDiffSq) / Math.sqrt(20 + lDiffSq);
    const Sc = 1 + 0.045 * cBarP;
    const Sh = 1 + 0.015 * cBarP * T;
    const Rt = -Math.sin(2 * dTheta * rad) * Rc;

    return Math.sqrt(
      (dLp / Sl) ** 2
      + (dCp / Sc) ** 2
      + (dHp / Sh) ** 2
      + Rt * (dCp / Sc) * (dHp / Sh)
    );
  }

  function relativeLuminance(rgb) {
    const r = srgbToLinear(rgb.r / 255);
    const g = srgbToLinear(rgb.g / 255);
    const b = srgbToLinear(rgb.b / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(rgb1, rgb2) {
    const l1 = relativeLuminance(rgb1);
    const l2 = relativeLuminance(rgb2);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
  }

  // Linear-RGB Viénot/Machado simulation matrices + luminance-preserving grayscale.
  const cvdMatrices = {
    normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
    grayscale: [[0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722], [0.2126, 0.7152, 0.0722]]
  };

  function simulateCVD(rgb, type = 'normal') {
    const matrix = cvdMatrices[type] || cvdMatrices.normal;
    if (type === 'normal') return { r: clamp(Math.round(rgb.r), 0, 255), g: clamp(Math.round(rgb.g), 0, 255), b: clamp(Math.round(rgb.b), 0, 255) };
    const lr = srgbToLinear(rgb.r / 255);
    const lg = srgbToLinear(rgb.g / 255);
    const lb = srgbToLinear(rgb.b / 255);
    return {
      r: clamp(Math.round(linearToSrgb(matrix[0][0] * lr + matrix[0][1] * lg + matrix[0][2] * lb) * 255), 0, 255),
      g: clamp(Math.round(linearToSrgb(matrix[1][0] * lr + matrix[1][1] * lg + matrix[1][2] * lb) * 255), 0, 255),
      b: clamp(Math.round(linearToSrgb(matrix[2][0] * lr + matrix[2][1] * lg + matrix[2][2] * lb) * 255), 0, 255)
    };
  }

  const distinctionModes = ['normal', 'protanopia', 'deuteranopia', 'tritanopia'];
  const minSafeDeltaE = 18;
  const minBgContrast = 3;

  function suggestAccessibleFix(hexList, index, bgHex = '#FFFFFF') {
    const originalRgb = hexToRgb(hexList[index]);
    const originalHex = rgbToHex(originalRgb);
    const bgRgb = hexToRgb(bgHex);
    const visionLabs = (rgb) => distinctionModes.map((mode) => rgbToLab(simulateCVD(rgb, mode)));
    const otherLabs = hexList.filter((_, i) => i !== index).map((hex) => visionLabs(hexToRgb(hex)));
    function measure(hex) {
      const rgb = hexToRgb(hex);
      const labs = visionLabs(rgb);
      const distances = otherLabs.map((other) => Math.min(...labs.map((value, i) => deltaE2000(value, other[i]))));
      const bgContrast = contrastRatio(rgb, bgRgb);
      const thresholds = [...distances.map((distance) => distance / minSafeDeltaE), bgContrast / minBgContrast];
      const deficit = thresholds.reduce((sum, value) => sum + Math.max(0, 1 - value), 0);
      return { hex, bgContrast, thresholds, deficit, minDeltaE: distances.length ? Math.min(...distances) : 0 };
    }

    const original = measure(originalHex);
    let best = original;
    if (original.deficit > 0) {
      const originalLab = rgbToLab(originalRgb);
      const chroma = Math.hypot(originalLab.a, originalLab.b);
      const hue = Math.atan2(originalLab.b, originalLab.a);
      const lightnesses = [originalLab.L, ...Array.from({ length: 51 }, (_, i) => i * 2)];
      const seen = new Set([originalHex]);
      let bestShift = Infinity;
      for (const L of lightnesses) {
        for (const C of chroma < 1 ? [0, 35] : [chroma]) {
          for (let offset = 0; offset < (C === 0 ? 1 : 24); offset += 1) {
            const h = hue + offset * Math.PI / 12;
            const hex = labToHex({ L, a: C * Math.cos(h), b: C * Math.sin(h) });
            if (seen.has(hex)) continue;
            seen.add(hex);
            const candidate = measure(hex);
            if (candidate.deficit >= original.deficit || candidate.deficit > best.deficit) continue;
            // Keep passing checks above threshold and avoid worsening existing problems.
            if (candidate.thresholds.some((value, i) => value < Math.min(1, original.thresholds[i]))) continue;
            const shift = deltaE2000(originalLab, rgbToLab(hexToRgb(hex)));
            if (candidate.deficit < best.deficit || shift < bestShift) {
              best = candidate;
              bestShift = shift;
            }
          }
        }
      }
    }
    return {
      originalHex,
      fixedHex: best.hex,
      improvedMinDeltaE: best.minDeltaE,
      bgContrast: best.bgContrast,
      changed: best.hex !== originalHex
    };
  }

  function labToHex({ L, a, b }) {
    const toXyz = (t) => t > 6 / 29 ? t ** 3 : (t - 4 / 29) * 108 / 841;
    const fy = (L + 16) / 116;
    const x = 0.95047 * toXyz(fy + a / 500);
    const y = toXyz(fy);
    const z = 1.08883 * toXyz(fy - b / 200);
    return rgbToHex({
      r: 255 * linearToSrgb(3.2404542 * x - 1.5371385 * y - 0.4985314 * z),
      g: 255 * linearToSrgb(-0.9692660 * x + 1.8760108 * y + 0.0415560 * z),
      b: 255 * linearToSrgb(0.0556434 * x - 0.2040259 * y + 1.0572252 * z)
    });
  }

  function auditPalette(hexList, bgHex = '#FFFFFF') {
    const bgRgb = hexToRgb(bgHex);
    const colors = hexList.map((hex) => {
      const rgb = hexToRgb(hex);
      return {
        hex: rgbToHex(rgb),
        rgb,
        lab: rgbToLab(rgb),
        luminance: relativeLuminance(rgb),
        bgContrast: contrastRatio(rgb, bgRgb)
      };
    });
    const modes = [...distinctionModes, 'grayscale'];
    const pairs = [];
    let minDeltaE = Infinity;
    for (let i = 0; i < colors.length; i += 1) {
      for (let j = i + 1; j < colors.length; j += 1) {
        const byMode = {};
        let worstMode = 'normal';
        let worstDe = Infinity;
        for (const mode of modes) {
          const de = deltaE2000(
            rgbToLab(simulateCVD(colors[i].rgb, mode)),
            rgbToLab(simulateCVD(colors[j].rgb, mode))
          );
          byMode[mode] = de;
          if (mode !== 'grayscale' && de < worstDe) {
            worstDe = de;
            worstMode = mode;
          }
        }
        if (worstDe < minDeltaE) minDeltaE = worstDe;
        const severity = worstDe < 10 ? 'danger' : worstDe < minSafeDeltaE ? 'warn' : 'pass';
        pairs.push({ i, j, hexA: colors[i].hex, hexB: colors[j].hex, byMode, worstMode, worstDe, severity });
      }
    }
    const lowContrastBg = colors.filter((c) => c.bgContrast < minBgContrast);
    const hasDanger = pairs.some((p) => p.severity === 'danger');
    const hasWarn = pairs.some((p) => p.severity === 'warn') || lowContrastBg.length > 0;
    const status = hasDanger ? 'danger' : hasWarn ? 'warn' : 'pass';
    return { colors, minDeltaE: Number.isFinite(minDeltaE) ? minDeltaE : 0, pairs, lowContrastBg, status };
  }

  function extractDominantColors(rgbaData, maxColors = 6) {
    if (!rgbaData?.length) return [];
    maxColors = Number.isFinite(maxColors) ? Math.max(0, Math.floor(maxColors)) : 6;
    if (!maxColors) return [];
    const buckets = new Map();
    let total = 0;
    const step = Math.max(1, Math.floor((rgbaData.length / 4) / 16000));
    for (let idx = 0; idx + 3 < rgbaData.length; idx += 4 * step) {
      const a = rgbaData[idx + 3];
      if (a < 128) continue;
      const r = rgbaData[idx];
      const g = rgbaData[idx + 1];
      const b = rgbaData[idx + 2];
      // Quantize into 5-bit buckets to keep histogram compact and deterministic.
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let entry = buckets.get(key);
      if (!entry) {
        entry = { rSum: 0, gSum: 0, bSum: 0, count: 0 };
        buckets.set(key, entry);
      }
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
      entry.count += 1;
      total += 1;
    }
    if (!total) return [];
    const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
    const merged = [];
    for (const item of sorted) {
      const rgb = {
        r: Math.round(item.rSum / item.count),
        g: Math.round(item.gSum / item.count),
        b: Math.round(item.bSum / item.count)
      };
      const lab = rgbToLab(rgb);
      const nearCluster = merged.find((m) => deltaE2000(m.lab, lab) < 12);
      if (nearCluster) {
        nearCluster.count += item.count;
      } else {
        merged.push({ rgb, lab, count: item.count });
      }
      if (merged.length >= maxColors * 2) break;
    }
    return merged
      .sort((a, b) => b.count - a.count)
      .slice(0, maxColors)
      .map((m) => ({
        hex: rgbToHex(m.rgb),
        rgb: m.rgb,
        share: m.count / total
      }));
  }

  const api = {
    hexToRgb, rgbToHex, srgbToLinear, linearToSrgb, rgbToXyz, xyzToLab, rgbToLab,
    deltaE2000, relativeLuminance, contrastRatio, simulateCVD, auditPalette, suggestAccessibleFix, extractDominantColors
  };
  lab.colorScience = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
