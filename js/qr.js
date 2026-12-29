/**
 * HUB DE JOGOS - GERADOR DE QR CODE SVG 100% LOCAL (ZERO DEPENDÊNCIAS)
 * Suporta Byte Mode (UTF-8), versões 1 a 6, correção de erro Nível L (Reed-Solomon GF(256)).
 * Capacidade: até 134 bytes (suficiente para links de convite ?pin=123456).
 */

const HubQR = (() => {
  // Tabelas oficiais ISO/IEC 18004 para Nível L (versões 1..6)
  // [dataCodewords, ecCodewordsPerBlock, numBlocks]
  const VERSION_SPECS = {
    1: { size: 21, dataBytes: 19, ecPerBlock: 7, blocks: 1, align: [] },
    2: { size: 25, dataBytes: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
    3: { size: 29, dataBytes: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
    4: { size: 33, dataBytes: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
    5: { size: 37, dataBytes: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
    6: { size: 41, dataBytes: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] }
  };

  // Tabelas GF(256) com polinômio primitivo 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function polyMul(p, q) {
    const out = new Uint8Array(p.length + q.length - 1);
    for (let i = 0; i < p.length; i++) {
      for (let j = 0; j < q.length; j++) {
        out[i + j] ^= gfMul(p[i], q[j]);
      }
    }
    return out;
  }

  function rsGenerator(degree) {
    let g = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      g = polyMul(g, new Uint8Array([1, EXP[i]]));
    }
    return g;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(String(str)));
    }
    const out = [];
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      let c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function chooseVersion(byteLen) {
    // Byte mode header: 4 bits mode + 8 bits length = 12 bits (2 bytes overhead max)
    const needed = byteLen + 2;
    for (let v = 1; v <= 6; v++) {
      if (VERSION_SPECS[v].dataBytes >= needed) return v;
    }
    throw new Error(`Texto longo demais para QR compacto (${byteLen} bytes)`);
  }

  function buildCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    bytes.forEach((b) => pushBits(b, 8));

    const maxBits = spec.dataBytes * 8;
    const terminator = Math.min(4, maxBits - bits.length);
    pushBits(0, terminator);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      data.push(val);
    }

    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (data.length < spec.dataBytes) {
      data.push(pads[pIdx % 2]);
      pIdx++;
    }

    // Divide em blocos (v6 tem 2 blocos de 68 bytes)
    const blockLen = spec.dataBytes / spec.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = new Uint8Array(data.slice(b * blockLen, (b + 1) * blockLen));
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
    }

    const finalBytes = [];
    for (let i = 0; i < blockLen; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
    }
    return finalBytes;
  }

  function createMatrix(size) {
    const modules = Array.from({ length: size }, () => new Int8Array(size));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));
    return { size, modules, reserved };
  }

  function setFunction(mat, r, c, dark) {
    mat.modules[r][c] = dark ? 1 : 0;
    mat.reserved[r][c] = 1;
  }

  function placeFinder(mat, top, left) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= mat.size || c >= mat.size) continue;
        const inBorder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isDark =
          inBorder &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunction(mat, r, c, isDark);
      }
    }
  }

  function placeAlignment(mat, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        setFunction(mat, r, c, dark);
      }
    }
  }

  function reserveFormatBits(mat) {
    const n = mat.size;
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        mat.reserved[8][i] = 1;
        mat.reserved[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      mat.reserved[8][n - 1 - i] = 1;
      mat.reserved[n - 1 - i][8] = 1;
    }
    setFunction(mat, n - 8, 8, true); // dark module
  }

  function computeFormatBits(ecLevelBits, maskId) {
    // EC L = 0b01
    let data = (ecLevelBits << 3) | maskId;
    let rem = data << 10;
    const poly = 0b10100110111;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= poly << (i - 10);
    }
    return ((data << 10) | rem) ^ 0b101010000010010;
  }

  function applyFormatBits(mat, maskId) {
    const bits = computeFormatBits(0b01, maskId);
    const n = mat.size;
    for (let i = 0; i < 15; i++) {
      const bit = (bits >>> i) & 1;
      // Vertical + horizontal copy 1
      if (i < 6) mat.modules[i][8] = bit;
      else if (i < 8) mat.modules[i + 1][8] = bit;
      else mat.modules[n - 15 + i][8] = bit;

      if (i < 8) mat.modules[8][n - 1 - i] = bit;
      else if (i < 9) mat.modules[8][15 - i] = bit;
      else mat.modules[8][14 - i] = bit;
    }
  }

  function maskFn(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeData(mat, codewords, maskId) {
    const n = mat.size;
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = n - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const r = upward ? n - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (mat.reserved[r][c]) continue;
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          if (maskFn(maskId, r, c)) dark = !dark;
          mat.modules[r][c] = dark ? 1 : 0;
        }
      }
      upward = !upward;
    }
  }

  function penaltyScore(mat) {
    const n = mat.size;
    const m = mat.modules;
    let score = 0;
    // Regra 1: corridas horizontais e verticais >= 5
    for (let i = 0; i < n; i++) {
      let runH = 1, runV = 1;
      for (let j = 1; j < n; j++) {
        if (m[i][j] === m[i][j - 1]) runH++;
        else { if (runH >= 5) score += 3 + (runH - 5); runH = 1; }
        if (m[j][i] === m[j - 1][i]) runV++;
        else { if (runV >= 5) score += 3 + (runV - 5); runV = 1; }
      }
      if (runH >= 5) score += 3 + (runH - 5);
      if (runV >= 5) score += 3 + (runV - 5);
    }
    // Regra 2: blocos 2x2
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }
    // Regra 4: proporção de módulos escuros
    let dark = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) dark++;
    const pct = Math.floor((Math.abs(dark * 100 / (n * n) - 50)) / 5);
    score += pct * 10;
    return score;
  }

  function buildBaseMatrix(spec) {
    const mat = createMatrix(spec.size);
    placeFinder(mat, 0, 0);
    placeFinder(mat, 0, spec.size - 7);
    placeFinder(mat, spec.size - 7, 0);
    // Timing patterns
    for (let i = 8; i < spec.size - 8; i++) {
      setFunction(mat, 6, i, i % 2 === 0);
      setFunction(mat, i, 6, i % 2 === 0);
    }
    // Alignment patterns
    if (spec.align.length >= 2) {
      for (const r of spec.align) {
        for (const c of spec.align) {
          if (mat.reserved[r][c]) continue;
          placeAlignment(mat, r, c);
        }
      }
    }
    reserveFormatBits(mat);
    return mat;
  }

  function encodeMatrix(text) {
    const bytes = utf8Bytes(text);
    const version = chooseVersion(bytes.length);
    const spec = VERSION_SPECS[version];
    const codewords = buildCodewords(bytes, spec);

    let bestMat = null;
    let bestScore = Infinity;
    for (let maskId = 0; maskId < 8; maskId++) {
      const mat = buildBaseMatrix(spec);
      placeData(mat, codewords, maskId);
      applyFormatBits(mat, maskId);
      const s = penaltyScore(mat);
      if (s < bestScore) {
        bestScore = s;
        bestMat = mat;
      }
    }
    return bestMat;
  }

  function toSvg(text, options = {}) {
    const size = options.size || 184;
    const fg = options.fg || "#15112b";
    const bg = options.bg || "#ffffff";
    const quiet = typeof options.quiet === "number" ? options.quiet : 4;
    const mat = encodeMatrix(text);
    const viewSize = mat.size + quiet * 2;
    let d = "";
    for (let r = 0; r < mat.size; r++) {
      for (let c = 0; c < mat.size; c++) {
        if (mat.modules[r][c]) {
          d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" ` +
      `width="${size}" height="${size}" role="img" aria-label="QR Code da sala" ` +
      `shape-rendering="crispEdges">` +
      `<rect width="${viewSize}" height="${viewSize}" fill="${bg}"/>` +
      `<path d="${d}" fill="${fg}"/>` +
      `</svg>`
    );
  }

  return { encodeMatrix, toSvg };
})();

if (typeof window !== "undefined") {
  window.HubQR = HubQR;
}
