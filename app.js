/**
 * QR Code Studio — Application Controller ("Luminous Atelier")
 * Wires state management, 6 payload formatters, curated mini-QR presets,
 * live aurora color sync, 3D tilt hover parallax, scanner reticle sweep,
 * poster mockup mode, interactive compass angle dial, style shuffle,
 * logo badge embedding, HiDPI Canvas preview, diagnostics meter, and exports.
 */
(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'qr-studio-theme';
  const MAX_LOGO_BYTES = 5 * 1024 * 1024;
  const VALID_HEX = /^#[0-9a-fA-F]{6}$/;

  const PRESETS = [
    {
      id: 'classic-noir',
      name: 'Classic Noir',
      fgType: 'solid',
      fgColor: '#0f172a',
      fgColor2: '#334155',
      fgAngle: 135,
      bgColor: '#ffffff',
      eyeCustom: false,
      eyeOuterColor: '#0f172a',
      eyeInnerColor: '#0f172a',
      glow1: '#4f46e5',
      glow2: '#06b6d4',
    },
    {
      id: 'midnight-ocean',
      name: 'Midnight Ocean',
      fgType: 'linear',
      fgColor: '#0c4a6e',
      fgColor2: '#0369a1',
      fgAngle: 135,
      bgColor: '#f8fafc',
      eyeCustom: true,
      eyeOuterColor: '#0c4a6e',
      eyeInnerColor: '#0369a1',
      glow1: '#0284c7',
      glow2: '#38bdf8',
    },
    {
      id: 'forest-mint',
      name: 'Forest Mint',
      fgType: 'linear',
      fgColor: '#064e3b',
      fgColor2: '#047857',
      fgAngle: 135,
      bgColor: '#f0fdf4',
      eyeCustom: true,
      eyeOuterColor: '#064e3b',
      eyeInnerColor: '#047857',
      glow1: '#059669',
      glow2: '#34d399',
    },
    {
      id: 'sunset-coral',
      name: 'Sunset Coral',
      fgType: 'linear',
      fgColor: '#881337',
      fgColor2: '#c2410c',
      fgAngle: 135,
      bgColor: '#fff7ed',
      eyeCustom: true,
      eyeOuterColor: '#881337',
      eyeInnerColor: '#b45309',
      glow1: '#e11d48',
      glow2: '#f97316',
    },
    {
      id: 'royal-slate',
      name: 'Royal Slate',
      fgType: 'radial',
      fgColor: '#4338ca',
      fgColor2: '#1e1b4b',
      fgAngle: 135,
      bgColor: '#ffffff',
      eyeCustom: true,
      eyeOuterColor: '#312e81',
      eyeInnerColor: '#4f46e5',
      glow1: '#6366f1',
      glow2: '#a855f7',
    },
    {
      id: 'obsidian-gold',
      name: 'Obsidian Gold',
      fgType: 'linear',
      fgColor: '#f59e0b',
      fgColor2: '#fde68a',
      fgAngle: 135,
      bgColor: '#0f172a',
      eyeCustom: true,
      eyeOuterColor: '#f59e0b',
      eyeInnerColor: '#fbbf24',
      glow1: '#f59e0b',
      glow2: '#fbbf24',
    },
  ];

  const MODE_TITLES = {
    url: 'Website URL',
    text: 'Plain Text',
    wifi: 'Wi-Fi Network',
    vcard: 'vCard Contact',
    email: 'Email (mailto:)',
    sms: 'SMS / Phone Call',
  };

  const MODE_POSTER_CAPTIONS = {
    url: 'SCAN TO VISIT',
    text: 'SCAN TO READ',
    wifi: 'JOIN WI-FI',
    vcard: 'SAVE CONTACT',
    email: 'SEND EMAIL',
    sms: 'MESSAGE US',
  };

  const EC_DESCRIPTIONS = {
    L: 'Smallest matrix, ~7% recovery. Best for clean digital displays.',
    M: 'Balanced density and ~15% damage recovery.',
    Q: 'Strong ~25% recovery for print materials or small logos.',
    H: 'Maximum ~30% recovery. Recommended whenever a logo badge is active.',
  };

  const MODULE_STYLES = ['square', 'rounded', 'dots', 'diamond'];
  const EYE_STYLES = ['square', 'rounded', 'leaf', 'circle'];
  const TAB_ORDER = ['content', 'style', 'logo'];

  function createDefaultState() {
    return {
      activeTab: 'content',
      stageView: 'studio',
      posterCustomCaption: false,
      mode: 'url',
      activePreset: 'classic-noir',
      payloadFields: {
        url: 'https://qrstudio.app',
        urlAutoHttps: true,
        text: '',
        wifiSsid: '',
        wifiPassword: '',
        wifiEncryption: 'WPA',
        wifiHidden: false,
        vcardFirst: '',
        vcardLast: '',
        vcardPhone: '',
        vcardEmail: '',
        vcardCompany: '',
        vcardTitle: '',
        vcardWebsite: '',
        emailTo: '',
        emailSubject: '',
        emailBody: '',
        smsType: 'sms',
        smsNumber: '',
        smsMessage: '',
      },
      style: {
        fgType: 'solid',
        fgColor: '#0f172a',
        fgColor2: '#0369a1',
        fgAngle: 135,
        bgColor: '#ffffff',
        bgTransparent: false,
        eyeCustom: false,
        eyeOuterColor: '#0f172a',
        eyeInnerColor: '#4f46e5',
        moduleStyle: 'rounded',
        eyeStyle: 'rounded',
        quietZone: 4,
        pixelSize: 1024,
        ecLevel: 'M',
      },
      logo: {
        dataUrl: null,
        imageEl: null,
        fileName: '',
        fileSize: 0,
        sizeRatio: 0.2,
        padding: 8,
        shape: 'rounded',
        bgColor: '#ffffff',
      },
    };
  }

  let state = createDefaultState();
  let currentQr = null;
  let currentPayload = '';
  let rafId = null;
  let scanTimer = null;
  let copyTimer = null;
  let shuffleIdx = 0;

  const $ = (id) => document.getElementById(id);
  const dom = {
    html: document.documentElement,
    headerMetaText: $('headerMetaText'),
    shuffleBtn: $('shuffleBtn'),
    resetBtn: $('resetBtn'),
    themeToggleBtn: $('themeToggleBtn'),

    tabIndicator: $('tabIndicator'),
    tabs: Array.from(document.querySelectorAll('.studio-tab')),
    tabPanels: {
      content: $('panelContent'),
      style: $('panelStyle'),
      logo: $('panelLogo'),
    },
    tabLogo: $('tabLogo'),

    modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
    modePanels: Array.from(document.querySelectorAll('.mode-fields')),
    modeFieldsTitle: $('modeFieldsTitle'),

    urlInput: $('urlInput'),
    urlAutoHttps: $('urlAutoHttps'),
    urlError: $('urlError'),
    textInput: $('textInput'),
    textCharCount: $('textCharCount'),

    wifiSsid: $('wifiSsid'),
    wifiEncryption: $('wifiEncryption'),
    wifiPasswordWrap: $('wifiPasswordWrap'),
    wifiPassword: $('wifiPassword'),
    wifiTogglePass: $('wifiTogglePass'),
    wifiHidden: $('wifiHidden'),

    vcardFirst: $('vcardFirst'),
    vcardLast: $('vcardLast'),
    vcardPhone: $('vcardPhone'),
    vcardEmail: $('vcardEmail'),
    vcardCompany: $('vcardCompany'),
    vcardTitle: $('vcardTitle'),
    vcardWebsite: $('vcardWebsite'),

    emailTo: $('emailTo'),
    emailSubject: $('emailSubject'),
    emailBody: $('emailBody'),
    emailError: $('emailError'),

    smsTypeBtns: Array.from(document.querySelectorAll('[data-sms-type]')),
    smsNumber: $('smsNumber'),
    smsMessageWrap: $('smsMessageWrap'),
    smsMessage: $('smsMessage'),

    presetGrid: $('presetGrid'),
    fgTypeBtns: Array.from(document.querySelectorAll('[data-fg-type]')),
    fgStop1Label: $('fgStop1Label'),
    fgStop2Wrap: $('fgStop2Wrap'),
    fgAngleWrap: $('fgAngleWrap'),
    fgColorPicker: $('fgColorPicker'),
    fgColorHex: $('fgColorHex'),
    fgColor2Picker: $('fgColor2Picker'),
    fgColor2Hex: $('fgColor2Hex'),
    swapGradientBtn: $('swapGradientBtn'),
    angleDial: $('angleDial'),
    angleDialArm: $('angleDialArm'),
    angleChips: Array.from(document.querySelectorAll('.angle-chip')),
    fgAngleInput: $('fgAngleInput'),
    fgAngleVal: $('fgAngleVal'),

    bgColorControl: $('bgColorControl'),
    bgColorPicker: $('bgColorPicker'),
    bgColorHex: $('bgColorHex'),
    bgTransparent: $('bgTransparent'),

    eyeCustom: $('eyeCustom'),
    eyeOuterControl: $('eyeOuterControl'),
    eyeOuterPicker: $('eyeOuterPicker'),
    eyeOuterHex: $('eyeOuterHex'),
    eyeInnerControl: $('eyeInnerControl'),
    eyeInnerPicker: $('eyeInnerPicker'),
    eyeInnerHex: $('eyeInnerHex'),

    moduleStyleBtns: Array.from(document.querySelectorAll('[data-module-style]')),
    eyeStyleBtns: Array.from(document.querySelectorAll('[data-eye-style]')),
    quietZoneInput: $('quietZoneInput'),
    quietZoneVal: $('quietZoneVal'),
    pixelSizeSelect: $('pixelSizeSelect'),

    ecBtns: Array.from(document.querySelectorAll('[data-ec]')),
    quickEcBadge: $('quickEcBadge'),
    ecHint: $('ecHint'),
    ecHintStyle: $('ecHintStyle'),

    logoFileInput: $('logoFileInput'),
    logoDropzone: $('logoDropzone'),
    logoActiveCard: $('logoActiveCard'),
    logoThumbImg: $('logoThumbImg'),
    logoFileName: $('logoFileName'),
    logoFileMeta: $('logoFileMeta'),
    logoRemoveBtn: $('logoRemoveBtn'),
    logoControlsWrap: $('logoControlsWrap'),
    logoSizeInput: $('logoSizeInput'),
    logoSizeVal: $('logoSizeVal'),
    logoPaddingInput: $('logoPaddingInput'),
    logoPaddingVal: $('logoPaddingVal'),
    logoShapeBtns: Array.from(document.querySelectorAll('[data-logo-shape]')),
    logoBgField: $('logoBgField'),
    logoBgPicker: $('logoBgPicker'),
    logoBgHex: $('logoBgHex'),

    stageViewBtns: Array.from(document.querySelectorAll('[data-stage-view]')),
    scanPulseBtn: $('scanPulseBtn'),
    specimenStage: $('specimenStage'),
    qrCard: $('qrCard'),
    qrCanvasFrame: $('qrCanvasFrame'),
    qrCanvas: $('qrCanvas'),
    qrEmptyOverlay: $('qrEmptyOverlay'),
    posterHeadline: $('posterHeadline'),
    posterSub: $('posterSub'),
    scannerChipText: $('scannerChipText'),

    scanBadge: $('scanBadge'),
    scanBadgeText: $('scanBadgeText'),
    stageMeta: $('stageMeta'),
    meterBars: Array.from(document.querySelectorAll('#meterBars .meter-seg')),
    issuesList: $('issuesList'),
    downloadPngBtn: $('downloadPngBtn'),
    downloadPngLabel: $('downloadPngLabel'),
    downloadSvgBtn: $('downloadSvgBtn'),
    copyBtn: $('copyBtn'),
    copyBtnIcon: $('copyBtnIcon'),
    copyBtnLabel: $('copyBtnLabel'),
    payloadToggle: $('payloadToggle'),
    payloadContent: $('payloadContent'),
    payloadCode: $('payloadCode'),
    toastContainer: $('toastContainer'),
  };

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast is-${type}`;
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = message;
    toast.append(dot, text);
    dom.toastContainer.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  function popPreviewCard() {
    dom.qrCard.classList.remove('is-popping');
    void dom.qrCard.offsetWidth;
    dom.qrCard.classList.add('is-popping');
  }

  function syncAuroraColors() {
    const preset = PRESETS.find((p) => p.id === state.activePreset);
    let g1 = state.style.fgColor;
    let g2 = state.style.fgType === 'solid' ? '#6366f1' : state.style.fgColor2;
    if (preset) {
      g1 = preset.glow1;
      g2 = preset.glow2;
    } else if (state.style.eyeCustom) {
      g2 = state.style.eyeInnerColor;
    }
    dom.html.style.setProperty('--qr-glow-1', g1);
    dom.html.style.setProperty('--qr-glow-2', g2);
    dom.angleDial.style.background = `linear-gradient(${state.style.fgAngle}deg, ${state.style.fgColor}, ${state.style.fgColor2})`;
  }

  function triggerScanSweep() {
    clearTimeout(scanTimer);
    dom.qrCard.classList.remove('is-scanning');
    void dom.qrCard.offsetWidth;
    dom.qrCard.classList.add('is-scanning');
    scanTimer = setTimeout(() => {
      dom.qrCard.classList.remove('is-scanning');
    }, 1850);
  }

  function escapeWifiValue(str) {
    return String(str).replace(/([\\;,:"])/g, '\\$1');
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function normalizeHex(raw) {
    let clean = String(raw || '').trim();
    if (!clean.startsWith('#')) clean = '#' + clean;
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
      clean = '#' + clean[1] + clean[1] + clean[2] + clean[2] + clean[3] + clean[3];
    }
    return VALID_HEX.test(clean) ? clean.toLowerCase() : null;
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function buildPayload() {
    const f = state.payloadFields;
    dom.urlError.textContent = '';
    dom.urlInput.classList.remove('is-invalid');
    dom.emailError.textContent = '';
    dom.emailTo.classList.remove('is-invalid');

    switch (state.mode) {
      case 'url': {
        let raw = f.url.trim();
        if (!raw) return '';
        const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw);
        if (!hasScheme && f.urlAutoHttps) {
          raw = 'https://' + raw;
        }
        try {
          const parsed = new URL(raw);
          if (!parsed.hostname && parsed.protocol.startsWith('http')) {
            throw new Error('Missing host');
          }
        } catch {
          dom.urlError.textContent = f.urlAutoHttps
            ? 'Please enter a valid domain or URL (e.g., example.com).'
            : 'Include a protocol such as https:// or enable auto-prepend.';
          dom.urlInput.classList.add('is-invalid');
        }
        return raw;
      }
      case 'text':
        return f.text;
      case 'wifi': {
        const ssid = f.wifiSsid.trim();
        if (!ssid) return '';
        const enc = f.wifiEncryption || 'WPA';
        const parts = [`T:${enc}`, `S:${escapeWifiValue(ssid)}`];
        if (enc !== 'nopass' && f.wifiPassword) {
          parts.push(`P:${escapeWifiValue(f.wifiPassword)}`);
        }
        if (f.wifiHidden) parts.push('H:true');
        return `WIFI:${parts.join(';')};;`;
      }
      case 'vcard': {
        const first = f.vcardFirst.trim();
        const last = f.vcardLast.trim();
        const phone = f.vcardPhone.trim();
        const email = f.vcardEmail.trim();
        const company = f.vcardCompany.trim();
        const title = f.vcardTitle.trim();
        const website = f.vcardWebsite.trim();
        if (!first && !last && !phone && !email && !company && !title && !website) return '';
        const escV = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/\n/g, '\\n');
        const fullName = [first, last].filter(Boolean).join(' ') || company || email || phone;
        const lines = [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:${escV(last)};${escV(first)};;;`,
          `FN:${escV(fullName)}`,
        ];
        if (company) lines.push(`ORG:${escV(company)}`);
        if (title) lines.push(`TITLE:${escV(title)}`);
        if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
        if (email) lines.push(`EMAIL:${email}`);
        if (website) {
          const urlVal = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(website) ? website : `https://${website}`;
          lines.push(`URL:${urlVal}`);
        }
        lines.push('END:VCARD');
        return lines.join('\r\n');
      }
      case 'email': {
        const to = f.emailTo.trim();
        const subject = f.emailSubject.trim();
        const body = f.emailBody.trim();
        if (!to && !subject && !body) return '';
        if (to && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
          dom.emailError.textContent = 'Recipient email format looks incomplete.';
          dom.emailTo.classList.add('is-invalid');
        }
        const params = [];
        if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
        if (body) params.push(`body=${encodeURIComponent(body)}`);
        return `mailto:${to}${params.length ? '?' + params.join('&') : ''}`;
      }
      case 'sms': {
        const num = f.smsNumber.trim();
        const msg = f.smsMessage.trim();
        if (!num && !msg) return '';
        if (f.smsType === 'tel') return num ? `tel:${num.replace(/\s+/g, '')}` : '';
        return msg ? `SMSTO:${num.replace(/\s+/g, '')}:${msg}` : `SMSTO:${num.replace(/\s+/g, '')}`;
      }
      default:
        return '';
    }
  }

  function getFriendlySublabel(payload) {
    if (!payload) return 'No data yet';
    if (state.mode === 'url') return payload.replace(/^https?:\/\//i, '');
    if (state.mode === 'wifi') return state.payloadFields.wifiSsid || 'Wi-Fi Network';
    if (state.mode === 'vcard') {
      return [state.payloadFields.vcardFirst, state.payloadFields.vcardLast].filter(Boolean).join(' ') || 'Contact Card';
    }
    if (state.mode === 'email') return state.payloadFields.emailTo || 'Email Draft';
    if (state.mode === 'sms') return state.payloadFields.smsNumber || (state.payloadFields.smsType === 'tel' ? 'Phone Call' : 'SMS');
    return payload.length > 36 ? payload.slice(0, 36) + '…' : payload;
  }

  function getPreviewDisplaySize() {
    const vw = window.innerWidth;
    if (vw < 420) return Math.max(220, vw - 98);
    if (vw < 960) return Math.min(330, vw - 104);
    return 358;
  }

  function buildRenderOptions() {
    const hasLogo = Boolean(state.logo.dataUrl);
    return {
      pixelSize: state.style.pixelSize,
      quietZone: state.style.quietZone,
      moduleStyle: state.style.moduleStyle,
      eyeStyle: state.style.eyeStyle,
      fgType: state.style.fgType,
      fgColor: state.style.fgColor,
      fgColor2: state.style.fgColor2,
      fgAngle: state.style.fgAngle,
      bgColor: state.style.bgColor,
      bgTransparent: state.style.bgTransparent,
      eyeCustom: state.style.eyeCustom,
      eyeOuterColor: state.style.eyeOuterColor,
      eyeInnerColor: state.style.eyeInnerColor,
      logo: hasLogo
        ? {
            dataUrl: state.logo.dataUrl,
            imageEl: state.logo.imageEl,
            sizeRatio: state.logo.sizeRatio,
            padding: state.logo.padding,
            shape: state.logo.shape,
            bgColor: state.logo.bgColor,
          }
        : null,
    };
  }

  function updateExportButtons(enabled) {
    dom.downloadPngBtn.disabled = !enabled;
    dom.downloadSvgBtn.disabled = !enabled;
    dom.copyBtn.disabled = !enabled;
    dom.scanPulseBtn.disabled = !enabled;
    dom.downloadPngLabel.textContent = `PNG · ${state.style.pixelSize}px`;
  }

  function updateMeterBars(filledCount, severityClass) {
    dom.meterBars.forEach((seg, idx) => {
      seg.className = 'meter-seg';
      if (idx < filledCount && severityClass) {
        seg.classList.add(severityClass);
      }
    });
  }

  function renderDiagnostics(qr, options, layout) {
    if (!qr) {
      dom.scanBadge.className = 'status-pill';
      dom.scanBadgeText.textContent = 'Awaiting input';
      dom.stageMeta.textContent = `EC ${state.style.ecLevel} · ${state.style.pixelSize}px`;
      dom.headerMetaText.textContent = `Empty · EC ${state.style.ecLevel}`;
      updateMeterBars(0, null);
      dom.issuesList.innerHTML = '';
      return;
    }

    const report = QRRenderer.analyzeScannability(qr, options, layout);
    const badgeClass =
      report.level === 'danger' ? 'is-danger' : report.level === 'warn' ? 'is-warn' : 'is-good';
    const labelText =
      report.level === 'danger'
        ? 'High Scan Risk'
        : report.level === 'warn'
        ? 'Scan Caution'
        : 'Optimal Scannability';

    dom.scanBadge.className = `status-pill ${badgeClass}`;
    dom.scanBadgeText.textContent = `${labelText} · ${report.overallContrast.toFixed(1)}:1`;

    let bars = 4;
    if (report.level === 'danger') bars = 1;
    else if (report.level === 'warn') bars = report.overallContrast >= 4.5 ? 3 : 2;
    else if (report.overallContrast < 7) bars = 3;
    updateMeterBars(bars, badgeClass);

    const meta = `V${qr.version} · ${qr.size}×${qr.size} · EC ${qr.ecLevel.key} · ${state.style.pixelSize}px`;
    dom.stageMeta.textContent = meta;
    dom.headerMetaText.textContent = `V${qr.version} · ${qr.size}×${qr.size} · EC ${qr.ecLevel.key}`;

    dom.issuesList.innerHTML = '';
    for (const issue of report.issues) {
      const card = document.createElement('div');
      card.className = `issue-card is-${issue.severity}`;

      const body = document.createElement('div');
      body.className = 'issue-body';
      const title = document.createElement('span');
      title.className = 'issue-title';
      title.textContent = issue.title;
      const detail = document.createElement('span');
      detail.textContent = issue.detail;
      body.append(title, detail);
      card.appendChild(body);

      if (issue.fixAction === 'bump-ec-h') {
        const fixBtn = document.createElement('button');
        fixBtn.type = 'button';
        fixBtn.className = 'issue-fix-btn';
        fixBtn.textContent = issue.fixLabel || 'Bump to H';
        fixBtn.addEventListener('click', () => {
          state.style.ecLevel = 'H';
          syncEcUI();
          scheduleRender();
          showToast('Error correction raised to H (30%).');
        });
        card.appendChild(fixBtn);
      }

      dom.issuesList.appendChild(card);
    }
  }

  function renderNow() {
    rafId = null;
    currentPayload = buildPayload();
    dom.payloadCode.textContent = currentPayload || '(empty payload)';
    dom.scannerChipText.textContent = currentPayload ? getFriendlySublabel(currentPayload) : 'Awaiting QR data';
    dom.posterSub.textContent = getFriendlySublabel(currentPayload);
    dom.qrCanvasFrame.classList.toggle('is-transparent', state.style.bgTransparent);
    syncAuroraColors();

    if (!currentPayload) {
      currentQr = null;
      dom.qrCanvas.classList.add('is-hidden');
      dom.qrEmptyOverlay.classList.add('is-visible');
      updateExportButtons(false);
      renderDiagnostics(null, buildRenderOptions(), null);
      return;
    }

    try {
      currentQr = QREncoder.encode(currentPayload, state.style.ecLevel);
    } catch (err) {
      currentQr = null;
      dom.qrCanvas.classList.add('is-hidden');
      dom.qrEmptyOverlay.classList.add('is-visible');
      dom.qrEmptyOverlay.querySelector('strong').textContent = 'Payload too large';
      dom.qrEmptyOverlay.querySelector('p').textContent = err.message;
      updateExportButtons(false);
      dom.scanBadge.className = 'status-pill is-danger';
      dom.scanBadgeText.textContent = 'Capacity exceeded';
      updateMeterBars(1, 'is-danger');
      dom.issuesList.innerHTML = '';
      return;
    }

    dom.qrEmptyOverlay.classList.remove('is-visible');
    dom.qrEmptyOverlay.querySelector('strong').textContent = 'Enter data to generate';
    dom.qrEmptyOverlay.querySelector('p').textContent =
      'Type a URL, message, Wi-Fi details, or contact info in the Content panel.';
    dom.qrCanvas.classList.remove('is-hidden');

    const options = buildRenderOptions();
    const displaySize = getPreviewDisplaySize();
    const layout = QRRenderer.renderToCanvas(dom.qrCanvas, currentQr, options, displaySize);
    updateExportButtons(true);
    renderDiagnostics(currentQr, options, layout);
  }

  function scheduleRender() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(renderNow);
  }

  function computePresetContrast(preset) {
    const cr1 = QRRenderer.contrastRatio(preset.fgColor, preset.bgColor);
    let minCr = cr1;
    if (preset.fgType !== 'solid') {
      const cr2 = QRRenderer.contrastRatio(preset.fgColor2, preset.bgColor);
      const c1 = preset.fgColor.slice(1);
      const c2 = preset.fgColor2.slice(1);
      const mid = '#' + [0, 2, 4].map((i) =>
        Math.round((parseInt(c1.slice(i, i + 2), 16) + parseInt(c2.slice(i, i + 2), 16)) / 2)
          .toString(16)
          .padStart(2, '0')
      ).join('');
      const crMid = QRRenderer.contrastRatio(mid, preset.bgColor);
      minCr = Math.min(cr1, cr2, crMid);
    }
    if (preset.eyeCustom) {
      minCr = Math.min(
        minCr,
        QRRenderer.contrastRatio(preset.eyeOuterColor, preset.bgColor),
        QRRenderer.contrastRatio(preset.eyeInnerColor, preset.bgColor)
      );
    }
    return minCr;
  }

  function renderPresetGrid() {
    dom.presetGrid.innerHTML = '';
    const pattern = [1, 0, 1, 0, 1, 1, 1, 1, 0];
    for (const preset of PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-card';
      btn.dataset.presetId = preset.id;
      btn.setAttribute('aria-pressed', String(state.activePreset === preset.id));

      const swatch = document.createElement('span');
      swatch.className = 'preset-swatch';
      swatch.style.background = preset.bgColor;

      const miniQr = document.createElement('span');
      miniQr.className = 'preset-mini-qr';
      miniQr.setAttribute('aria-hidden', 'true');
      const fgPaint =
        preset.fgType === 'linear'
          ? `linear-gradient(${preset.fgAngle}deg, ${preset.fgColor}, ${preset.fgColor2})`
          : preset.fgType === 'radial'
          ? `radial-gradient(circle, ${preset.fgColor}, ${preset.fgColor2})`
          : preset.fgColor;

      pattern.forEach((filled, idx) => {
        const cell = document.createElement('span');
        cell.className = 'preset-mini-cell';
        if (filled) {
          if (idx === 0 || idx === 2 || idx === 6) {
            cell.classList.add('is-eye');
            cell.style.background = preset.eyeCustom ? preset.eyeOuterColor : fgPaint;
          } else {
            cell.style.background = fgPaint;
          }
        }
        miniQr.appendChild(cell);
      });
      swatch.appendChild(miniQr);

      const info = document.createElement('span');
      info.className = 'preset-info';
      const label = document.createElement('span');
      label.className = 'preset-name';
      label.textContent = preset.name;
      const ratio = document.createElement('span');
      ratio.className = 'preset-ratio';
      ratio.textContent = `${computePresetContrast(preset).toFixed(1)}:1`;
      info.append(label, ratio);

      btn.append(swatch, info);
      btn.addEventListener('click', () => applyPreset(preset));
      dom.presetGrid.appendChild(btn);
    }
  }

  function syncPresetActiveUI() {
    dom.presetGrid.querySelectorAll('.preset-card').forEach((card) => {
      card.setAttribute('aria-pressed', String(card.dataset.presetId === state.activePreset));
    });
  }

  function applyPreset(preset, silent = false) {
    state.activePreset = preset.id;
    state.style.fgType = preset.fgType;
    state.style.fgColor = preset.fgColor;
    state.style.fgColor2 = preset.fgColor2;
    state.style.fgAngle = preset.fgAngle;
    state.style.bgColor = preset.bgColor;
    state.style.bgTransparent = false;
    state.style.eyeCustom = preset.eyeCustom;
    state.style.eyeOuterColor = preset.eyeOuterColor;
    state.style.eyeInnerColor = preset.eyeInnerColor;
    if (!state.logo.dataUrl) {
      state.logo.bgColor = preset.bgColor;
    }
    syncStyleUI();
    syncLogoUI();
    popPreviewCard();
    scheduleRender();
    if (!silent) showToast(`Applied "${preset.name}" palette`);
  }

  function shuffleStyle() {
    shuffleIdx = (shuffleIdx + 1) % PRESETS.length;
    const preset = PRESETS[shuffleIdx];
    const mod = MODULE_STYLES[(shuffleIdx + Math.floor(Math.random() * MODULE_STYLES.length)) % MODULE_STYLES.length];
    const eye = EYE_STYLES[(shuffleIdx + Math.floor(Math.random() * EYE_STYLES.length)) % EYE_STYLES.length];
    const angles = [45, 90, 135, 180, 225, 315];

    applyPreset(preset, true);
    state.style.moduleStyle = mod;
    state.style.eyeStyle = eye;
    if (preset.fgType === 'linear') {
      state.style.fgAngle = angles[Math.floor(Math.random() * angles.length)];
    }
    syncStyleUI();
    scheduleRender();

    dom.shuffleBtn.classList.remove('is-spinning');
    void dom.shuffleBtn.offsetWidth;
    dom.shuffleBtn.classList.add('is-spinning');
    showToast(`Shuffled: ${preset.name} · ${mod} + ${eye}`);
  }

  function syncColorPair(picker, hexInput, hexValue) {
    picker.value = hexValue;
    if (document.activeElement !== hexInput) {
      hexInput.value = hexValue.toUpperCase();
    }
  }

  function syncAngleUI() {
    const angle = ((state.style.fgAngle % 360) + 360) % 360;
    dom.fgAngleInput.value = String(state.style.fgAngle);
    dom.fgAngleVal.textContent = `${state.style.fgAngle}°`;
    dom.angleDialArm.style.transform = `rotate(${angle}deg)`;
    dom.angleDial.setAttribute('aria-valuenow', String(angle));
    dom.angleDial.style.background = `linear-gradient(${angle}deg, ${state.style.fgColor}, ${state.style.fgColor2})`;
    dom.angleChips.forEach((chip) => {
      chip.classList.toggle('is-active', Number(chip.dataset.angle) === angle);
    });
  }

  function syncEcUI() {
    const ec = state.style.ecLevel;
    dom.ecBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.ec === ec));
    });
    const info = QREncoder.EC_LEVELS[ec];
    dom.quickEcBadge.textContent = `${info.key} · ${info.pct}%`;
    dom.ecHint.textContent = EC_DESCRIPTIONS[ec];
    dom.ecHintStyle.textContent = EC_DESCRIPTIONS[ec];
  }

  function syncStyleUI() {
    const s = state.style;
    dom.fgTypeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.fgType === s.fgType));
    });
    const isSolid = s.fgType === 'solid';
    const isLinear = s.fgType === 'linear';
    dom.fgStop1Label.textContent = isSolid ? 'Foreground' : 'Stop 1';
    dom.fgStop2Wrap.classList.toggle('is-hidden', isSolid);
    dom.fgAngleWrap.classList.toggle('is-hidden', !isLinear);

    syncColorPair(dom.fgColorPicker, dom.fgColorHex, s.fgColor);
    syncColorPair(dom.fgColor2Picker, dom.fgColor2Hex, s.fgColor2);
    syncAngleUI();

    syncColorPair(dom.bgColorPicker, dom.bgColorHex, s.bgColor);
    dom.bgTransparent.checked = s.bgTransparent;
    dom.bgColorControl.classList.toggle('is-disabled', s.bgTransparent);

    dom.eyeCustom.checked = s.eyeCustom;
    dom.eyeOuterControl.classList.toggle('is-disabled', !s.eyeCustom);
    dom.eyeInnerControl.classList.toggle('is-disabled', !s.eyeCustom);
    syncColorPair(dom.eyeOuterPicker, dom.eyeOuterHex, s.eyeOuterColor);
    syncColorPair(dom.eyeInnerPicker, dom.eyeInnerHex, s.eyeInnerColor);

    dom.moduleStyleBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.moduleStyle === s.moduleStyle));
    });
    dom.eyeStyleBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.eyeStyle === s.eyeStyle));
    });

    dom.quietZoneInput.value = String(s.quietZone);
    dom.quietZoneVal.textContent = `${s.quietZone} mod`;
    dom.pixelSizeSelect.value = String(s.pixelSize);
    dom.downloadPngLabel.textContent = `PNG · ${s.pixelSize}px`;

    syncEcUI();
    syncPresetActiveUI();
    syncAuroraColors();
  }

  function syncLogoUI() {
    const l = state.logo;
    const hasLogo = Boolean(l.dataUrl);
    dom.logoActiveCard.classList.toggle('is-visible', hasLogo);
    dom.logoControlsWrap.classList.toggle('is-disabled', !hasLogo);
    dom.tabLogo.classList.toggle('has-logo', hasLogo);

    if (hasLogo) {
      dom.logoThumbImg.src = l.dataUrl;
      dom.logoFileName.textContent = l.fileName || 'brand-logo';
      dom.logoFileMeta.textContent = formatBytes(l.fileSize);
    } else {
      dom.logoThumbImg.removeAttribute('src');
    }

    const pct = Math.round(l.sizeRatio * 100);
    dom.logoSizeInput.value = String(pct);
    dom.logoSizeVal.textContent = `${pct}%`;
    dom.logoPaddingInput.value = String(l.padding);
    dom.logoPaddingVal.textContent = `${l.padding} px`;
    dom.logoShapeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.logoShape === l.shape));
    });
    dom.logoBgField.classList.toggle('is-hidden', l.shape === 'none');
    syncColorPair(dom.logoBgPicker, dom.logoBgHex, l.bgColor);
  }

  function syncModeUI() {
    dom.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
    });
    dom.modePanels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.modePanel === state.mode);
    });
    dom.modeFieldsTitle.textContent = MODE_TITLES[state.mode] || 'Content';

    if (!state.posterCustomCaption) {
      dom.posterHeadline.value = MODE_POSTER_CAPTIONS[state.mode] || 'SCAN ME';
    }

    const f = state.payloadFields;
    dom.wifiPasswordWrap.classList.toggle('is-hidden', f.wifiEncryption === 'nopass');
    dom.smsMessageWrap.classList.toggle('is-hidden', f.smsType === 'tel');
    dom.smsTypeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.smsType === f.smsType));
    });
    dom.textCharCount.textContent = `${f.text.length} chars`;
  }

  function syncStageViewUI() {
    dom.specimenStage.dataset.view = state.stageView;
    dom.stageViewBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.stageView === state.stageView));
    });
    dom.qrCard.style.transform = '';
  }

  function syncAllInputsFromState() {
    const f = state.payloadFields;
    dom.urlInput.value = f.url;
    dom.urlAutoHttps.checked = f.urlAutoHttps;
    dom.textInput.value = f.text;
    dom.wifiSsid.value = f.wifiSsid;
    dom.wifiEncryption.value = f.wifiEncryption;
    dom.wifiPassword.value = f.wifiPassword;
    dom.wifiPassword.type = 'password';
    dom.wifiHidden.checked = f.wifiHidden;
    dom.vcardFirst.value = f.vcardFirst;
    dom.vcardLast.value = f.vcardLast;
    dom.vcardPhone.value = f.vcardPhone;
    dom.vcardEmail.value = f.vcardEmail;
    dom.vcardCompany.value = f.vcardCompany;
    dom.vcardTitle.value = f.vcardTitle;
    dom.vcardWebsite.value = f.vcardWebsite;
    dom.emailTo.value = f.emailTo;
    dom.emailSubject.value = f.emailSubject;
    dom.emailBody.value = f.emailBody;
    dom.smsNumber.value = f.smsNumber;
    dom.smsMessage.value = f.smsMessage;

    syncStageViewUI();
    syncModeUI();
    syncStyleUI();
    syncLogoUI();
  }

  function activateTab(tabName) {
    state.activeTab = tabName;
    const idx = TAB_ORDER.indexOf(tabName);
    dom.tabIndicator.style.transform = `translateX(${Math.max(0, idx) * 100}%)`;
    dom.tabs.forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.setAttribute('aria-selected', String(active));
      tab.setAttribute('tabindex', active ? '0' : '-1');
    });
    Object.entries(dom.tabPanels).forEach(([key, panel]) => {
      panel.classList.toggle('is-active', key === tabName);
    });
  }

  dom.tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activateTab(tab.dataset.tab));
    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % dom.tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + dom.tabs.length) % dom.tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = dom.tabs.length - 1;
      if (nextIdx >= 0) {
        e.preventDefault();
        dom.tabs[nextIdx].focus();
        activateTab(dom.tabs[nextIdx].dataset.tab);
      }
    });
  });

  document.querySelectorAll('.panel-trigger').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const expanded = trigger.getAttribute('aria-expanded') === 'true';
      const panel = document.getElementById(trigger.getAttribute('aria-controls'));
      trigger.setAttribute('aria-expanded', String(!expanded));
      if (panel) panel.classList.toggle('is-open', !expanded);
    });
  });

  function setAngleFromPointer(clientX, clientY) {
    const rect = dom.angleDial.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rad = Math.atan2(clientX - cx, -(clientY - cy));
    let deg = Math.round(((rad * 180) / Math.PI + 360) % 360 / 5) * 5;
    if (deg === 360) deg = 0;
    state.style.fgAngle = deg;
    state.activePreset = null;
    syncPresetActiveUI();
    syncAngleUI();
    scheduleRender();
  }

  let isDialDragging = false;
  dom.angleDial.addEventListener('pointerdown', (e) => {
    isDialDragging = true;
    dom.angleDial.setPointerCapture(e.pointerId);
    setAngleFromPointer(e.clientX, e.clientY);
  });
  dom.angleDial.addEventListener('pointermove', (e) => {
    if (!isDialDragging) return;
    setAngleFromPointer(e.clientX, e.clientY);
  });
  const endDialDrag = () => { isDialDragging = false; };
  dom.angleDial.addEventListener('pointerup', endDialDrag);
  dom.angleDial.addEventListener('pointercancel', endDialDrag);
  dom.angleDial.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      state.style.fgAngle = (state.style.fgAngle + 15) % 360;
      syncAngleUI();
      scheduleRender();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      state.style.fgAngle = (state.style.fgAngle + 345) % 360;
      syncAngleUI();
      scheduleRender();
    }
  });

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!prefersReducedMotion) {
    dom.qrCard.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || (state.stageView === 'poster' && document.activeElement === dom.posterHeadline)) {
        return;
      }
      const rect = dom.qrCard.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotY = (px - 0.5) * 9;
      const rotX = (0.5 - py) * 9;
      dom.qrCard.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      dom.qrCard.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      dom.qrCard.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    });
    dom.qrCard.addEventListener('pointerleave', () => {
      dom.qrCard.style.transform = '';
    });
  }

  function bindColorPair(picker, hexInput, getVal, setVal, clearPreset = true) {
    picker.addEventListener('input', () => {
      const hex = picker.value.toLowerCase();
      setVal(hex);
      hexInput.value = hex.toUpperCase();
      if (clearPreset) {
        state.activePreset = null;
        syncPresetActiveUI();
      }
      syncAngleUI();
      scheduleRender();
    });

    hexInput.addEventListener('input', () => {
      const normalized = normalizeHex(hexInput.value);
      if (normalized) {
        setVal(normalized);
        picker.value = normalized;
        if (clearPreset) {
          state.activePreset = null;
          syncPresetActiveUI();
        }
        syncAngleUI();
        scheduleRender();
      }
    });

    hexInput.addEventListener('blur', () => {
      hexInput.value = getVal().toUpperCase();
    });
  }

  function handleLogoFile(file) {
    if (!file) return;
    const allowedMime = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const allowedExt = ['png', 'jpg', 'jpeg', 'svg', 'webp'];
    if (!allowedMime.includes(file.type) && !allowedExt.includes(ext)) {
      showToast('Unsupported format. Please choose PNG, JPG, SVG, or WebP.', 'error');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      showToast('Image is larger than 5 MB. Please upload a smaller logo.', 'error');
      return;
    }

    const isSvg = file.type === 'image/svg+xml' || ext === 'svg';
    const reader = new FileReader();
    reader.onerror = () => showToast('Could not read the selected image file.', 'error');
    reader.onload = () => {
      let dataUrl = '';
      if (isSvg) {
        let svgText = String(reader.result || '').trim();
        if (!/<svg[^>]*\sxmlns=/i.test(svgText)) {
          svgText = svgText.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
        }
        const openTagMatch = svgText.match(/<svg\b[^>]*>/i);
        if (openTagMatch) {
          const openTag = openTagMatch[0];
          const vbMatch = openTag.match(/\bviewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
          if (vbMatch && (!/\bwidth\s*=/i.test(openTag) || !/\bheight\s*=/i.test(openTag))) {
            let patched = openTag;
            if (!/\bwidth\s*=/i.test(patched)) patched = patched.replace(/<svg\b/i, `<svg width="${vbMatch[1]}"`);
            if (!/\bheight\s*=/i.test(patched)) patched = patched.replace(/<svg\b/i, `<svg height="${vbMatch[2]}"`);
            svgText = svgText.replace(openTag, patched);
          }
        }
        const utf8Bytes = new TextEncoder().encode(svgText);
        dataUrl = `data:image/svg+xml;base64,${bytesToBase64(utf8Bytes)}`;
      } else {
        dataUrl = String(reader.result || '');
      }

      const img = new Image();
      img.onload = () => {
        state.logo.dataUrl = dataUrl;
        state.logo.imageEl = img;
        state.logo.fileName = file.name;
        state.logo.fileSize = file.size;
        state.logo.bgColor = state.style.bgTransparent ? '#ffffff' : state.style.bgColor;

        let bumped = false;
        if (state.style.ecLevel !== 'H') {
          state.style.ecLevel = 'H';
          bumped = true;
        }
        syncStyleUI();
        syncLogoUI();
        popPreviewCard();
        scheduleRender();
        showToast(
          bumped
            ? 'Logo added · Error correction bumped to H (30%).'
            : 'Logo added and underlying modules cleared.'
        );
      };
      img.onerror = () => showToast('Unable to decode image. Try another logo file.', 'error');
      img.src = dataUrl;
    };

    if (isSvg) reader.readAsText(file);
    else reader.readAsDataURL(file);
  }

  function removeLogo() {
    state.logo.dataUrl = null;
    state.logo.imageEl = null;
    state.logo.fileName = '';
    state.logo.fileSize = 0;
    dom.logoFileInput.value = '';
    syncLogoUI();
    popPreviewCard();
    scheduleRender();
    showToast('Logo removed.');
  }

  function initTheme() {
    let theme = 'light';
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') theme = saved;
      else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
    } catch {
      // Ignore storage restrictions
    }
    dom.html.dataset.theme = theme;
  }

  function toggleTheme() {
    const next = dom.html.dataset.theme === 'dark' ? 'light' : 'dark';
    dom.html.classList.add('theme-switching');
    dom.html.dataset.theme = next;
    void dom.html.offsetHeight;
    requestAnimationFrame(() => {
      dom.html.classList.remove('theme-switching');
    });
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage restrictions
    }
  }

  function getExportFilename(ext) {
    return `qr-studio-${state.mode}-${state.style.pixelSize}px.${ext}`;
  }

  function bindEvents() {
    dom.themeToggleBtn.addEventListener('click', toggleTheme);
    dom.shuffleBtn.addEventListener('click', shuffleStyle);
    dom.scanPulseBtn.addEventListener('click', () => {
      if (!currentQr) return;
      triggerScanSweep();
      showToast('Scan sweep preview active');
    });

    dom.resetBtn.addEventListener('click', () => {
      const activeTab = state.activeTab;
      state = createDefaultState();
      state.activeTab = activeTab;
      dom.logoFileInput.value = '';
      syncAllInputsFromState();
      popPreviewCard();
      scheduleRender();
      showToast('Studio reset to defaults.');
    });

    dom.stageViewBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.stageView = btn.dataset.stageView;
        syncStageViewUI();
        popPreviewCard();
      });
    });

    dom.posterHeadline.addEventListener('input', () => {
      state.posterCustomCaption = dom.posterHeadline.value.trim().length > 0;
    });

    dom.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        syncModeUI();
        popPreviewCard();
        scheduleRender();
      });
    });

    dom.urlInput.addEventListener('input', () => {
      state.payloadFields.url = dom.urlInput.value;
      scheduleRender();
    });
    dom.urlAutoHttps.addEventListener('change', () => {
      state.payloadFields.urlAutoHttps = dom.urlAutoHttps.checked;
      scheduleRender();
    });
    dom.textInput.addEventListener('input', () => {
      state.payloadFields.text = dom.textInput.value;
      dom.textCharCount.textContent = `${state.payloadFields.text.length} chars`;
      scheduleRender();
    });

    dom.wifiSsid.addEventListener('input', () => {
      state.payloadFields.wifiSsid = dom.wifiSsid.value;
      scheduleRender();
    });
    dom.wifiEncryption.addEventListener('change', () => {
      state.payloadFields.wifiEncryption = dom.wifiEncryption.value;
      dom.wifiPasswordWrap.classList.toggle('is-hidden', state.payloadFields.wifiEncryption === 'nopass');
      scheduleRender();
    });
    dom.wifiPassword.addEventListener('input', () => {
      state.payloadFields.wifiPassword = dom.wifiPassword.value;
      scheduleRender();
    });
    dom.wifiTogglePass.addEventListener('click', () => {
      const isHidden = dom.wifiPassword.type === 'password';
      dom.wifiPassword.type = isHidden ? 'text' : 'password';
      dom.wifiTogglePass.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    });
    dom.wifiHidden.addEventListener('change', () => {
      state.payloadFields.wifiHidden = dom.wifiHidden.checked;
      scheduleRender();
    });

    [
      [dom.vcardFirst, 'vcardFirst'],
      [dom.vcardLast, 'vcardLast'],
      [dom.vcardPhone, 'vcardPhone'],
      [dom.vcardEmail, 'vcardEmail'],
      [dom.vcardCompany, 'vcardCompany'],
      [dom.vcardTitle, 'vcardTitle'],
      [dom.vcardWebsite, 'vcardWebsite'],
    ].forEach(([el, key]) => {
      el.addEventListener('input', () => {
        state.payloadFields[key] = el.value;
        scheduleRender();
      });
    });

    dom.emailTo.addEventListener('input', () => {
      state.payloadFields.emailTo = dom.emailTo.value;
      scheduleRender();
    });
    dom.emailSubject.addEventListener('input', () => {
      state.payloadFields.emailSubject = dom.emailSubject.value;
      scheduleRender();
    });
    dom.emailBody.addEventListener('input', () => {
      state.payloadFields.emailBody = dom.emailBody.value;
      scheduleRender();
    });

    dom.smsTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.payloadFields.smsType = btn.dataset.smsType;
        syncModeUI();
        scheduleRender();
      });
    });
    dom.smsNumber.addEventListener('input', () => {
      state.payloadFields.smsNumber = dom.smsNumber.value;
      scheduleRender();
    });
    dom.smsMessage.addEventListener('input', () => {
      state.payloadFields.smsMessage = dom.smsMessage.value;
      scheduleRender();
    });

    dom.fgTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.style.fgType = btn.dataset.fgType;
        state.activePreset = null;
        syncStyleUI();
        scheduleRender();
      });
    });

    bindColorPair(dom.fgColorPicker, dom.fgColorHex, () => state.style.fgColor, (v) => { state.style.fgColor = v; });
    bindColorPair(dom.fgColor2Picker, dom.fgColor2Hex, () => state.style.fgColor2, (v) => { state.style.fgColor2 = v; });

    dom.swapGradientBtn.addEventListener('click', () => {
      const tmp = state.style.fgColor;
      state.style.fgColor = state.style.fgColor2;
      state.style.fgColor2 = tmp;
      state.activePreset = null;
      syncStyleUI();
      scheduleRender();
    });

    dom.fgAngleInput.addEventListener('input', () => {
      state.style.fgAngle = Number(dom.fgAngleInput.value);
      state.activePreset = null;
      syncPresetActiveUI();
      syncAngleUI();
      scheduleRender();
    });
    dom.angleChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        state.style.fgAngle = Number(chip.dataset.angle);
        state.activePreset = null;
        syncPresetActiveUI();
        syncAngleUI();
        scheduleRender();
      });
    });

    bindColorPair(dom.bgColorPicker, dom.bgColorHex, () => state.style.bgColor, (v) => { state.style.bgColor = v; });
    dom.bgTransparent.addEventListener('change', () => {
      state.style.bgTransparent = dom.bgTransparent.checked;
      dom.bgColorControl.classList.toggle('is-disabled', state.style.bgTransparent);
      state.activePreset = null;
      syncPresetActiveUI();
      scheduleRender();
    });

    dom.eyeCustom.addEventListener('change', () => {
      state.style.eyeCustom = dom.eyeCustom.checked;
      dom.eyeOuterControl.classList.toggle('is-disabled', !state.style.eyeCustom);
      dom.eyeInnerControl.classList.toggle('is-disabled', !state.style.eyeCustom);
      state.activePreset = null;
      syncPresetActiveUI();
      scheduleRender();
    });
    bindColorPair(dom.eyeOuterPicker, dom.eyeOuterHex, () => state.style.eyeOuterColor, (v) => { state.style.eyeOuterColor = v; });
    bindColorPair(dom.eyeInnerPicker, dom.eyeInnerHex, () => state.style.eyeInnerColor, (v) => { state.style.eyeInnerColor = v; });

    dom.moduleStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.style.moduleStyle = btn.dataset.moduleStyle;
        dom.moduleStyleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        popPreviewCard();
        scheduleRender();
      });
    });
    dom.eyeStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.style.eyeStyle = btn.dataset.eyeStyle;
        dom.eyeStyleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        popPreviewCard();
        scheduleRender();
      });
    });

    dom.quietZoneInput.addEventListener('input', () => {
      state.style.quietZone = Number(dom.quietZoneInput.value);
      dom.quietZoneVal.textContent = `${state.style.quietZone} mod`;
      scheduleRender();
    });
    dom.pixelSizeSelect.addEventListener('change', () => {
      state.style.pixelSize = Number(dom.pixelSizeSelect.value);
      dom.downloadPngLabel.textContent = `PNG · ${state.style.pixelSize}px`;
      scheduleRender();
    });

    dom.ecBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.style.ecLevel = btn.dataset.ec;
        syncEcUI();
        scheduleRender();
      });
    });

    dom.logoDropzone.addEventListener('click', () => dom.logoFileInput.click());
    dom.logoDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dom.logoFileInput.click();
      }
    });
    dom.logoFileInput.addEventListener('change', (e) => {
      handleLogoFile(e.target.files && e.target.files[0]);
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      dom.logoDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dom.logoDropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dom.logoDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dom.logoDropzone.classList.remove('is-dragover');
      });
    });
    dom.logoDropzone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleLogoFile(file);
    });

    dom.logoRemoveBtn.addEventListener('click', removeLogo);

    dom.logoSizeInput.addEventListener('input', () => {
      const pct = Math.min(28, Math.max(10, Number(dom.logoSizeInput.value)));
      state.logo.sizeRatio = pct / 100;
      dom.logoSizeVal.textContent = `${pct}%`;
      scheduleRender();
    });
    dom.logoPaddingInput.addEventListener('input', () => {
      state.logo.padding = Number(dom.logoPaddingInput.value);
      dom.logoPaddingVal.textContent = `${state.logo.padding} px`;
      scheduleRender();
    });
    dom.logoShapeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.logo.shape = btn.dataset.logoShape;
        syncLogoUI();
        scheduleRender();
      });
    });
    bindColorPair(dom.logoBgPicker, dom.logoBgHex, () => state.logo.bgColor, (v) => { state.logo.bgColor = v; }, false);

    dom.downloadPngBtn.addEventListener('click', async () => {
      if (!currentQr) return;
      try {
        await QRRenderer.downloadPNG(currentQr, buildRenderOptions(), getExportFilename('png'));
        showToast(`Downloaded PNG (${state.style.pixelSize}×${state.style.pixelSize}px)`);
      } catch (err) {
        showToast(err.message || 'PNG export failed.', 'error');
      }
    });

    dom.downloadSvgBtn.addEventListener('click', () => {
      if (!currentQr) return;
      try {
        QRRenderer.downloadSVG(currentQr, buildRenderOptions(), getExportFilename('svg'));
        showToast('Downloaded lossless vector SVG');
      } catch (err) {
        showToast(err.message || 'SVG export failed.', 'error');
      }
    });

    dom.copyBtn.addEventListener('click', async () => {
      if (!currentQr) return;
      try {
        await QRRenderer.copyPNGToClipboard(currentQr, buildRenderOptions());
        clearTimeout(copyTimer);
        dom.copyBtn.classList.add('is-copied');
        dom.copyBtnLabel.textContent = 'Copied!';
        dom.copyBtnIcon.innerHTML = '<polyline points="20 6 9 17 4 12" />';
        showToast('QR image copied to clipboard!');
        copyTimer = setTimeout(() => {
          dom.copyBtn.classList.remove('is-copied');
          dom.copyBtnLabel.textContent = 'Copy Image';
          dom.copyBtnIcon.innerHTML =
            '<rect width="14" height="14" x="8" y="8" rx="2" ry="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />';
        }, 1800);
      } catch (err) {
        showToast(
          'Clipboard copy requires HTTPS/localhost and browser ClipboardItem support.',
          'warn'
        );
        console.warn('Clipboard copy failed:', err);
      }
    });

    dom.payloadToggle.addEventListener('click', () => {
      const open = dom.payloadToggle.getAttribute('aria-expanded') === 'true';
      dom.payloadToggle.setAttribute('aria-expanded', String(!open));
      dom.payloadContent.classList.toggle('is-open', !open);
    });

    window.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        shuffleStyle();
      } else if (key === 't') {
        e.preventDefault();
        toggleTheme();
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(scheduleRender, 120);
    });
  }

  initTheme();
  renderPresetGrid();
  syncAllInputsFromState();
  bindEvents();
  renderNow();
})();
