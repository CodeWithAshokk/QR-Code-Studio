/**
 * QR Code Studio — Dual HTML5 Canvas & Vector SVG Renderer
 * Shares a single mathematical layout engine (`computeLayout`) so live Canvas
 * previews, raster PNG exports, and vector SVG exports are 100% identical.
 * Also includes WCAG contrast checking and real-time scannability analysis.
 */
(function (global) {
  'use strict';

  const LOGICAL_REF_SIZE = 512;

  function fmt(n) {
    return Number(n.toFixed(3)).toString();
  }

  function hexToRgb(hex) {
    let clean = String(hex || '#000000').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return { r: 0, g: 0, b: 0 };
    }
    const num = parseInt(clean, 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function mixHex(hex1, hex2, t = 0.5) {
    const a = hexToRgb(hex1);
    const b = hexToRgb(hex2);
    const r = Math.round(a.r + (b.r - a.r) * t);
    const g = Math.round(a.g + (b.g - a.g) * t);
    const bl = Math.round(a.b + (b.b - a.b) * t);
    return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const toLin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  }

  function contrastRatio(hexA, hexB) {
    const l1 = relativeLuminance(hexA);
    const l2 = relativeLuminance(hexB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function computeLinearGradientCoords(x, y, size, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const cx = x + size / 2;
    const cy = y + size / 2;
    const halfLen = (Math.abs(dx) + Math.abs(dy)) * (size / 2);
    return {
      x1: cx - dx * halfLen,
      y1: cy - dy * halfLen,
      x2: cx + dx * halfLen,
      y2: cy + dy * halfLen,
    };
  }

  function getEyeRadii(style, corner, size, isOuter, isHole) {
    if (style === 'square') return [0, 0, 0, 0];
    if (style === 'circle') {
      const r = size / 2;
      return [r, r, r, r];
    }
    if (style === 'rounded') {
      const r = isOuter ? size * (1.6 / 7) : isHole ? size * (0.95 / 5) : size * (0.75 / 3);
      return [r, r, r, r];
    }
    const r = isOuter ? size * (2.2 / 7) : isHole ? size * (1.3 / 5) : size * (0.95 / 3);
    if (corner === 'tl') return [r, r, 0, r];
    if (corner === 'tr') return [r, r, r, 0];
    return [r, 0, r, r];
  }

  function roundedRectPathD(x, y, w, h, radii) {
    const maxR = Math.min(w, h) / 2;
    const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r, maxR)));
    if (tl === 0 && tr === 0 && br === 0 && bl === 0) {
      return `M${fmt(x)},${fmt(y)}H${fmt(x + w)}V${fmt(y + h)}H${fmt(x)}Z`;
    }
    return [
      `M${fmt(x + tl)},${fmt(y)}`,
      `H${fmt(x + w - tr)}`,
      tr > 0 ? `A${fmt(tr)},${fmt(tr)} 0 0 1 ${fmt(x + w)},${fmt(y + tr)}` : '',
      `V${fmt(y + h - br)}`,
      br > 0 ? `A${fmt(br)},${fmt(br)} 0 0 1 ${fmt(x + w - br)},${fmt(y + h)}` : '',
      `H${fmt(x + bl)}`,
      bl > 0 ? `A${fmt(bl)},${fmt(bl)} 0 0 1 ${fmt(x)},${fmt(y + h - bl)}` : '',
      `V${fmt(y + tl)}`,
      tl > 0 ? `A${fmt(tl)},${fmt(tl)} 0 0 1 ${fmt(x + tl)},${fmt(y)}` : '',
      'Z',
    ].join('');
  }

  function traceRoundedRect(ctx, x, y, w, h, radii) {
    const maxR = Math.min(w, h) / 2;
    const [tl, tr, br, bl] = radii.map((r) => Math.max(0, Math.min(r, maxR)));
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.arcTo(x + w, y, x + w, y + tr, tr);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.arcTo(x, y + h, x, y + h - bl, bl);
    ctx.lineTo(x, y + tl);
    if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl);
    ctx.closePath();
  }

  function rectIntersectsBadge(mx, my, ms, badge) {
    const half = badge.size / 2 + badge.clearance;
    const rx = mx + ms / 2 - badge.cx;
    const ry = my + ms / 2 - badge.cy;
    const cellHalf = ms / 2;

    if (badge.shape === 'circle') {
      const dx = Math.max(0, Math.abs(rx) - cellHalf);
      const dy = Math.max(0, Math.abs(ry) - cellHalf);
      return dx * dx + dy * dy <= half * half;
    }

    const innerHalf = half - badge.clearRadius;
    const dx = Math.max(0, Math.abs(rx) - cellHalf - innerHalf);
    const dy = Math.max(0, Math.abs(ry) - cellHalf - innerHalf);
    if (badge.clearRadius <= 0) {
      return Math.abs(rx) - cellHalf < half && Math.abs(ry) - cellHalf < half;
    }
    return dx * dx + dy * dy <= badge.clearRadius * badge.clearRadius;
  }

  function computeLayout(qr, options, targetSize) {
    const pixelSize = targetSize || options.pixelSize || 1024;
    const quietZone = Math.max(0, Number(options.quietZone ?? 4));
    const moduleCount = qr.size;
    const totalModules = moduleCount + quietZone * 2;
    const moduleSize = pixelSize / totalModules;
    const origin = quietZone * moduleSize;
    const codeSize = moduleCount * moduleSize;

    const scale = pixelSize / LOGICAL_REF_SIZE;
    let logoBox = null;
    if (options.logo && options.logo.dataUrl) {
      const ratio = Math.min(0.28, Math.max(0.08, Number(options.logo.sizeRatio) || 0.2));
      const shape = options.logo.shape || 'rounded';
      const innerSize = codeSize * ratio;
      const exactPad = Math.max(0, Number(options.logo.padding ?? 8)) * scale;
      const badgeSize = shape === 'none' ? innerSize + exactPad * 1.2 : innerSize + exactPad * 2;
      const cx = origin + codeSize / 2;
      const cy = origin + codeSize / 2;
      const radius =
        shape === 'circle'
          ? badgeSize / 2
          : shape === 'rounded'
          ? badgeSize * 0.22
          : 0;
      const clearance = moduleSize * 0.18;
      logoBox = {
        cx,
        cy,
        x: cx - badgeSize / 2,
        y: cy - badgeSize / 2,
        size: badgeSize,
        innerX: cx - innerSize / 2,
        innerY: cy - innerSize / 2,
        innerSize,
        pad: exactPad,
        shape,
        radius,
        innerRadius:
          shape === 'circle'
            ? innerSize / 2
            : shape === 'rounded'
            ? Math.max(0, radius - exactPad)
            : 0,
        clearance,
        clearRadius: shape === 'circle' ? badgeSize / 2 + clearance : radius > 0 ? radius + clearance : 0,
        bgColor: options.logo.bgColor || '#ffffff',
        dataUrl: options.logo.dataUrl,
        imageEl: options.logo.imageEl || null,
      };
    }

    const clearedMask = new Uint8Array(moduleCount * moduleCount);
    let clearedCount = 0;
    let nonFinderCount = 0;
    for (let y = 0; y < moduleCount; y++) {
      for (let x = 0; x < moduleCount; x++) {
        if (qr.isInFinder(x, y)) continue;
        nonFinderCount++;
        if (logoBox) {
          const mx = origin + x * moduleSize;
          const my = origin + y * moduleSize;
          if (rectIntersectsBadge(mx, my, moduleSize, logoBox)) {
            clearedMask[y * moduleCount + x] = 1;
            clearedCount++;
          }
        }
      }
    }

    const eyes = [
      { corner: 'tl', x: origin, y: origin },
      { corner: 'tr', x: origin + (moduleCount - 7) * moduleSize, y: origin },
      { corner: 'bl', x: origin, y: origin + (moduleCount - 7) * moduleSize },
    ];

    const linearGrad = computeLinearGradientCoords(
      origin,
      origin,
      codeSize,
      Number(options.fgAngle ?? 135)
    );
    const radialGrad = {
      cx: origin + codeSize / 2,
      cy: origin + codeSize / 2,
      r: codeSize * 0.68,
    };

    return {
      pixelSize,
      quietZone,
      moduleCount,
      totalModules,
      moduleSize,
      origin,
      codeSize,
      eyes,
      linearGrad,
      radialGrad,
      logoBox,
      clearedMask,
      clearedCount,
      nonFinderCount,
    };
  }

  function createCanvasForegroundFill(ctx, layout, options) {
    if (options.fgType === 'linear') {
      const g = layout.linearGrad;
      const grad = ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
      grad.addColorStop(0, options.fgColor);
      grad.addColorStop(1, options.fgColor2);
      return grad;
    }
    if (options.fgType === 'radial') {
      const g = layout.radialGrad;
      const grad = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.r);
      grad.addColorStop(0, options.fgColor);
      grad.addColorStop(1, options.fgColor2);
      return grad;
    }
    return options.fgColor;
  }

  function drawImageContain(ctx, img, bx, by, bSize) {
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(bSize / natW, bSize / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const dx = bx + (bSize - drawW) / 2;
    const dy = by + (bSize - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function renderToCanvas(canvas, qr, options, displaySize) {
    const isHiDpiPreview = Boolean(displaySize);
    const targetLogical = displaySize || options.pixelSize || 1024;
    const dpr = isHiDpiPreview ? Math.min(window.devicePixelRatio || 1, 3) : 1;

    canvas.width = Math.round(targetLogical * dpr);
    canvas.height = Math.round(targetLogical * dpr);
    if (isHiDpiPreview) {
      canvas.style.width = `${targetLogical}px`;
      canvas.style.height = `${targetLogical}px`;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, targetLogical, targetLogical);

    const layout = computeLayout(qr, options, targetLogical);
    const ms = layout.moduleSize;
    const n = layout.moduleCount;

    if (!options.bgTransparent) {
      ctx.fillStyle = options.bgColor;
      ctx.fillRect(0, 0, targetLogical, targetLogical);
    }

    const fgFill = createCanvasForegroundFill(ctx, layout, options);

    ctx.fillStyle = fgFill;
    ctx.beginPath();
    const style = options.moduleStyle || 'square';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!qr.modules[y][x]) continue;
        if (qr.isInFinder(x, y)) continue;
        if (layout.clearedMask[y * n + x]) continue;

        const mx = layout.origin + x * ms;
        const my = layout.origin + y * ms;

        if (style === 'square') {
          const bleedR = x + 1 < n && qr.modules[y][x + 1] && !qr.isInFinder(x + 1, y) && !layout.clearedMask[y * n + (x + 1)] ? Math.min(0.6, ms * 0.04) : 0;
          const bleedB = y + 1 < n && qr.modules[y + 1][x] && !qr.isInFinder(x, y + 1) && !layout.clearedMask[(y + 1) * n + x] ? Math.min(0.6, ms * 0.04) : 0;
          ctx.rect(mx, my, ms + bleedR, ms + bleedB);
        } else if (style === 'rounded') {
          const inset = ms * 0.04;
          const w = ms - inset * 2;
          const r = ms * 0.28;
          traceRoundedRect(ctx, mx + inset, my + inset, w, w, [r, r, r, r]);
        } else if (style === 'dots') {
          const cx = mx + ms / 2;
          const cy = my + ms / 2;
          const r = ms * 0.44;
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        } else if (style === 'diamond') {
          const cx = mx + ms / 2;
          const cy = my + ms / 2;
          const half = ms * 0.48;
          ctx.moveTo(cx, cy - half);
          ctx.lineTo(cx + half, cy);
          ctx.lineTo(cx, cy + half);
          ctx.lineTo(cx - half, cy);
          ctx.closePath();
        }
      }
    }
    ctx.fill();

    const eyeStyle = options.eyeStyle || 'square';
    const outerFill = options.eyeCustom ? options.eyeOuterColor : fgFill;
    const innerFill = options.eyeCustom ? options.eyeInnerColor : fgFill;

    for (const eye of layout.eyes) {
      const outerSize = 7 * ms;
      const holeSize = 5 * ms;
      const innerSize = 3 * ms;

      ctx.fillStyle = outerFill;
      ctx.beginPath();
      if (eyeStyle === 'circle') {
        const cx = eye.x + outerSize / 2;
        const cy = eye.y + outerSize / 2;
        ctx.arc(cx, cy, outerSize / 2, 0, Math.PI * 2);
        ctx.moveTo(cx + holeSize / 2, cy);
        ctx.arc(cx, cy, holeSize / 2, 0, Math.PI * 2, true);
      } else {
        traceRoundedRect(ctx, eye.x, eye.y, outerSize, outerSize, getEyeRadii(eyeStyle, eye.corner, outerSize, true, false));
        traceRoundedRect(ctx, eye.x + ms, eye.y + ms, holeSize, holeSize, getEyeRadii(eyeStyle, eye.corner, holeSize, false, true));
      }
      ctx.fill('evenodd');

      ctx.fillStyle = innerFill;
      ctx.beginPath();
      if (eyeStyle === 'circle') {
        const cx = eye.x + outerSize / 2;
        const cy = eye.y + outerSize / 2;
        ctx.arc(cx, cy, innerSize / 2, 0, Math.PI * 2);
      } else {
        traceRoundedRect(ctx, eye.x + 2 * ms, eye.y + 2 * ms, innerSize, innerSize, getEyeRadii(eyeStyle, eye.corner, innerSize, false, false));
      }
      ctx.fill();
    }

    if (layout.logoBox) {
      const lb = layout.logoBox;
      if (lb.shape !== 'none') {
        ctx.fillStyle = lb.bgColor;
        ctx.beginPath();
        if (lb.shape === 'circle') {
          ctx.arc(lb.cx, lb.cy, lb.size / 2, 0, Math.PI * 2);
        } else {
          traceRoundedRect(ctx, lb.x, lb.y, lb.size, lb.size, [lb.radius, lb.radius, lb.radius, lb.radius]);
        }
        ctx.fill();
      }
      if (lb.imageEl && lb.imageEl.complete && (lb.imageEl.naturalWidth > 0 || lb.imageEl.width > 0)) {
        ctx.save();
        if (lb.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(lb.cx, lb.cy, lb.innerSize / 2, 0, Math.PI * 2);
          ctx.clip();
        } else if (lb.shape === 'rounded' && lb.innerRadius > 0) {
          ctx.beginPath();
          traceRoundedRect(ctx, lb.innerX, lb.innerY, lb.innerSize, lb.innerSize, [
            lb.innerRadius,
            lb.innerRadius,
            lb.innerRadius,
            lb.innerRadius,
          ]);
          ctx.clip();
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        drawImageContain(ctx, lb.imageEl, lb.innerX, lb.innerY, lb.innerSize);
        ctx.restore();
      }
    }

    return layout;
  }

  function generateSVG(qr, options) {
    const pixelSize = options.pixelSize || 1024;
    const layout = computeLayout(qr, options, pixelSize);
    const ms = layout.moduleSize;
    const n = layout.moduleCount;
    const defs = [];
    let fgPaint = options.fgColor;

    if (options.fgType === 'linear') {
      const g = layout.linearGrad;
      defs.push(
        `    <linearGradient id="qr-fg-grad" gradientUnits="userSpaceOnUse" x1="${fmt(g.x1)}" y1="${fmt(g.y1)}" x2="${fmt(g.x2)}" y2="${fmt(g.y2)}">`,
        `      <stop offset="0%" stop-color="${escapeXml(options.fgColor)}"/>`,
        `      <stop offset="100%" stop-color="${escapeXml(options.fgColor2)}"/>`,
        `    </linearGradient>`
      );
      fgPaint = 'url(#qr-fg-grad)';
    } else if (options.fgType === 'radial') {
      const g = layout.radialGrad;
      defs.push(
        `    <radialGradient id="qr-fg-grad" gradientUnits="userSpaceOnUse" cx="${fmt(g.cx)}" cy="${fmt(g.cy)}" r="${fmt(g.r)}">`,
        `      <stop offset="0%" stop-color="${escapeXml(options.fgColor)}"/>`,
        `      <stop offset="100%" stop-color="${escapeXml(options.fgColor2)}"/>`,
        `    </radialGradient>`
      );
      fgPaint = 'url(#qr-fg-grad)';
    }

    let clipAttr = '';
    if (layout.logoBox && (layout.logoBox.shape === 'circle' || (layout.logoBox.shape === 'rounded' && layout.logoBox.innerRadius > 0))) {
      const lb = layout.logoBox;
      if (lb.shape === 'circle') {
        defs.push(
          `    <clipPath id="qr-logo-clip">`,
          `      <circle cx="${fmt(lb.cx)}" cy="${fmt(lb.cy)}" r="${fmt(lb.innerSize / 2)}"/>`,
          `    </clipPath>`
        );
      } else {
        const d = roundedRectPathD(lb.innerX, lb.innerY, lb.innerSize, lb.innerSize, [
          lb.innerRadius,
          lb.innerRadius,
          lb.innerRadius,
          lb.innerRadius,
        ]);
        defs.push(
          `    <clipPath id="qr-logo-clip">`,
          `      <path d="${d}"/>`,
          `    </clipPath>`
        );
      }
      clipAttr = ' clip-path="url(#qr-logo-clip)"';
    }

    const style = options.moduleStyle || 'square';
    const parts = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!qr.modules[y][x]) continue;
        if (qr.isInFinder(x, y)) continue;
        if (layout.clearedMask[y * n + x]) continue;

        const mx = layout.origin + x * ms;
        const my = layout.origin + y * ms;

        if (style === 'square') {
          const bleedR = x + 1 < n && qr.modules[y][x + 1] && !qr.isInFinder(x + 1, y) && !layout.clearedMask[y * n + (x + 1)] ? Math.min(0.6, ms * 0.04) : 0;
          const bleedB = y + 1 < n && qr.modules[y + 1][x] && !qr.isInFinder(x, y + 1) && !layout.clearedMask[(y + 1) * n + x] ? Math.min(0.6, ms * 0.04) : 0;
          parts.push(`M${fmt(mx)},${fmt(my)}h${fmt(ms + bleedR)}v${fmt(ms + bleedB)}h${fmt(-(ms + bleedR))}Z`);
        } else if (style === 'rounded') {
          const inset = ms * 0.04;
          const w = ms - inset * 2;
          const r = ms * 0.28;
          parts.push(roundedRectPathD(mx + inset, my + inset, w, w, [r, r, r, r]));
        } else if (style === 'dots') {
          const cx = mx + ms / 2;
          const cy = my + ms / 2;
          const r = ms * 0.44;
          parts.push(`M${fmt(cx - r)},${fmt(cy)}a${fmt(r)},${fmt(r)} 0 1,0 ${fmt(r * 2)},0a${fmt(r)},${fmt(r)} 0 1,0 ${fmt(-r * 2)},0Z`);
        } else if (style === 'diamond') {
          const cx = mx + ms / 2;
          const cy = my + ms / 2;
          const half = ms * 0.48;
          parts.push(`M${fmt(cx)},${fmt(cy - half)}L${fmt(cx + half)},${fmt(cy)}L${fmt(cx)},${fmt(cy + half)}L${fmt(cx - half)},${fmt(cy)}Z`);
        }
      }
    }

    const eyeStyle = options.eyeStyle || 'square';
    const outerPaint = options.eyeCustom ? escapeXml(options.eyeOuterColor) : fgPaint;
    const innerPaint = options.eyeCustom ? escapeXml(options.eyeInnerColor) : fgPaint;
    const eyeOuterPaths = [];
    const eyeInnerPaths = [];

    for (const eye of layout.eyes) {
      const outerSize = 7 * ms;
      const holeSize = 5 * ms;
      const innerSize = 3 * ms;
      if (eyeStyle === 'circle') {
        const cx = eye.x + outerSize / 2;
        const cy = eye.y + outerSize / 2;
        const ro = outerSize / 2;
        const rh = holeSize / 2;
        const ri = innerSize / 2;
        eyeOuterPaths.push(
          `M${fmt(cx - ro)},${fmt(cy)}a${fmt(ro)},${fmt(ro)} 0 1,0 ${fmt(ro * 2)},0a${fmt(ro)},${fmt(ro)} 0 1,0 ${fmt(-ro * 2)},0Z` +
          `M${fmt(cx - rh)},${fmt(cy)}a${fmt(rh)},${fmt(rh)} 0 1,1 ${fmt(rh * 2)},0a${fmt(rh)},${fmt(rh)} 0 1,1 ${fmt(-rh * 2)},0Z`
        );
        eyeInnerPaths.push(
          `M${fmt(cx - ri)},${fmt(cy)}a${fmt(ri)},${fmt(ri)} 0 1,0 ${fmt(ri * 2)},0a${fmt(ri)},${fmt(ri)} 0 1,0 ${fmt(-ri * 2)},0Z`
        );
      } else {
        eyeOuterPaths.push(
          roundedRectPathD(eye.x, eye.y, outerSize, outerSize, getEyeRadii(eyeStyle, eye.corner, outerSize, true, false)) +
          roundedRectPathD(eye.x + ms, eye.y + ms, holeSize, holeSize, getEyeRadii(eyeStyle, eye.corner, holeSize, false, true))
        );
        eyeInnerPaths.push(
          roundedRectPathD(eye.x + 2 * ms, eye.y + 2 * ms, innerSize, innerSize, getEyeRadii(eyeStyle, eye.corner, innerSize, false, false))
        );
      }
    }

    const lines = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${fmt(pixelSize)} ${fmt(pixelSize)}" width="${pixelSize}" height="${pixelSize}" role="img" aria-label="QR Code">`,
    ];

    if (defs.length > 0) {
      lines.push(`  <defs>`, ...defs, `  </defs>`);
    }

    if (!options.bgTransparent) {
      lines.push(`  <rect width="${fmt(pixelSize)}" height="${fmt(pixelSize)}" fill="${escapeXml(options.bgColor)}"/>`);
    }

    if (parts.length > 0) {
      lines.push(`  <path d="${parts.join('')}" fill="${fgPaint}"/>`);
    }

    lines.push(`  <path d="${eyeOuterPaths.join('')}" fill="${outerPaint}" fill-rule="evenodd"/>`);
    lines.push(`  <path d="${eyeInnerPaths.join('')}" fill="${innerPaint}"/>`);

    if (layout.logoBox) {
      const lb = layout.logoBox;
      if (lb.shape !== 'none') {
        if (lb.shape === 'circle') {
          lines.push(`  <circle cx="${fmt(lb.cx)}" cy="${fmt(lb.cy)}" r="${fmt(lb.size / 2)}" fill="${escapeXml(lb.bgColor)}"/>`);
        } else if (lb.shape === 'rounded') {
          lines.push(
            `  <path d="${roundedRectPathD(lb.x, lb.y, lb.size, lb.size, [lb.radius, lb.radius, lb.radius, lb.radius])}" fill="${escapeXml(lb.bgColor)}"/>`
          );
        } else {
          lines.push(`  <rect x="${fmt(lb.x)}" y="${fmt(lb.y)}" width="${fmt(lb.size)}" height="${fmt(lb.size)}" fill="${escapeXml(lb.bgColor)}"/>`);
        }
      }
      lines.push(
        `  <image href="${escapeXml(lb.dataUrl)}" xlink:href="${escapeXml(lb.dataUrl)}" x="${fmt(lb.innerX)}" y="${fmt(lb.innerY)}" width="${fmt(lb.innerSize)}" height="${fmt(lb.innerSize)}" preserveAspectRatio="xMidYMid meet"${clipAttr}/>`
      );
    }

    lines.push(`</svg>`);
    return lines.join('\n');
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function analyzeScannability(qr, options, layout) {
    const computedLayout = layout || computeLayout(qr, options, 512);
    const effectiveBg = options.bgTransparent ? '#ffffff' : options.bgColor;
    const issues = [];

    const fgSamples =
      options.fgType === 'solid'
        ? [{ label: 'Foreground', color: options.fgColor }]
        : [
            { label: 'Gradient start', color: options.fgColor },
            { label: 'Gradient mid', color: mixHex(options.fgColor, options.fgColor2, 0.5) },
            { label: 'Gradient end', color: options.fgColor2 },
          ];

    let minContrast = Infinity;
    let worstLabel = 'Foreground';
    let minLum = 1;
    let maxLum = 0;

    for (const s of fgSamples) {
      const cr = contrastRatio(s.color, effectiveBg);
      const lum = relativeLuminance(s.color);
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
      if (cr < minContrast) {
        minContrast = cr;
        worstLabel = s.label;
      }
    }

    let eyeMinContrast = Infinity;
    if (options.eyeCustom) {
      const outerCr = contrastRatio(options.eyeOuterColor, effectiveBg);
      const innerCr = contrastRatio(options.eyeInnerColor, effectiveBg);
      eyeMinContrast = Math.min(outerCr, innerCr);
      if (eyeMinContrast < 4.5) {
        issues.push({
          severity: eyeMinContrast < 3 ? 'danger' : 'warn',
          title: `Low eye contrast (${eyeMinContrast.toFixed(1)}:1)`,
          detail: 'Finder eyes guide every camera scanner; keep outer ring and inner dot clearly readable.',
        });
      }
    }

    if (minContrast < 3.0) {
      issues.push({
        severity: 'danger',
        title: `Critical contrast (${minContrast.toFixed(1)}:1)`,
        detail: `${worstLabel} blends too closely with the background for reliable scanning.`,
      });
    } else if (minContrast < 4.5) {
      issues.push({
        severity: 'warn',
        title: `Low contrast (${minContrast.toFixed(1)}:1)`,
        detail: `${worstLabel} is below 4.5:1. Darken foreground or lighten background for outdoor/print scans.`,
      });
    }

    const clearedPct =
      computedLayout.nonFinderCount > 0
        ? (computedLayout.clearedCount / computedLayout.nonFinderCount) * 100
        : 0;

    if (computedLayout.logoBox) {
      const ecKey = qr.ecLevel.key;
      const safeLimits = { L: 5, M: 10, Q: 17, H: 25 };
      const limit = safeLimits[ecKey] ?? 10;
      if (ecKey === 'L' || ecKey === 'M') {
        issues.push({
          severity: clearedPct > limit ? 'danger' : 'warn',
          title: `Logo with EC ${ecKey} (${qr.ecLevel.pct}%)`,
          detail: `Logo clears ${clearedPct.toFixed(1)}% of data modules. Switch to H (30%) for safe recovery.`,
          fixAction: 'bump-ec-h',
          fixLabel: 'Bump to H',
        });
      } else if (clearedPct > limit) {
        issues.push({
          severity: clearedPct > 28 ? 'danger' : 'warn',
          title: `Large logo (${clearedPct.toFixed(1)}% cleared)`,
          detail:
            ecKey === 'Q'
              ? 'Reduce logo size or raise error correction to H (30%).'
              : 'Even at H (30%), keep logo clearance smaller for older phone cameras.',
          fixAction: ecKey === 'Q' ? 'bump-ec-h' : null,
          fixLabel: ecKey === 'Q' ? 'Bump to H' : null,
        });
      }
    }

    if (computedLayout.quietZone < 2) {
      issues.push({
        severity: 'warn',
        title: `Tight quiet zone (${computedLayout.quietZone} mod)`,
        detail: 'ISO/IEC 18004 recommends at least 2–4 modules of clear margin around the matrix.',
      });
    }

    if (options.bgTransparent) {
      issues.push({
        severity: 'info',
        title: 'Transparent background',
        detail: 'Contrast measured against white (#ffffff). Verify readability on your final placement surface.',
      });
    }

    const bgLum = relativeLuminance(effectiveBg);
    const avgFgLum = (minLum + maxLum) / 2;
    if (!options.bgTransparent && avgFgLum > bgLum && minContrast >= 4.5) {
      issues.push({
        severity: 'info',
        title: 'Inverted colors',
        detail: 'Light-on-dark QR codes scan on most modern phones; some legacy hardware scanners expect dark-on-light.',
      });
    }

    let level = 'good';
    if (issues.some((i) => i.severity === 'danger')) level = 'danger';
    else if (issues.some((i) => i.severity === 'warn')) level = 'warn';

    return {
      level,
      minContrast,
      overallContrast: Math.min(minContrast, eyeMinContrast),
      clearedPct,
      issues,
    };
  }

  function exportPNGBlob(qr, options) {
    return new Promise((resolve, reject) => {
      const offscreen = document.createElement('canvas');
      renderToCanvas(offscreen, qr, options, null);
      if (typeof offscreen.toBlob === 'function') {
        offscreen.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed to encode PNG blob.'));
          },
          'image/png'
        );
      } else {
        reject(new Error('Canvas PNG export is unavailable in this browser.'));
      }
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function downloadPNG(qr, options, filename) {
    const blob = await exportPNGBlob(qr, options);
    downloadBlob(blob, filename);
    return blob;
  }

  function downloadSVG(qr, options, filename) {
    const svg = generateSVG(qr, options);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, filename);
    return svg;
  }

  async function copyPNGToClipboard(qr, options) {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      throw new Error('Image clipboard copy is not supported in this browser or context.');
    }
    const blob = await exportPNGBlob(qr, options);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return blob;
  }

  global.QRRenderer = {
    computeLayout,
    renderToCanvas,
    generateSVG,
    analyzeScannability,
    contrastRatio,
    exportPNGBlob,
    downloadPNG,
    downloadSVG,
    copyPNGToClipboard,
  };
})(window);
