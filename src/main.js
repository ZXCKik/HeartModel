import './style.css';
import { HeartExperience } from './heart.js';
import { PARTS, PARTS_BY_ID, CATEGORY } from './content.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const dom = {
  app: $('#app'),
  stage: $('#stage'),
  canvas: $('#heart-canvas'),
  catalogButton: $('#catalogButton'),
  catalogTool: $('#catalogTool'),
  aboutButton: $('#aboutButton'),
  gestureHint: $('#gestureHint'),
  infoCard: $('#infoCard'),
  infoClose: $('#infoClose'),
  infoDot: $('#infoDot'),
  infoCategory: $('#infoCategory'),
  infoName: $('#infoName'),
  infoEnglish: $('#infoEnglish'),
  infoSummary: $('#infoSummary'),
  detailButton: $('#detailButton'),
  playButton: $('#playButton'),
  playButtonText: $('#playButtonText'),
  cutButton: $('#cutButton'),
  spinButton: $('#spinButton'),
  resetButton: $('#resetButton'),
  statusLabel: $('#statusLabel'),
  statusText: $('#statusText'),
  phaseFill: $('#phaseFill'),
  controlShell: $('.control-shell'),
  bpmChip: $('#bpmChip'),
  annotations: $('#annotations'),
  annotationLines: $('#annotationLines'),
  chamberModeLabel: $('#chamberModeLabel'),
  catalogList: $('#catalogList'),
  loading: $('#loading'),
  loadingBar: $('#loadingBar'),
  loadingPercent: $('#loadingPercent'),
  loadingText: $('#loadingText'),
  fatal: $('#fatal'),
  fatalMessage: $('#fatalMessage'),
  retryButton: $('#retryButton'),
  detailLayer: $('#detailLayer'),
  catalogLayer: $('#catalogLayer'),
  aboutLayer: $('#aboutLayer'),
  detailScroll: $('#detailScroll'),
};

let heart = null;
let currentPart = null;
let currentSheet = null;
let lastFocusedElement = null;
let hideInfoTimer = 0;
let gestureTimer = 0;
let loadingTarget = 0;
let loadingShown = 0;
let appReady = false;
let phaseCache = '';
let lastPlayingState = null;
const loadStartedAt = performance.now();

const chamberTags = new Map();
const chamberLineGroups = new Map();

const phaseValveText = {
  'atrial': '房室瓣开放 · 半月瓣关闭',
  'iso-contract': '四组瓣膜关闭 · 容积不变',
  'ejection': '半月瓣开放 · 房室瓣关闭',
  'iso-relax': '四组瓣膜关闭 · 容积不变',
  'filling': '房室瓣开放 · 半月瓣关闭',
};

function setLoadingProgress(value, text) {
  loadingTarget = Math.max(loadingTarget, Math.min(1, value));
  if (text) dom.loadingText.textContent = text;
}

function paintLoading() {
  loadingShown += (loadingTarget - loadingShown) * 0.18;
  if (loadingTarget - loadingShown < 0.001) loadingShown = loadingTarget;
  dom.loadingBar.style.width = `${Math.round(loadingShown * 100)}%`;
  dom.loadingPercent.textContent = `${Math.round(loadingShown * 100)}%`;
  if (!appReady) requestAnimationFrame(paintLoading);
}

function hideLoading() {
  const elapsed = performance.now() - loadStartedAt;
  const remaining = Math.max(0, 760 - elapsed);
  window.setTimeout(() => {
    setLoadingProgress(1, '准备就绪');
    loadingShown = 1;
    dom.loadingBar.style.width = '100%';
    dom.loadingPercent.textContent = '100%';
    window.setTimeout(() => {
      dom.loading.classList.add('is-hidden');
      dom.app.removeAttribute('aria-busy');
      window.setTimeout(() => {
        dom.loading.hidden = true;
      }, 760);
    }, 260);
  }, remaining);
}

function showFatal(message) {
  appReady = true;
  dom.loading.classList.add('is-hidden');
  dom.loading.hidden = true;
  dom.fatal.hidden = false;
  dom.fatalMessage.textContent = message || '请确认浏览器支持 WebGL，并尝试刷新页面。';
}

