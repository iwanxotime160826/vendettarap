/**
 * Vendetta QR Engine — Self-contained ISO/IEC 18004 QR Code generator
 * Supports Byte mode, Versions 1–8, ECC Level L (recovers ~7% damage)
 * Outputs crisp scannable SVG or Canvas without any external CDN dependency.
 */
(function (global) {
  'use strict';

  // GF(256) with primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version table for ECC Level L (single or multi-block per ISO/IEC 18004)
  // [totalCodewords, ecPerBlock, numBlocks, alignCenters]
  const VERSIONS_L = {
    1: { total: 26,  ec: 7,  blocks: 1, align: [] },
    2: { total: 44,  ec: 10, blocks: 1, align: [6, 18] },
    3: { total: 70,  ec: 15, blocks: 1, align: [6, 22] },
    4: { total: 100, ec: 20, blocks: 1, align: [6, 26] },
    5: { total: 134, ec: 26, blocks: 1, align: [6, 30] },
    6: { total: 172, ec: 18, blocks: 2, align: [6, 34] },
    7: { total: 196, ec: 20, blocks: 2, align: [6, 22, 38] },
    8: { total: 242, ec: 24, blocks: 2, align: [6, 24, 42] }
  };

  function encodeUTF8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return bytes;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 8; v++) {
      const info = VERSIONS_L[v];
      const dataCap = info.total - info.ec * info.blocks;
      // Mode indicator (4 bits) + char count (8 bits for v1-9) + data (8*byteLen bits)
      const neededBytes = Math.ceil((4 + 8 + byteLen * 8) / 8);
      if (neededBytes <= dataCap) return v;
    }
    return 8;
  }

  function buildCodewords(bytes, version) {
    const info = VERSIONS_L[version];
    const dataCap = info.total - info.ec * info.blocks;
    const maxBytes = dataCap - 2;
    const data = bytes.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(data.length, 8);
    for (const b of data) pushBits(b, 8);

    const totalBits = dataCap * 8;
    const term = Math.min(4, totalBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    const pads = [0xEC, 0x11];
    let p = 0;
    while (codewords.length < dataCap) {
      codewords.push(pads[p & 1]);
      p++;
    }

    // Split into blocks and compute RS EC
    const blockSize = Math.floor(dataCap / info.blocks);
    const extra = dataCap % info.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < info.blocks; b++) {
      const len = blockSize + (b >= info.blocks - extra ? 1 : 0);
      const blk = codewords.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(blk);
      ecBlocks.push(Array.from(rsEncode(Uint8Array.from(blk), info.ec)));
    }

    // Interleave data codewords
    const finalCW = [];
    const maxDataLen = blockSize + (extra > 0 ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < info.blocks; b++) {
        if (i < dataBlocks[b].length) finalCW.push(dataBlocks[b][i]);
      }
    }
    // Interleave EC codewords
    for (let i = 0; i < info.ec; i++) {
      for (let b = 0; b < info.blocks; b++) {
        finalCW.push(ecBlocks[b][i]);
      }
    }
    return finalCW;
  }

  function createMatrix(version) {
    const size = version * 4 + 17;
    const m = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const set = (r, c, val, isFixed = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      m[r][c] = val;
      if (isFixed) fixed[r][c] = 1;
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = tr + r, cc = tc + c;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          if (!inOuter) {
            set(rr, cc, 0);
          } else {
            const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
            const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
            set(rr, cc, onBorder || inCenter ? 1 : 0);
          }
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const align = VERSIONS_L[version].align;
    for (const ar of align) {
      for (const ac of align) {
        if ((ar === 6 && ac === 6) ||
            (ar === 6 && ac === size - 7) ||
            (ar === size - 7 && ac === 6)) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const isDark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
            set(ar + r, ac + c, isDark ? 1 : 0);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      set(6, i, i % 2 === 0 ? 1 : 0);
      set(i, 6, i % 2 === 0 ? 1 : 0);
    }

    // Dark module
    set(4 * version + 9, 8, 1);

    // Reserve format info areas
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        fixed[8][i] = 1;
        fixed[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      fixed[8][size - 1 - i] = 1;
      fixed[size - 1 - i][8] = 1;
    }

    // Reserve version info area for version >= 7
    if (version >= 7) {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 3; j++) {
          fixed[i][size - 11 + j] = 1;
          fixed[size - 11 + j][i] = 1;
        }
      }
    }

    return { m, fixed, size };
  }

  function bchFormatInfo(eccLevelBits, mask) {
    const data = (eccLevelBits << 3) | mask;
    let d = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    let d = version << 12;
    const poly = 0x1F25;
    for (let i = 17; i >= 12; i--) {
      if ((d >> i) & 1) d ^= poly << (i - 12);
    }
    return (version << 12) | d;
  }

  function applyFormatAndVersion(m, size, version, mask) {
    const fmt = bchFormatInfo(0b01, mask); // Level L = 01
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      // Top-left vertical
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[size - 15 + i][8] = bit;
      // Horizontal
      if (i < 8) m[8][size - i - 1] = bit;
      else if (i < 9) m[8][15 - i - 1 + 1] = bit;
      else m[8][15 - i - 1] = bit;
    }

    if (version >= 7) {
      const vinfo = bchVersionInfo(version);
      for (let i = 0; i < 18; i++) {
        const bit = (vinfo >> i) & 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        m[r][c] = bit;
        m[c][r] = bit;
      }
    }
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
      default: return false;
    }
  }

  function placeData(m, fixed, size, codewords, mask) {
    const bits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
    }
    let idx = 0;
    let up = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = up ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!fixed[r][c]) {
            let bit = idx < bits.length ? bits[idx++] : 0;
            if (maskFn(mask, r, c)) bit ^= 1;
            m[r][c] = bit;
          }
        }
      }
      up = !up;
    }
  }

  function penaltyScore(m, size) {
    let score = 0;
    // Rule 1: 5+ consecutive same color
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (m[r][c] === m[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (m[r][c] === m[r - 1][c]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) if (m[r][c] === 1) dark++;
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function generateMatrix(text) {
    const bytes = encodeUTF8(String(text));
    const version = pickVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);

    let bestMatrix = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const { m, fixed, size } = createMatrix(version);
      placeData(m, fixed, size, codewords, mask);
      applyFormatAndVersion(m, size, version, mask);
      const s = penaltyScore(m, size);
      if (s < bestScore) {
        bestScore = s;
        bestMatrix = m;
      }
    }
    return bestMatrix;
  }

  function renderSVG(text, opts = {}) {
    const sizePx = opts.size || 200;
    const margin = opts.margin ?? 3;
    const fg = opts.fg || '#070708';
    const bg = opts.bg || '#FFFFFF';
    const matrix = generateMatrix(text);
    const n = matrix.length;
    const total = n + margin * 2;
    let paths = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          paths += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${paths}" fill="${fg}"/></svg>`;
  }

  function drawToCanvas(ctx, text, x, y, sizePx, opts = {}) {
    const margin = opts.margin ?? 3;
    const fg = opts.fg || '#070708';
    const bg = opts.bg || '#FFFFFF';
    const matrix = generateMatrix(text);
    const n = matrix.length;
    const total = n + margin * 2;
    const cell = sizePx / total;
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.fillStyle = fg;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c] === 1) {
          ctx.fillRect(
            x + Math.floor((c + margin) * cell),
            y + Math.floor((r + margin) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  }

  global.VendettaQR = {
    generateMatrix,
    renderSVG,
    drawToCanvas
  };
})(window);
