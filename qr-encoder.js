/**
 * QR Code Studio — Pure JavaScript ISO/IEC 18004 QR Code Matrix Encoder
 * Zero external dependencies. Supports Versions 1–40, Error Correction L/M/Q/H,
 * automatic Numeric / Alphanumeric / UTF-8 Byte mode selection, Reed-Solomon
 * GF(256) error correction, block interleaving, BCH format/version encoding,
 * and full 8-mask penalty evaluation.
 */
(function (global) {
  'use strict';

  /**
   * Error correction level descriptors.
   * `ordinal` indexes into the ISO/IEC 18004 Table 9 lookup arrays.
   * `formatBits` matches ISO/IEC 18004 Table 12 (L=01, M=00, Q=11, H=10).
   */
  const EC_LEVELS = {
    L: { key: 'L', ordinal: 0, formatBits: 1, label: 'L (7%)', pct: 7 },
    M: { key: 'M', ordinal: 1, formatBits: 0, label: 'M (15%)', pct: 15 },
    Q: { key: 'Q', ordinal: 2, formatBits: 3, label: 'Q (25%)', pct: 25 },
    H: { key: 'H', ordinal: 3, formatBits: 2, label: 'H (30%)', pct: 30 },
  };

  /**
   * ISO/IEC 18004 Table 9 — Reed-Solomon EC codewords per block.
   * Indexed by [ecLevel.ordinal][version] (index 0 unused).
   */
  const ECC_CODEWORDS_PER_BLOCK = [
    // L
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // M
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    // Q
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    // H
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ];

  /**
   * ISO/IEC 18004 Table 9 — Total number of error correction blocks.
   * Indexed by [ecLevel.ordinal][version] (index 0 unused).
   */
  const NUM_ERROR_CORRECTION_BLOCKS = [
    // L
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    // M
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    // Q
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    // H
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ];

  /**
   * ISO/IEC 18004 Annex E Table E.1 — Alignment pattern center coordinates.
   */
  const ALIGNMENT_TABLE = [
    [], // 0 unused
    [], // 1
    [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], // 2..6
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], // 7..13
    [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], // 14..20
    [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], // 21..27
    [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], // 28..34
    [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170], // 35..40
  ];

  const ALPHANUMERIC_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const NUMERIC_REGEX = /^[0-9]+$/;
  const ALPHANUMERIC_REGEX = /^[0-9A-Z $%*+\-./:]+$/;

  const PENALTY_N1 = 3;
  const PENALTY_N2 = 3;
  const PENALTY_N3 = 40;
  const PENALTY_N4 = 10;

  // GF(256) exp/log lookup tables with primitive polynomial 0x11D.
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGaloisField() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) {
        x ^= 0x11d;
      }
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsComputeDivisor(degree) {
    const result = new Uint8Array(degree);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) {
          result[j] ^= result[j + 1];
        }
      }
      root = gfMul(root, 2);
    }
    return result;
  }

  function rsComputeRemainder(data, divisor) {
    const result = new Uint8Array(divisor.length);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (let j = 0; j < divisor.length; j++) {
        result[j] ^= gfMul(divisor[j], factor);
      }
    }
    return result;
  }

  function getNumRawDataModules(version) {
    let result = (16 * version + 128) * version + 64;
    if (version >= 2) {
      const numAlign = Math.floor(version / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (version >= 7) {
        result -= 36;
      }
    }
    return result;
  }

  function getNumDataCodewords(version, ecLevel) {
    const rawCodewords = Math.floor(getNumRawDataModules(version) / 8);
    const eccPerBlock = ECC_CODEWORDS_PER_BLOCK[ecLevel.ordinal][version];
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecLevel.ordinal][version];
    return rawCodewords - eccPerBlock * numBlocks;
  }

  class BitBuffer {
    constructor() {
      this.bits = [];
    }
    get length() {
      return this.bits.length;
    }
    append(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        this.bits.push((val >>> i) & 1);
      }
    }
    toBytes() {
      const bytes = new Uint8Array(Math.ceil(this.bits.length / 8));
      for (let i = 0; i < this.bits.length; i++) {
        if (this.bits[i]) {
          bytes[i >>> 3] |= 0x80 >>> (i & 7);
        }
      }
      return bytes;
    }
  }

  function getCharCountBits(modeName, version) {
    const tier = version <= 9 ? 0 : version <= 26 ? 1 : 2;
    if (modeName === 'NUMERIC') return [10, 12, 14][tier];
    if (modeName === 'ALPHANUMERIC') return [9, 11, 13][tier];
    return [8, 16, 16][tier];
  }

  function getModeIndicator(modeName) {
    if (modeName === 'NUMERIC') return 0x1;
    if (modeName === 'ALPHANUMERIC') return 0x2;
    return 0x4;
  }

  function stringToUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        const c2 = str.charCodeAt(++i);
        c = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(
          0xf0 | (c >> 18),
          0x80 | ((c >> 12) & 0x3f),
          0x80 | ((c >> 6) & 0x3f),
          0x80 | (c & 0x3f)
        );
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function makeSegment(text) {
    if (NUMERIC_REGEX.test(text)) {
      const bb = new BitBuffer();
      for (let i = 0; i < text.length; i += 3) {
        const chunk = text.slice(i, i + 3);
        bb.append(parseInt(chunk, 10), chunk.length * 3 + 1);
      }
      return { mode: 'NUMERIC', numChars: text.length, bits: bb.bits };
    }
    if (ALPHANUMERIC_REGEX.test(text)) {
      const bb = new BitBuffer();
      let i = 0;
      for (; i + 1 < text.length; i += 2) {
        const v1 = ALPHANUMERIC_CHARSET.indexOf(text[i]);
        const v2 = ALPHANUMERIC_CHARSET.indexOf(text[i + 1]);
        bb.append(v1 * 45 + v2, 11);
      }
      if (i < text.length) {
        bb.append(ALPHANUMERIC_CHARSET.indexOf(text[i]), 6);
      }
      return { mode: 'ALPHANUMERIC', numChars: text.length, bits: bb.bits };
    }
    const bytes = stringToUtf8Bytes(text);
    const bb = new BitBuffer();
    for (let i = 0; i < bytes.length; i++) {
      bb.append(bytes[i], 8);
    }
    return { mode: 'BYTE', numChars: bytes.length, bits: bb.bits };
  }

  function getBit(val, idx) {
    return ((val >>> idx) & 1) !== 0;
  }

  function addEccAndInterleave(dataBytes, version, ecLevel) {
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecLevel.ordinal][version];
    const blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecLevel.ordinal][version];
    const rawCodewords = Math.floor(getNumRawDataModules(version) / 8);
    const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
    const shortBlockLen = Math.floor(rawCodewords / numBlocks);

    const blocks = [];
    const rsDivisor = rsComputeDivisor(blockEccLen);
    let offset = 0;
    for (let i = 0; i < numBlocks; i++) {
      const dataLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
      const dat = dataBytes.subarray(offset, offset + dataLen);
      offset += dataLen;
      const ecc = rsComputeRemainder(dat, rsDivisor);
      blocks.push({ data: dat, ecc });
    }

    const result = new Uint8Array(rawCodewords);
    let k = 0;
    const maxDataLen = shortBlockLen - blockEccLen + 1;
    for (let i = 0; i < maxDataLen; i++) {
      for (let j = 0; j < blocks.length; j++) {
        if (i < blocks[j].data.length) {
          result[k++] = blocks[j].data[i];
        }
      }
    }
    for (let i = 0; i < blockEccLen; i++) {
      for (let j = 0; j < blocks.length; j++) {
        result[k++] = blocks[j].ecc[i];
      }
    }
    return result;
  }

  function getPenaltyScore(modules, size) {
    let penalty = 0;

    function finderPenaltyCountPatterns(runHistory) {
      const n = runHistory[1];
      if (n <= 0) return 0;
      const core =
        runHistory[2] === n &&
        runHistory[3] === n * 3 &&
        runHistory[4] === n &&
        runHistory[5] === n;
      if (!core) return 0;
      const matchLeft = runHistory[0] >= n * 4 && runHistory[6] >= n;
      const matchRight = runHistory[6] >= n * 4 && runHistory[0] >= n;
      return (matchLeft ? 1 : 0) + (matchRight ? 1 : 0);
    }

    function pushRunHistory(run, history) {
      if (history[0] === 0) run += size;
      history.pop();
      history.unshift(run);
    }

    // Horizontal scan (N1 + N3)
    for (let y = 0; y < size; y++) {
      let runColor = false;
      let runX = 0;
      const runHistory = [0, 0, 0, 0, 0, 0, 0];
      const row = modules[y];
      for (let x = 0; x < size; x++) {
        if (row[x] === runColor) {
          runX++;
          if (runX === 5) penalty += PENALTY_N1;
          else if (runX > 5) penalty++;
        } else {
          pushRunHistory(runX, runHistory);
          if (!runColor) {
            penalty += finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
          }
          runColor = row[x];
          runX = 1;
        }
      }
      if (runColor) {
        pushRunHistory(runX, runHistory);
        runX = 0;
      }
      pushRunHistory(runX + size, runHistory);
      penalty += finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
    }

    // Vertical scan (N1 + N3)
    for (let x = 0; x < size; x++) {
      let runColor = false;
      let runY = 0;
      const runHistory = [0, 0, 0, 0, 0, 0, 0];
      for (let y = 0; y < size; y++) {
        if (modules[y][x] === runColor) {
          runY++;
          if (runY === 5) penalty += PENALTY_N1;
          else if (runY > 5) penalty++;
        } else {
          pushRunHistory(runY, runHistory);
          if (!runColor) {
            penalty += finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
          }
          runColor = modules[y][x];
          runY = 1;
        }
      }
      if (runColor) {
        pushRunHistory(runY, runHistory);
        runY = 0;
      }
      pushRunHistory(runY + size, runHistory);
      penalty += finderPenaltyCountPatterns(runHistory) * PENALTY_N3;
    }

    // Rule N2: 2x2 blocks of identical color
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x];
        if (
          c === modules[y][x + 1] &&
          c === modules[y + 1][x] &&
          c === modules[y + 1][x + 1]
        ) {
          penalty += PENALTY_N2;
        }
      }
    }

    // Rule N4: balance of dark vs light modules
    let dark = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (modules[y][x]) dark++;
      }
    }
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    if (k > 0) penalty += k * PENALTY_N4;

    return penalty;
  }

  function applyMask(modules, isFunction, size, mask) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (isFunction[y][x]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (invert) {
          modules[y][x] = !modules[y][x];
        }
      }
    }
  }

  function drawFormatBits(modules, isFunction, size, ecLevel, mask) {
    const data = (ecLevel.formatBits << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
    }
    const bits = ((data << 10) | rem) ^ 0x5412;

    const setFunc = (x, y, isDark) => {
      modules[y][x] = isDark;
      isFunction[y][x] = true;
    };

    for (let i = 0; i <= 5; i++) setFunc(8, i, getBit(bits, i));
    setFunc(8, 7, getBit(bits, 6));
    setFunc(8, 8, getBit(bits, 7));
    setFunc(7, 8, getBit(bits, 8));
    for (let i = 9; i < 15; i++) setFunc(14 - i, 8, getBit(bits, i));

    for (let i = 0; i < 8; i++) setFunc(size - 1 - i, 8, getBit(bits, i));
    for (let i = 8; i < 15; i++) setFunc(8, size - 15 + i, getBit(bits, i));

    setFunc(8, size - 8, true);
  }

  function drawVersionBits(modules, isFunction, size, version) {
    if (version < 7) return;
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ (((rem >>> 11) & 1) * 0x1f25);
    }
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const color = getBit(bits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      modules[b][a] = color;
      isFunction[b][a] = true;
      modules[a][b] = color;
      isFunction[a][b] = true;
    }
  }

  function buildFunctionPatterns(version, size) {
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));

    const setFunc = (x, y, isDark) => {
      modules[y][x] = isDark;
      isFunction[y][x] = true;
    };

    for (let i = 0; i < size; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    const drawFinder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const xx = cx + dx;
          const yy = cy + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            const dist = Math.max(Math.abs(dx), Math.abs(dy));
            setFunc(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    };
    drawFinder(3, 3);
    drawFinder(size - 4, 3);
    drawFinder(3, size - 4);

    const alignPos = ALIGNMENT_TABLE[version];
    const numAlign = alignPos.length;
    for (let i = 0; i < numAlign; i++) {
      for (let j = 0; j < numAlign; j++) {
        const isCorner =
          (i === 0 && j === 0) ||
          (i === 0 && j === numAlign - 1) ||
          (i === numAlign - 1 && j === 0);
        if (isCorner) continue;
        const cx = alignPos[i];
        const cy = alignPos[j];
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }

    drawFormatBits(modules, isFunction, size, EC_LEVELS.L, 0);
    drawVersionBits(modules, isFunction, size, version);

    return { modules, isFunction };
  }

  function placeCodewords(modules, isFunction, size, codewords) {
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunction[y][x] && bitIdx < totalBits) {
            modules[y][x] = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
            bitIdx++;
          }
        }
      }
    }
  }

  function isInFinderPattern(x, y, size) {
    return (
      (x < 7 && y < 7) ||
      (x >= size - 7 && y < 7) ||
      (x < 7 && y >= size - 7)
    );
  }

  function encode(text, ecKey = 'M') {
    if (typeof text !== 'string' || text.length === 0) {
      throw new Error('Payload cannot be empty.');
    }
    const ecLevel = EC_LEVELS[ecKey] || EC_LEVELS.M;
    const seg = makeSegment(text);

    let version = 1;
    let dataCapacityBytes = 0;
    for (; version <= 40; version++) {
      const capBits = getNumDataCodewords(version, ecLevel) * 8;
      const neededBits = 4 + getCharCountBits(seg.mode, version) + seg.bits.length;
      if (neededBits <= capBits) {
        dataCapacityBytes = capBits / 8;
        break;
      }
    }
    if (version > 40) {
      throw new Error(`Payload exceeds maximum QR capacity for EC level ${ecLevel.key}.`);
    }

    const bb = new BitBuffer();
    bb.append(getModeIndicator(seg.mode), 4);
    bb.append(seg.numChars, getCharCountBits(seg.mode, version));
    for (let i = 0; i < seg.bits.length; i++) {
      bb.bits.push(seg.bits[i]);
    }

    const capBits = dataCapacityBytes * 8;
    bb.append(0, Math.min(4, capBits - bb.length));
    bb.append(0, (8 - (bb.length % 8)) % 8);
    for (let padByte = 0xec; bb.length < capBits; padByte ^= 0xec ^ 0x11) {
      bb.append(padByte, 8);
    }

    const dataBytes = bb.toBytes();
    const allCodewords = addEccAndInterleave(dataBytes, version, ecLevel);

    const size = version * 4 + 17;
    const { modules, isFunction } = buildFunctionPatterns(version, size);
    placeCodewords(modules, isFunction, size, allCodewords);

    let bestMask = 0;
    let minPenalty = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(modules, isFunction, size, m);
      drawFormatBits(modules, isFunction, size, ecLevel, m);
      const score = getPenaltyScore(modules, size);
      if (score < minPenalty) {
        minPenalty = score;
        bestMask = m;
      }
      applyMask(modules, isFunction, size, m);
    }

    applyMask(modules, isFunction, size, bestMask);
    drawFormatBits(modules, isFunction, size, ecLevel, bestMask);

    return {
      version,
      size,
      ecLevel,
      mask: bestMask,
      mode: seg.mode,
      modules,
      isFunction,
      isInFinder: (x, y) => isInFinderPattern(x, y, size),
    };
  }

  global.QREncoder = {
    encode,
    EC_LEVELS,
    ECC_CODEWORDS_PER_BLOCK,
    NUM_ERROR_CORRECTION_BLOCKS,
    ALIGNMENT_TABLE,
    getNumRawDataModules,
    getNumDataCodewords,
    _internals: {
      gfMul,
      rsComputeDivisor,
      rsComputeRemainder,
      getPenaltyScore,
      stringToUtf8Bytes,
      makeSegment,
      addEccAndInterleave,
    },
  };
})(window);