function dismissGestureHint() {
  if (dom.gestureHint.classList.contains('is-hidden')) return;
  dom.gestureHint.classList.add('is-hidden');
  window.clearTimeout(gestureTimer);
}

function scheduleGestureHint() {
  window.clearTimeout(gestureTimer);
  gestureTimer = window.setTimeout(() => {
    dismissGestureHint();
  }, 7200);
}

function formatCategory(part) {
  const category = CATEGORY[part.category];
  return `${category.label} · ${category.en}`;
}

function buildCatalog() {
  const order = ['chamber', 'valve', 'vessel', 'coronary', 'conduction'];
  const fragment = document.createDocumentFragment();
  for (const key of order) {
    const category = CATEGORY[key];
    const items = PARTS.filter((part) => part.category === key);
    const group = document.createElement('section');
    group.className = 'catalog-group';
    const head = document.createElement('div');
    head.className = 'catalog-group__head';
    head.innerHTML = `<span>${category.en}</span><span>${category.label}</span><span class="catalog-group__rule"></span>`;
    group.appendChild(head);
    for (const part of items) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'catalog-row';
      row.dataset.partId = part.id;
      row.innerHTML = `
        <span class="catalog-row__dot" style="background:${part.tint};box-shadow:0 0 8px ${hexToRgba(part.tint, 0.5)}"></span>
        <span class="catalog-row__copy">
          <span class="catalog-row__name">${part.name}</span>
          <span class="catalog-row__en">${part.english}</span>
        </span>
        ${part.internal ? '<span class="catalog-row__badge">剖面</span>' : ''}
        <span class="catalog-row__arrow"><svg viewBox="0 0 16 16" fill="none"><path d="M6 3.5 10.5 8 6 12.5"/></svg></span>
      `;
      row.addEventListener('click', () => {
        closeSheet(dom.catalogLayer, { restoreFocus: false });
        window.setTimeout(() => {
          selectPart(part.id, { fromCatalog: true });
        }, 80);
      });
      group.appendChild(row);
    }
    fragment.appendChild(group);
  }
  dom.catalogList.replaceChildren(fragment);
}

function hexToRgba(hex, alpha) {
  const value = hex.replace('#', '');
  const bigint = parseInt(value.length === 3 ? value.split('').map((c) => c + c).join('') : value, 16);
  return `rgba(${(bigint >> 16) & 255}, ${(bigint >> 8) & 255}, ${bigint & 255}, ${alpha})`;
}

function updateCatalogSelection() {
  $$('.catalog-row').forEach((row) => {
    row.classList.toggle('is-selected', row.dataset.partId === currentPart?.id);
    row.setAttribute('aria-current', row.dataset.partId === currentPart?.id ? 'true' : 'false');
  });
}

function updateInfoCard(part) {
  if (!part) {
    dom.stage.classList.remove('has-card');
    dom.infoCard.classList.remove('is-visible');
    window.clearTimeout(hideInfoTimer);
    hideInfoTimer = window.setTimeout(() => {
      if (!currentPart) dom.infoCard.hidden = true;
    }, 320);
    updateStaticStatus();
    return;
  }
  window.clearTimeout(hideInfoTimer);
  const category = CATEGORY[part.category];
  dom.infoCard.style.setProperty('--info-accent', part.tint);
  dom.infoDot.style.background = part.tint;
  dom.infoDot.style.boxShadow = `0 0 9px ${hexToRgba(part.tint, 0.6)}`;
  dom.infoCategory.textContent = formatCategory(part);
  dom.infoName.textContent = part.name;
  dom.infoEnglish.textContent = part.english;
  dom.infoSummary.textContent = part.summary;
  dom.infoCard.hidden = false;
  dom.stage.classList.add('has-card');
  dismissGestureHint();
  requestAnimationFrame(() => dom.infoCard.classList.add('is-visible'));
  updateCatalogSelection();
  updateStaticStatus();
}

function updateStaticStatus() {
  if (!appReady || heart?.state.playing) return;
  if (currentPart) {
    dom.statusLabel.textContent = '已选';
    dom.statusText.textContent = `${currentPart.name} · 轻触空白处退出选择`;
  } else if (heart?.state.cutaway) {
    dom.statusLabel.textContent = '剖面';
    dom.statusText.textContent = '四腔视图 · 血管已隐去 · 点按编号标注可定位心腔';
  } else {
    dom.statusLabel.textContent = '静息';
    dom.statusText.textContent = '60 BPM · 轻触结构开始探索 · 剖面查看四腔';
  }
}

function updatePlayingUI(playing) {
  lastPlayingState = playing;
  dom.playButton.classList.toggle('is-playing', playing);
  dom.playButton.setAttribute('aria-pressed', String(playing));
  dom.playButtonText.textContent = playing ? '暂停' : '播放';
  dom.bpmChip.classList.toggle('is-live', playing);
  dom.controlShell.classList.toggle('is-playing', playing);
  dom.app.classList.toggle('is-playing', playing);
  if (!playing) {
    dom.phaseFill.style.width = '0%';
    phaseCache = '';
    updateStaticStatus();
  } else {
    dismissGestureHint();
  }
}

function updateCutawayUI(cutaway) {
  dom.cutButton.classList.toggle('is-active', cutaway);
  dom.cutButton.setAttribute('aria-pressed', String(cutaway));
  dom.annotations.classList.toggle('is-on', cutaway);
  dom.chamberModeLabel.hidden = !cutaway;
  if (cutaway) {
    ensureChamberAnnotations();
  }
  if (!heart?.state.playing) updateStaticStatus();
}

function ensureChamberAnnotations() {
  if (chamberTags.size) return;
  const order = ['right-atrium', 'right-ventricle', 'left-atrium', 'left-ventricle'];
  order.forEach((id, index) => {
    const part = PARTS_BY_ID[id];
    const side = id.startsWith('right') ? 'right' : 'left';
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = `chamber-tag chamber-tag--${side}`;
    tag.dataset.partId = id;
    tag.innerHTML = `
      <span class="chamber-tag__dot"></span>
      <span class="chamber-tag__num">0${index + 1}</span>
      <span>${part.name}</span>
    `;
    tag.style.display = 'none';
    tag.addEventListener('click', (event) => {
      event.stopPropagation();
      selectPart(id);
    });
    dom.annotations.appendChild(tag);
    chamberTags.set(id, tag);

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('stroke', side === 'right' ? 'rgba(142,172,246,0.7)' : 'rgba(244,158,136,0.7)');
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('r', '2.2');
    circle.setAttribute('fill', side === 'right' ? '#8facf6' : '#f49e88');
    group.appendChild(line);
    group.appendChild(circle);
    group.style.display = 'none';
    dom.annotationLines.appendChild(group);
    chamberLineGroups.set(id, group);
  });
}

function updateChamberAnnotations(markers) {
  if (!heart?.state.cutaway) return;
  ensureChamberAnnotations();
  if (!markers?.length) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dockRect = $('.dock').getBoundingClientRect();
  const topBarRect = $('#topbar').getBoundingClientRect();
  const topLimit = Math.max(96, topBarRect.bottom + 28);
  const bottomLimit = Math.max(topLimit + 60, dockRect.top - 18);
  const offsets = {
    'right-atrium': { dx: -62, dy: -50 },
    'right-ventricle': { dx: -22, dy: 54 },
    'left-atrium': { dx: 32, dy: -58 },
    'left-ventricle': { dx: 50, dy: 48 },
  };
  const placed = [];
  for (const marker of markers) {
    const tag = chamberTags.get(marker.partId);
    const group = chamberLineGroups.get(marker.partId);
    if (!tag || !group) continue;
    if (!marker.visible) {
      tag.style.display = 'none';
      group.style.display = 'none';
      continue;
    }
    tag.style.display = '';
    group.style.display = '';
    const width = tag.offsetWidth || 82;
    const height = tag.offsetHeight || 26;
    const offset = offsets[marker.partId] || { dx: 0, dy: 0 };
    let centerX = marker.x + offset.dx;
    let centerY = marker.y + offset.dy;
    centerX = Math.min(vw - width / 2 - 12, Math.max(width / 2 + 12, centerX));
    centerY = Math.min(bottomLimit - height / 2, Math.max(topLimit + height / 2, centerY));

    // Very small collision relaxation: nudge labels apart vertically.
    for (let attempt = 0; attempt < 4; attempt++) {
      const rect = { left: centerX - width / 2, right: centerX + width / 2, top: centerY - height / 2, bottom: centerY + height / 2 };
      const overlap = placed.find((other) =>
        rect.left < other.right + 6 &&
        rect.right > other.left - 6 &&
        rect.top < other.bottom + 6 &&
        rect.bottom > other.top - 6
      );
      if (!overlap) break;
      if (centerY < vh / 2) centerY = overlap.bottom + height / 2 + 8;
      else centerY = overlap.top - height / 2 - 8;
      centerY = Math.min(bottomLimit - height / 2, Math.max(topLimit + height / 2, centerY));
    }

    const left = centerX - width / 2;
    const top = centerY - height / 2;
    placed.push({ left, top, right: left + width, bottom: top + height });
    tag.style.left = `${left}px`;
    tag.style.top = `${top}px`;
    tag.classList.toggle('is-active', currentPart?.id === marker.partId);

    const line = group.querySelector('line');
    const circle = group.querySelector('circle');
    line.setAttribute('x1', marker.x);
    line.setAttribute('y1', marker.y);
    line.setAttribute('x2', centerX);
    line.setAttribute('y2', centerY);
    circle.setAttribute('cx', marker.x);
    circle.setAttribute('cy', marker.y);
  }
}

function updatePhase(frame) {
  if (!frame?.playing) {
    if (lastPlayingState) updatePlayingUI(false);
    return;
  }
  lastPlayingState = true;
  const phase = frame.phase;
  const phaseInfo = heart?.getPhaseInfo(phase);
  if (!phaseInfo) return;
  const key = phaseInfo.id;
  dom.phaseFill.style.width = `${Math.min(100, Math.max(0, phase * 100))}%`;
  if (phaseCache !== key) {
    phaseCache = key;
    dom.statusLabel.textContent = phaseInfo.label;
    dom.statusText.textContent = phaseValveText[phaseInfo.id] || '心动周期进行中';
  }
}

function selectPart(partId, options = {}) {
  if (!heart || !appReady) return;
  dismissGestureHint();
  heart.selectPart(partId, options);
}

function clearPartSelection() {
  if (!heart) return;
  heart.clearSelection();
}

function updateAllStateFromHeart() {
  if (!heart) return;
  const selected = currentPart;
  updateInfoCard(selected);
  updateCutawayUI(heart.state.cutaway);
  updatePlayingUI(heart.state.playing);
  dom.spinButton.classList.toggle('is-active', heart.autoRotateEnabled);
  dom.spinButton.setAttribute('aria-pressed', String(heart.autoRotateEnabled));
}

/* ————————— sheets ————————— */

function getFocusable(layer) {
  return [...layer.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')].filter(
    (element) => !element.disabled && element.getClientRects().length
  );
}

function openSheet(layer) {
  if (!layer) return;
  if (currentSheet && currentSheet !== layer) closeSheet(currentSheet, { restoreFocus: false, instant: true });
  lastFocusedElement = document.activeElement;
  layer.hidden = false;
  layer.setAttribute('aria-hidden', 'false');
  layer.classList.remove('is-open');
  requestAnimationFrame(() => {
    layer.classList.add('is-open');
  });
  currentSheet = layer;
  heart?.setSuspended(true);
  const closeButton = layer.querySelector('.sheet__close');
  window.setTimeout(() => closeButton?.focus({ preventScroll: true }), 120);
}

function closeSheet(layer = currentSheet, options = {}) {
  if (!layer) return;
  layer.classList.remove('is-open');
  layer.setAttribute('aria-hidden', 'true');
  const delay = options.instant ? 0 : 460;
  window.setTimeout(() => {
    if (!layer.classList.contains('is-open')) layer.hidden = true;
  }, delay);
  if (currentSheet === layer) currentSheet = null;
  if (!currentSheet) heart?.setSuspended(false);
  if (options.restoreFocus !== false) {
    const focusTarget = lastFocusedElement;
    if (focusTarget?.isConnected && typeof focusTarget.focus === 'function') {
      window.setTimeout(() => focusTarget.focus({ preventScroll: true }), delay ? 80 : 0);
    }
    lastFocusedElement = null;
  }
}

function openCatalog() {
  buildCatalog();
  updateCatalogSelection();
  openSheet(dom.catalogLayer);
}

function openAbout() {
  openSheet(dom.aboutLayer);
}

function openDetail(part) {
  if (!part) return;
  const category = CATEGORY[part.category];
  $('#detailKicker').textContent = `${category.en} · ${category.label}`;
  $('#detailTitle').textContent = part.name;
  $('#detailLatin').textContent = `${part.english} · ${part.latin}`;
  const body = $('#detailBody');
  body.replaceChildren(
    ...part.details.map((paragraph) => {
      const p = document.createElement('p');
      p.textContent = paragraph;
      return p;
    })
  );
  const facts = $('#detailFacts');
  facts.replaceChildren(
    ...part.facts.flatMap(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'fact-row';
      const labelEl = document.createElement('span');
      labelEl.className = 'fact-row__label';
      labelEl.textContent = label;
      const valueEl = document.createElement('span');
      valueEl.className = 'fact-row__value';
      valueEl.textContent = value;
      row.append(labelEl, valueEl);
      return [row];
    })
  );
  $('#detailCycle').textContent = part.cycle;
  openSheet(dom.detailLayer);
  dom.detailScroll.scrollTop = 0;
}

/* ————————— loading + init ————————— */

function setupEvents() {
  dom.catalogButton.addEventListener('click', openCatalog);
  dom.catalogTool.addEventListener('click', openCatalog);
  dom.aboutButton.addEventListener('click', openAbout);
  dom.playButton.addEventListener('click', () => {
    heart?.togglePlaying();
    dismissGestureHint();
  });
  dom.cutButton.addEventListener('click', () => {
    if (!heart) return;
    const next = !heart.state.cutaway;
    if (next && currentPart && ['vessel', 'coronary'].includes(currentPart.category)) {
      heart.selectPart(null, { autoCut: false });
    }
    if (!next && currentPart?.internal) {
      heart.selectPart(null, { autoCut: false });
    }
    heart.setCutaway(next);
    dismissGestureHint();
  });
  dom.spinButton.addEventListener('click', () => {
    if (!heart) return;
    heart.setAutoRotate(!heart.autoRotateEnabled);
    dom.spinButton.classList.toggle('is-active', heart.autoRotateEnabled);
    dom.spinButton.setAttribute('aria-pressed', String(heart.autoRotateEnabled));
  });
  dom.resetButton.addEventListener('click', () => {
    if (!heart) return;
    heart.resetView();
    if (currentPart) selectPart(null, { autoCut: false });
    dismissGestureHint();
  });
  dom.infoClose.addEventListener('click', () => {
    if (heart) heart.clearSelection();
  });
  dom.detailButton.addEventListener('click', () => {
    if (currentPart) openDetail(currentPart);
  });
  dom.retryButton.addEventListener('click', () => window.location.reload());

  $$('[data-close]').forEach((element) => {
    element.addEventListener('click', () => closeSheet(document.getElementById(element.dataset.close)));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (currentSheet) {
        closeSheet(currentSheet);
      } else if (currentPart) {
        clearPartSelection();
      }
      return;
    }
    if (event.key === 'Tab' && currentSheet) {
      const focusable = getFocusable(currentSheet);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  setupCanvasGestures();
  window.addEventListener('resize', () => {
    if (heart?.state.cutaway) {
      requestAnimationFrame(updateChamberAnnotationsFromHeart);
    }
  });

  dom.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    showFatal('图形上下文已丢失。请刷新页面重新载入心脏模型。');
  });

  dom.stage.addEventListener('pointerdown', dismissGestureHint, { passive: true });
}

function updateChamberAnnotationsFromHeart() {
  if (!heart?.state.cutaway) return;
  updateChamberAnnotations(heart.markerPositions());
}

function setupCanvasGestures() {
  const canvas = dom.canvas;
  const activePointers = new Map();
  let tapStart = null;
  let lastEmptyTap = 0;

  const getDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    dismissGestureHint();
    if (activePointers.size === 1) {
      tapStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
        moved: false,
        multi: false,
      };
    } else if (tapStart) {
      tapStart.multi = true;
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (tapStart && event.pointerId === tapStart.id) {
      if (getDistance({ x: event.clientX, y: event.clientY }, { x: tapStart.x, y: tapStart.y }) > 9) {
        tapStart.moved = true;
      }
    }
  });

  const finishPointer = (event, cancelled = false) => {
    const start = tapStart;
    activePointers.delete(event.pointerId);
    if (!start || start.id !== event.pointerId) {
      if (activePointers.size === 0) tapStart = null;
      return;
    }
    if (!cancelled && !start.moved && !start.multi) {
      const duration = performance.now() - start.time;
      if (duration < 620) handleTap(event.clientX, event.clientY, performance.now());
    }
    if (activePointers.size === 0) tapStart = null;
  };

  canvas.addEventListener('pointerup', (event) => finishPointer(event));
  canvas.addEventListener('pointercancel', (event) => finishPointer(event, true));

  function handleTap(clientX, clientY, time) {
    if (!heart || !appReady) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const partId = heart.pick(x, y);
    if (partId) {
      lastEmptyTap = 0;
      selectPart(partId);
      return;
    }
    if (currentPart) {
      clearPartSelection();
      lastEmptyTap = 0;
      return;
    }
    if (time - lastEmptyTap < 320) {
      heart.resetView();
      lastEmptyTap = 0;
    } else {
      lastEmptyTap = time;
    }
  }
}

function setupHeartCallbacks() {
  return {
    onProgress(value) {
      setLoadingProgress(Math.min(0.94, 0.08 + value * 0.86));
      if (value > 0.72) setLoadingTextOnce('正在雕刻冠状动脉');
    },
    onReady() {
      appReady = true;
      setLoadingProgress(1, '解剖网格就绪');
      window.setTimeout(() => updateStaticStatus(), 60);
      hideLoading();
      scheduleGestureHint();
      if (heart) {
        updateAllStateFromHeart();
      }
    },
    onError(error) {
      console.error(error);
      showFatal('无法载入三维解剖网格。请检查网络连接后重试，或确认当前浏览器支持 WebGL。');
    },
    onSelect(part) {
      currentPart = part || null;
      updateInfoCard(currentPart);
      updateCatalogSelection();
      updateChamberAnnotationsFromHeart();
    },
    onPlayChange(playing) {
      updatePlayingUI(playing);
    },
    onCutawayChange(cutaway) {
      updateCutawayUI(cutaway);
      if (cutaway) {
        requestAnimationFrame(updateChamberAnnotationsFromHeart);
      }
    },
    onAutoRotateChange(enabled) {
      dom.spinButton.classList.toggle('is-active', enabled);
      dom.spinButton.setAttribute('aria-pressed', String(enabled));
    },
    onFrame(frame) {
      if (dom.annotations.classList.contains('is-on')) {
        updateChamberAnnotations(frame.markers);
      }
      if (frame.playing) {
        updatePhase(frame);
      } else if (lastPlayingState) {
        updatePlayingUI(false);
      }
    },
  };
}

let loadingTextFlag = false;
function setLoadingTextOnce(text) {
  if (loadingTextFlag) return;
  loadingTextFlag = true;
  dom.loadingText.textContent = text;
}

async function start() {
  buildCatalog();
  setupEvents();
  paintLoading();
  dom.app.setAttribute('aria-busy', 'true');
  setLoadingProgress(0.06, '解剖网格加载中');

  try {
    heart = new HeartExperience(dom.canvas, setupHeartCallbacks());
    window.__heart = heart;
    await heart.init();
  } catch (error) {
    console.error(error);
    if (dom.fatal.hidden) {
      showFatal('无法初始化三维渲染。请确认浏览器支持 WebGL，并检查网络连接后重试。');
    }
  }
}

start();
