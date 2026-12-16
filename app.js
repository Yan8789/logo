(() => {
  'use strict';

  // DOM Elements
  const stageContainer = document.getElementById('stageContainer');
  const emptyDropzone = document.getElementById('emptyDropzone');
  const openPhotoBtn = document.getElementById('openPhotoBtn');
  const changePhotoBtn = document.getElementById('changePhotoBtn');
  const photoMetaBadge = document.getElementById('photoMetaBadge');
  const topExportBtn = document.getElementById('topExportBtn');
  const exportBtn = document.getElementById('exportBtn');
  const canvasWrapper = document.getElementById('canvasWrapper');
  const canvas = document.getElementById('editorCanvas');
  const ctx = canvas.getContext('2d');
  const dragOverlay = document.getElementById('dragOverlay');
  const stageHintBar = document.getElementById('stageHintBar');

  const eyedropperPreview = document.getElementById('eyedropperPreview');
  const eyedropperSwatch = document.getElementById('eyedropperSwatch');
  const eyedropperHex = document.getElementById('eyedropperHex');

  const basePhotoInput = document.getElementById('basePhotoInput');
  const customOverlayInput = document.getElementById('customOverlayInput');
  const uploadCustomBtn = document.getElementById('uploadCustomBtn');
  const addRectShapeBtn = document.getElementById('addRectShapeBtn');
  const addEllipseShapeBtn = document.getElementById('addEllipseShapeBtn');

  const categoryTabs = document.getElementById('categoryTabs');
  const badgeGrid = document.getElementById('badgeGrid');
  const customBadgeSection = document.getElementById('customBadgeSection');
  const customBadgeGrid = document.getElementById('customBadgeGrid');

  const layerCountBadge = document.getElementById('layerCountBadge');
  const layerList = document.getElementById('layerList');

  const inspectorEmpty = document.getElementById('inspectorEmpty');
  const inspectorControls = document.getElementById('inspectorControls');
  const resetLayerBtn = document.getElementById('resetLayerBtn');

  // Shape Inspector Elements
  const shapeInspectorGroup = document.getElementById('shapeInspectorGroup');
  const shapeTypeButtons = shapeInspectorGroup.querySelectorAll('.seg-btn');
  const shapeColorInput = document.getElementById('shapeColorInput');
  const shapeColorHex = document.getElementById('shapeColorHex');
  const eyedropperBtn = document.getElementById('eyedropperBtn');
  const radiusControlGroup = document.getElementById('radiusControlGroup');
  const radiusSlider = document.getElementById('radiusSlider');
  const radiusValue = document.getElementById('radiusValue');
  const shapeWidthSlider = document.getElementById('shapeWidthSlider');
  const shapeWidthValue = document.getElementById('shapeWidthValue');
  const shapeHeightSlider = document.getElementById('shapeHeightSlider');
  const shapeHeightValue = document.getElementById('shapeHeightValue');

  // Image & Common Inspector Elements
  const imageScaleGroup = document.getElementById('imageScaleGroup');
  const scaleSlider = document.getElementById('scaleSlider');
  const scaleValue = document.getElementById('scaleValue');
  const rotationSlider = document.getElementById('rotationSlider');
  const rotationValue = document.getElementById('rotationValue');
  const zeroRotationBtn = document.getElementById('zeroRotationBtn');
  const opacitySlider = document.getElementById('opacitySlider');
  const opacityValue = document.getElementById('opacityValue');
  const duplicateLayerBtn = document.getElementById('duplicateLayerBtn');
  const deleteLayerBtn = document.getElementById('deleteLayerBtn');

  const exportFormat = document.getElementById('exportFormat');
  const qualityGroup = document.getElementById('qualityGroup');
  const exportQuality = document.getElementById('exportQuality');
  const qualityValue = document.getElementById('qualityValue');
  const toastEl = document.getElementById('toast');

  // Application State
  const state = {
    baseImage: null,       // HTMLImageElement
    baseFileName: 'photo',
    sampleCanvas: null,    // Offscreen canvas for fast eyedropper sampling
    sampleCtx: null,
    displayWidth: 0,
    displayHeight: 0,
    viewScale: 1,          // displayWidth / naturalWidth
    layers: [],            // Bottom-to-top render order
    selectedId: null,
    activeCategory: 'all',
    customPresets: [],
    nextLayerId: 1,
    shapeCounter: 1,
    eyedropperActive: false,
    draggedDisplayIdx: null,
    snapGuides: { x: false, y: false },
    interaction: null      // { type: 'move' | 'resize' | 'resize-edge' | 'rotate', ... }
  };

  let toastTimer = null;

  // =========================================================================
  // Utilities
  // =========================================================================

  function showToast(message, duration = 2600) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, duration);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`無法載入圖片：${src}`));
      img.src = src;
    });
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('讀取檔案失敗'));
      reader.readAsDataURL(file);
    });
  }

  function getSelectedLayer() {
    return state.layers.find((l) => l.id === state.selectedId) || null;
  }

  function getLayerDimensions(layer) {
    if (layer.kind === 'shape') {
      return { width: layer.width, height: layer.height };
    }
    const aspect = layer.img.naturalWidth / (layer.img.naturalHeight || 1);
    return {
      width: layer.width,
      height: layer.width / aspect
    };
  }

  function radToDeg(rad) {
    return (rad * 180) / Math.PI;
  }

  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function normalizeAngleDeg(deg) {
    let a = ((deg + 180) % 360 + 360) % 360 - 180;
    if (a === -180) a = 180;
    return Math.round(a);
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  // =========================================================================
  // Eyedropper (Direct Base Photo Color Sampling)
  // =========================================================================

  function buildSampleCanvas(img) {
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const sw = Math.max(1, Math.round(img.naturalWidth * scale));
    const sh = Math.max(1, Math.round(img.naturalHeight * scale));

    const sc = document.createElement('canvas');
    sc.width = sw;
    sc.height = sh;
    const sctx = sc.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, 0, 0, sw, sh);

    state.sampleCanvas = sc;
    state.sampleCtx = sctx;
  }

  function sampleBaseColorAt(photoX, photoY) {
    if (!state.sampleCanvas || !state.sampleCtx || !state.baseImage) return null;
    const sx = Math.max(
      0,
      Math.min(
        state.sampleCanvas.width - 1,
        Math.floor((photoX / state.baseImage.naturalWidth) * state.sampleCanvas.width)
      )
    );
    const sy = Math.max(
      0,
      Math.min(
        state.sampleCanvas.height - 1,
        Math.floor((photoY / state.baseImage.naturalHeight) * state.sampleCanvas.height)
      )
    );
    try {
      const data = state.sampleCtx.getImageData(sx, sy, 1, 1).data;
      return rgbToHex(data[0], data[1], data[2]);
    } catch {
      return null;
    }
  }

  function setEyedropperMode(active) {
    state.eyedropperActive = active;
    eyedropperBtn.classList.toggle('active', active);
    eyedropperBtn.innerHTML = active
      ? '取消吸色（點擊畫布）'
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2 22l1-1h3l9-9"></path>
          <path d="M3 21v-3l9-9"></path>
          <path d="M14.5 5.5l4 4"></path>
          <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L16 11l-4-4 6.5-4.5z"></path>
        </svg> 吸取底圖顏色`;

    if (!active) {
      eyedropperPreview.classList.add('hidden');
      canvas.style.cursor = 'default';
    } else {
      canvas.style.cursor = 'crosshair';
      showToast('請在照片上移動並點擊要吸取的顏色（按 Esc 取消）', 2800);
    }
  }

  // =========================================================================
  // Preset & Custom Badge Grids
  // =========================================================================

  function renderPresetGrid() {
    const presets = Array.isArray(window.BADGE_PRESETS) ? window.BADGE_PRESETS : [];
    const filtered = state.activeCategory === 'all'
      ? presets
      : presets.filter((item) => item.category === state.activeCategory);

    badgeGrid.innerHTML = '';

    if (filtered.length === 0) {
      badgeGrid.innerHTML = '<p class="empty-note" style="grid-column:1/-1;">此分類目前沒有預設圖片。</p>';
      return;
    }

    filtered.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'badge-item';
      btn.title = `點擊將「${preset.name}」加入至照片最上層`;

      const thumb = document.createElement('div');
      thumb.className = 'badge-thumb';
      const img = document.createElement('img');
      img.src = preset.src;
      img.alt = preset.name;
      img.loading = 'lazy';
      thumb.appendChild(img);

      const label = document.createElement('span');
      label.className = 'badge-name';
      label.textContent = preset.name;

      btn.appendChild(thumb);
      btn.appendChild(label);

      if (preset.category) {
        const tag = document.createElement('span');
        tag.className = 'badge-tag';
        tag.textContent = preset.category;
        btn.appendChild(tag);
      }

      btn.addEventListener('click', () => {
        addOverlayFromSrc(preset.src, preset.name);
      });

      badgeGrid.appendChild(btn);
    });
  }

  function renderCustomPresetGrid() {
    if (state.customPresets.length === 0) {
      customBadgeSection.classList.add('hidden');
      return;
    }

    customBadgeSection.classList.remove('hidden');
    customBadgeGrid.innerHTML = '';

    state.customPresets.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'badge-item';
      btn.title = `點擊將「${item.name}」加入至照片最上層`;

      const thumb = document.createElement('div');
      thumb.className = 'badge-thumb';
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.name;
      thumb.appendChild(img);

      const label = document.createElement('span');
      label.className = 'badge-name';
      label.textContent = item.name;

      btn.appendChild(thumb);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        addOverlayFromSrc(item.src, item.name);
      });

      customBadgeGrid.appendChild(btn);
    });
  }

  // =========================================================================
  // Base Photo Loading & Canvas Sizing
  // =========================================================================

  async function handleBasePhotoFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('請選擇有效的圖片檔案（JPG、PNG、WebP 等）');
      return;
    }

    try {
      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImage(dataUrl);

      const prevBase = state.baseImage;
      const newW = img.naturalWidth;
      const newH = img.naturalHeight;

      // If switching photos with existing layers, scale layer coordinates proportionally
      if (prevBase && state.layers.length > 0) {
        const rx = newW / prevBase.naturalWidth;
        const ry = newH / prevBase.naturalHeight;
        state.layers.forEach((layer) => {
          layer.cx *= rx;
          layer.cy *= ry;
          layer.width *= rx;
          if (layer.kind === 'shape') {
            layer.height *= ry;
          }
        });
      }

      state.baseImage = img;
      state.baseFileName = file.name.replace(/\.[^.]+$/, '') || 'photo';
      buildSampleCanvas(img);

      emptyDropzone.classList.add('hidden');
      canvasWrapper.classList.remove('hidden');
      stageHintBar.classList.remove('hidden');
      changePhotoBtn.classList.remove('hidden');
      photoMetaBadge.classList.remove('hidden');
      photoMetaBadge.textContent = `${newW} × ${newH} px`;

      topExportBtn.disabled = false;
      exportBtn.disabled = false;
      updateExportButtonLabel();

      fitCanvasToStage();
      syncInspector();
      render();
      showToast(`已開啟照片（${newW} × ${newH} px）`);
    } catch (err) {
      console.error(err);
      showToast('無法讀取此照片，請換一張試試。');
    }
  }

  function fitCanvasToStage() {
    if (!state.baseImage) return;

    const padding = 40;
    const availW = Math.max(200, stageContainer.clientWidth - padding);
    const availH = Math.max(200, stageContainer.clientHeight - padding);

    const natW = state.baseImage.naturalWidth;
    const natH = state.baseImage.naturalHeight;
    const scale = Math.min(availW / natW, availH / natH, 1);

    const displayW = Math.max(1, Math.round(natW * scale));
    const displayH = Math.max(1, Math.round(natH * scale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.displayWidth = displayW;
    state.displayHeight = displayH;
    state.viewScale = displayW / natW;

    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // =========================================================================
  // Layer Management (Image & Color Block Shapes)
  // =========================================================================

  async function addOverlayFromSrc(src, name) {
    if (!state.baseImage) {
      showToast('請先開啟底圖照片，再加入校徽或系徽！');
      return;
    }

    if (state.eyedropperActive) setEyedropperMode(false);

    try {
      const img = await loadImage(src);
      const baseW = state.baseImage.naturalWidth;
      const baseH = state.baseImage.naturalHeight;

      const defaultW = Math.min(baseW * 0.22, baseH * 0.28);
      const aspect = img.naturalWidth / (img.naturalHeight || 1);
      const defaultH = defaultW / aspect;

      const margin = Math.min(baseW, baseH) * 0.04;
      const offsetStep = (state.layers.length % 4) * (Math.min(baseW, baseH) * 0.03);

      const layer = {
        id: state.nextLayerId++,
        kind: 'image',
        name,
        src,
        img,
        cx: baseW - margin - defaultW / 2 - offsetStep,
        cy: baseH - margin - defaultH / 2 - offsetStep,
        width: defaultW,
        rotation: 0,
        opacity: 1,
        visible: true
      };

      layer.cx = Math.max(defaultW / 2, Math.min(baseW - defaultW / 2, layer.cx));
      layer.cy = Math.max(defaultH / 2, Math.min(baseH - defaultH / 2, layer.cy));

      state.layers.push(layer);
      state.selectedId = layer.id;

      renderLayerList();
      syncInspector();
      render();
      showToast(`已加入「${name}」至最上層`);
    } catch (err) {
      console.error(err);
      showToast(`載入「${name}」失敗，請確認圖片路徑是否存在。`);
    }
  }

  function addShapeLayer(shapeType) {
    if (!state.baseImage) {
      showToast('請先開啟底圖照片，再加入覆蓋色塊！');
      return;
    }

    if (state.eyedropperActive) setEyedropperMode(false);

    const baseW = state.baseImage.naturalWidth;
    const baseH = state.baseImage.naturalHeight;
    const isEllipse = shapeType === 'ellipse';
    const defaultW = isEllipse ? Math.min(baseW, baseH) * 0.2 : baseW * 0.22;
    const defaultH = isEllipse ? defaultW : baseH * 0.12;

    const labelPrefix = isEllipse ? '圓形色塊' : '矩形色塊';
    const layer = {
      id: state.nextLayerId++,
      kind: 'shape',
      shape: shapeType,
      name: `${labelPrefix} ${state.shapeCounter++}`,
      color: '#FFFFFF',
      borderRadius: isEllipse ? 0 : 8,
      cx: baseW / 2,
      cy: baseH / 2,
      width: defaultW,
      height: defaultH,
      rotation: 0,
      opacity: 1,
      visible: true
    };

    state.layers.push(layer);
    state.selectedId = layer.id;

    renderLayerList();
    syncInspector();
    render();
    showToast(`已加入「${layer.name}」，可用吸色工具吸取底圖顏色！`);
  }

  async function handleCustomOverlayFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('請選擇有效的圖片檔案');
      return;
    }

    try {
      const dataUrl = await readFileAsDataURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '') || '自訂圖片';

      state.customPresets.unshift({
        name: cleanName,
        src: dataUrl
      });
      renderCustomPresetGrid();

      if (state.baseImage) {
        await addOverlayFromSrc(dataUrl, cleanName);
      } else {
        showToast('已加入自訂圖片清單，開啟底圖照片後即可點擊套用！');
      }
    } catch (err) {
      console.error(err);
      showToast('無法讀取自訂圖片');
    }
  }

  function reorderLayersByDisplayIndex(fromDisplayIdx, toDisplayIdx, insertAfter) {
    if (fromDisplayIdx === null || fromDisplayIdx === toDisplayIdx) return;
    const displayOrder = [...state.layers].reverse();
    const [moved] = displayOrder.splice(fromDisplayIdx, 1);

    let targetPos = insertAfter ? toDisplayIdx + 1 : toDisplayIdx;
    if (fromDisplayIdx < targetPos) targetPos -= 1;

    displayOrder.splice(targetPos, 0, moved);
    state.layers = displayOrder.reverse();
    renderLayerList();
    render();
  }

  function clearLayerDragIndicators() {
    layerList.querySelectorAll('.layer-row').forEach((el) => {
      el.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging');
    });
  }

  function renderLayerList() {
    layerCountBadge.textContent = String(state.layers.length);
    layerList.innerHTML = '';

    if (state.layers.length === 0) {
      layerList.innerHTML = '<p class="empty-note">尚未加入覆蓋圖層，請從上方選擇校徽、系徽、色塊或自訂圖片。</p>';
      return;
    }

    // Display top-most layer first (displayIdx 0 = top of z-order)
    const total = state.layers.length;
    for (let i = total - 1; i >= 0; i--) {
      const layer = state.layers[i];
      const displayIdx = total - 1 - i;

      const row = document.createElement('div');
      row.className = 'layer-row';
      row.draggable = true;
      row.dataset.displayIdx = String(displayIdx);
      if (layer.id === state.selectedId) row.classList.add('selected');
      if (!layer.visible) row.classList.add('hidden-layer');

      // Drag grip handle
      const grip = document.createElement('span');
      grip.className = 'drag-handle';
      grip.title = '拖拉調整圖層上下順序';
      grip.textContent = '⋮⋮';

      // Thumbnail (image or color shape swatch)
      const thumb = document.createElement('div');
      thumb.className = 'layer-mini-thumb';
      if (layer.kind === 'shape') {
        const swatch = document.createElement('span');
        swatch.className = 'layer-color-swatch';
        swatch.style.backgroundColor = layer.color;
        swatch.style.borderRadius = layer.shape === 'ellipse'
          ? '999px'
          : `${Math.min(50, layer.borderRadius)}%`;
        thumb.appendChild(swatch);
      } else {
        const img = document.createElement('img');
        img.src = layer.src;
        img.alt = layer.name;
        thumb.appendChild(img);
      }

      const nameSpan = document.createElement('span');
      nameSpan.className = 'layer-row-name';
      nameSpan.textContent = layer.name;

      const actions = document.createElement('div');
      actions.className = 'layer-row-actions';

      // Move Up (higher z-index)
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.title = '上移一層';
      upBtn.textContent = '↑';
      upBtn.disabled = i === total - 1;
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveLayerOrder(i, i + 1);
      });

      // Move Down (lower z-index)
      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.title = '下移一層';
      downBtn.textContent = '↓';
      downBtn.disabled = i === 0;
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveLayerOrder(i, i - 1);
      });

      // Toggle visibility
      const visBtn = document.createElement('button');
      visBtn.type = 'button';
      visBtn.className = 'icon-btn';
      visBtn.title = layer.visible ? '隱藏圖層' : '顯示圖層';
      visBtn.textContent = layer.visible ? '👁' : '✕';
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        renderLayerList();
        render();
      });

      // Delete
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn danger';
      delBtn.title = '刪除圖層';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteLayerById(layer.id);
      });

      actions.appendChild(upBtn);
      actions.appendChild(downBtn);
      actions.appendChild(visBtn);
      actions.appendChild(delBtn);

      row.appendChild(grip);
      row.appendChild(thumb);
      row.appendChild(nameSpan);
      row.appendChild(actions);

      // Click to select
      row.addEventListener('click', () => {
        if (state.eyedropperActive) setEyedropperMode(false);
        state.selectedId = layer.id;
        renderLayerList();
        syncInspector();
        render();
      });

      // Drag-and-drop reordering
      row.addEventListener('dragstart', (e) => {
        state.draggedDisplayIdx = displayIdx;
        row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(displayIdx));
      });

      row.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (state.draggedDisplayIdx === null || state.draggedDisplayIdx === displayIdx) return;
        e.dataTransfer.dropEffect = 'move';
        const rect = row.getBoundingClientRect();
        const isBottomHalf = e.clientY - rect.top > rect.height / 2;
        row.classList.toggle('drag-over-bottom', isBottomHalf);
        row.classList.toggle('drag-over-top', !isBottomHalf);
      });

      row.addEventListener('dragleave', () => {
        row.classList.remove('drag-over-top', 'drag-over-bottom');
      });

      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const rect = row.getBoundingClientRect();
        const insertAfter = e.clientY - rect.top > rect.height / 2;
        const fromIdx = state.draggedDisplayIdx;
        state.draggedDisplayIdx = null;
        clearLayerDragIndicators();
        reorderLayersByDisplayIndex(fromIdx, displayIdx, insertAfter);
      });

      row.addEventListener('dragend', () => {
        state.draggedDisplayIdx = null;
        clearLayerDragIndicators();
      });

      layerList.appendChild(row);
    }
  }

  function moveLayerOrder(fromIndex, toIndex) {
    if (toIndex < 0 || toIndex >= state.layers.length) return;
    const [moved] = state.layers.splice(fromIndex, 1);
    state.layers.splice(toIndex, 0, moved);
    renderLayerList();
    render();
  }

  function deleteLayerById(id) {
    const idx = state.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    if (state.eyedropperActive) setEyedropperMode(false);
    state.layers.splice(idx, 1);
    if (state.selectedId === id) {
      state.selectedId = state.layers.length > 0 ? state.layers[state.layers.length - 1].id : null;
    }
    renderLayerList();
    syncInspector();
    render();
  }

  function duplicateSelectedLayer() {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;

    const offset = Math.min(state.baseImage.naturalWidth, state.baseImage.naturalHeight) * 0.03;
    const copy = {
      ...layer,
      id: state.nextLayerId++,
      name: layer.kind === 'shape'
        ? `${layer.shape === 'ellipse' ? '圓形色塊' : '矩形色塊'} ${state.shapeCounter++}`
        : layer.name,
      cx: Math.min(state.baseImage.naturalWidth, layer.cx + offset),
      cy: Math.min(state.baseImage.naturalHeight, layer.cy + offset)
    };
    state.layers.push(copy);
    state.selectedId = copy.id;
    renderLayerList();
    syncInspector();
    render();
    showToast('已複製圖層');
  }

  function alignSelectedLayer(code) {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;

    const baseW = state.baseImage.naturalWidth;
    const baseH = state.baseImage.naturalHeight;
    const { width, height } = getLayerDimensions(layer);
    const margin = Math.min(baseW, baseH) * 0.04;

    const vCode = code[0]; // t, m, b
    const hCode = code[1]; // l, c, r

    if (hCode === 'l') layer.cx = margin + width / 2;
    else if (hCode === 'c') layer.cx = baseW / 2;
    else if (hCode === 'r') layer.cx = baseW - margin - width / 2;

    if (vCode === 't') layer.cy = margin + height / 2;
    else if (vCode === 'm') layer.cy = baseH / 2;
    else if (vCode === 'b') layer.cy = baseH - margin - height / 2;

    render();
  }

  function syncInspector() {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) {
      if (state.eyedropperActive) setEyedropperMode(false);
      inspectorEmpty.classList.remove('hidden');
      inspectorControls.classList.add('hidden');
      resetLayerBtn.classList.add('hidden');
      return;
    }

    inspectorEmpty.classList.add('hidden');
    inspectorControls.classList.remove('hidden');
    resetLayerBtn.classList.remove('hidden');

    const isShape = layer.kind === 'shape';
    shapeInspectorGroup.classList.toggle('hidden', !isShape);
    imageScaleGroup.classList.toggle('hidden', isShape);

    if (isShape) {
      shapeTypeButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.shape === layer.shape);
      });

      const hex = (layer.color || '#FFFFFF').toUpperCase();
      shapeColorInput.value = hex;
      shapeColorHex.textContent = hex;

      radiusControlGroup.classList.toggle('hidden', layer.shape !== 'rect');
      radiusSlider.value = String(layer.borderRadius);
      radiusValue.textContent = `${layer.borderRadius}%`;

      const wPct = Math.max(1, Math.min(100, (layer.width / state.baseImage.naturalWidth) * 100));
      shapeWidthSlider.value = wPct.toFixed(1);
      shapeWidthValue.textContent = `${Math.round(wPct)}%`;

      const hPct = Math.max(1, Math.min(100, (layer.height / state.baseImage.naturalHeight) * 100));
      shapeHeightSlider.value = hPct.toFixed(1);
      shapeHeightValue.textContent = `${Math.round(hPct)}%`;
    } else {
      if (state.eyedropperActive) setEyedropperMode(false);
      const pct = Math.max(3, Math.min(100, (layer.width / state.baseImage.naturalWidth) * 100));
      scaleSlider.value = pct.toFixed(1);
      scaleValue.textContent = `${Math.round(pct)}%`;
    }

    const deg = normalizeAngleDeg(radToDeg(layer.rotation));
    rotationSlider.value = String(deg);
    rotationValue.textContent = `${deg}°`;

    const opPct = Math.round(layer.opacity * 100);
    opacitySlider.value = String(opPct);
    opacityValue.textContent = `${opPct}%`;
  }

  // =========================================================================
  // Canvas Rendering (Shared Layer Drawing + Interactive Handles)
  // =========================================================================

  function traceRoundedRect(targetCtx, x, y, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    targetCtx.beginPath();
    targetCtx.moveTo(x + r, y);
    targetCtx.lineTo(x + w - r, y);
    targetCtx.quadraticCurveTo(x + w, y, x + w, y + r);
    targetCtx.lineTo(x + w, y + h - r);
    targetCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    targetCtx.lineTo(x + r, y + h);
    targetCtx.quadraticCurveTo(x, y + h, x, y + h - r);
    targetCtx.lineTo(x, y + r);
    targetCtx.quadraticCurveTo(x, y, x + r, y);
    targetCtx.closePath();
  }

  function drawLayer(targetCtx, layer, scale) {
    const { width, height } = getLayerDimensions(layer);
    const drawW = width * scale;
    const drawH = height * scale;

    targetCtx.save();
    targetCtx.translate(layer.cx * scale, layer.cy * scale);
    targetCtx.rotate(layer.rotation);
    targetCtx.globalAlpha = layer.opacity;

    if (layer.kind === 'shape') {
      targetCtx.fillStyle = layer.color;
      if (layer.shape === 'ellipse') {
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
        targetCtx.fill();
      } else {
        const radius = Math.min(drawW, drawH) * (layer.borderRadius / 100);
        traceRoundedRect(targetCtx, -drawW / 2, -drawH / 2, drawW, drawH, radius);
        targetCtx.fill();
      }
    } else {
      targetCtx.drawImage(layer.img, -drawW / 2, -drawH / 2, drawW, drawH);
    }

    targetCtx.restore();
  }

  function render() {
    if (!state.baseImage) return;

    const w = state.displayWidth;
    const h = state.displayHeight;
    const s = state.viewScale;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Draw base photo
    ctx.drawImage(state.baseImage, 0, 0, w, h);

    // 2. Draw visible overlay layers in z-order
    state.layers.forEach((layer) => {
      if (!layer.visible) return;
      drawLayer(ctx, layer, s);
    });

    // 3. Draw center snap guides when dragging
    if (state.snapGuides.x || state.snapGuides.y) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      if (state.snapGuides.x) {
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.stroke();
      }
      if (state.snapGuides.y) {
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Draw selection box and handles for selected layer
    const selected = getSelectedLayer();
    if (selected && selected.visible && !state.eyedropperActive) {
      drawSelectionOverlay(selected);
    }
  }

  function drawSelectionOverlay(layer) {
    const s = state.viewScale;
    const { width, height } = getLayerDimensions(layer);
    const drawW = width * s;
    const drawH = height * s;
    const halfW = drawW / 2;
    const halfH = drawH / 2;
    const rotateHandleOffset = 28;

    ctx.save();
    ctx.translate(layer.cx * s, layer.cy * s);
    ctx.rotate(layer.rotation);

    // Bounding box
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.75;
    ctx.strokeRect(-halfW, -halfH, drawW, drawH);

    // Line to rotation handle
    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.lineTo(0, -halfH - rotateHandleOffset);
    ctx.stroke();

    // Rotation knob
    ctx.beginPath();
    ctx.arc(0, -halfH - rotateHandleOffset, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#3b82f6';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Corner resize handles
    const corners = [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH]
    ];

    corners.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#3b82f6';
      ctx.stroke();
    });

    // Edge midpoint handles for shapes (independent width & height stretching)
    if (layer.kind === 'shape') {
      const edges = [
        [0, -halfH, 14, 6],
        [0, halfH, 14, 6],
        [-halfW, 0, 6, 14],
        [halfW, 0, 6, 14]
      ];
      edges.forEach(([x, y, rw, rh]) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.8;
        traceRoundedRect(ctx, x - rw / 2, y - rh / 2, rw, rh, 3);
        ctx.fill();
        ctx.stroke();
      });
    }

    ctx.restore();
  }

  // =========================================================================
  // Pointer Interaction (Eyedropper, Move, Corner Resize, Edge Stretch, Rotate)
  // =========================================================================

  function clientToPhotoCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * state.baseImage.naturalWidth;
    const y = ((clientY - rect.top) / rect.height) * state.baseImage.naturalHeight;
    return { x, y };
  }

  function photoToLayerLocal(px, py, layer) {
    const dx = px - layer.cx;
    const dy = py - layer.cy;
    const cos = Math.cos(-layer.rotation);
    const sin = Math.sin(-layer.rotation);
    return {
      lx: dx * cos - dy * sin,
      ly: dx * sin + dy * cos
    };
  }

  function hitTestSelectedHandles(px, py, layer) {
    const { width, height } = getLayerDimensions(layer);
    const halfW = width / 2;
    const halfH = height / 2;
    const { lx, ly } = photoToLayerLocal(px, py, layer);

    const hitR = 16 / state.viewScale;
    const rotateY = -halfH - 28 / state.viewScale;

    if (Math.hypot(lx, ly - rotateY) <= hitR) {
      return { type: 'rotate' };
    }

    const corners = [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH]
    ];
    for (const [cx, cy] of corners) {
      if (Math.hypot(lx - cx, ly - cy) <= hitR) {
        return { type: 'resize' };
      }
    }

    if (layer.kind === 'shape') {
      const edges = [
        ['top', 0, -halfH],
        ['bottom', 0, halfH],
        ['left', -halfW, 0],
        ['right', halfW, 0]
      ];
      for (const [edge, ex, ey] of edges) {
        if (Math.hypot(lx - ex, ly - ey) <= hitR) {
          return { type: 'resize-edge', edge };
        }
      }
    }

    return null;
  }

  function hitTestLayers(px, py) {
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const layer = state.layers[i];
      if (!layer.visible) continue;
      const { width, height } = getLayerDimensions(layer);
      const { lx, ly } = photoToLayerLocal(px, py, layer);
      if (Math.abs(lx) <= width / 2 && Math.abs(ly) <= height / 2) {
        return layer;
      }
    }
    return null;
  }

  function updateEyedropperPreview(clientX, clientY, hex) {
    if (!hex) {
      eyedropperPreview.classList.add('hidden');
      return;
    }
    const stageRect = stageContainer.getBoundingClientRect();
    const relX = clientX - stageRect.left;
    const relY = clientY - stageRect.top;
    eyedropperPreview.style.left = `${relX}px`;
    eyedropperPreview.style.top = `${relY}px`;
    eyedropperSwatch.style.backgroundColor = hex;
    eyedropperHex.textContent = hex;
    eyedropperPreview.classList.remove('hidden');
  }

  function onPointerDown(e) {
    if (!state.baseImage) return;

    const { x, y } = clientToPhotoCoords(e.clientX, e.clientY);

    // 0. Eyedropper mode: sample color from base photo and apply to selected shape
    if (state.eyedropperActive) {
      const sampled = sampleBaseColorAt(x, y);
      const selected = getSelectedLayer();
      if (sampled && selected && selected.kind === 'shape') {
        selected.color = sampled;
        setEyedropperMode(false);
        renderLayerList();
        syncInspector();
        render();
        showToast(`已吸取顏色 ${sampled}`);
      } else {
        setEyedropperMode(false);
      }
      return;
    }

    canvas.setPointerCapture(e.pointerId);
    const selected = getSelectedLayer();

    // 1. Check handles of currently selected layer first
    if (selected && selected.visible) {
      const handle = hitTestSelectedHandles(x, y, selected);
      if (handle && handle.type === 'rotate') {
        const startAngle = Math.atan2(y - selected.cy, x - selected.cx);
        state.interaction = {
          type: 'rotate',
          pointerId: e.pointerId,
          layer: selected,
          startAngle,
          initialRotation: selected.rotation
        };
        return;
      }
      if (handle && handle.type === 'resize') {
        const startDist = Math.max(10, Math.hypot(x - selected.cx, y - selected.cy));
        state.interaction = {
          type: 'resize',
          pointerId: e.pointerId,
          layer: selected,
          startDist,
          initialWidth: selected.width,
          initialHeight: selected.kind === 'shape' ? selected.height : null
        };
        return;
      }
      if (handle && handle.type === 'resize-edge') {
        state.interaction = {
          type: 'resize-edge',
          edge: handle.edge,
          pointerId: e.pointerId,
          layer: selected,
          initialCx: selected.cx,
          initialCy: selected.cy,
          initialWidth: selected.width,
          initialHeight: selected.height
        };
        return;
      }
    }

    // 2. Check layer bodies
    const hitLayer = hitTestLayers(x, y);
    if (hitLayer) {
      state.selectedId = hitLayer.id;
      state.interaction = {
        type: 'move',
        pointerId: e.pointerId,
        layer: hitLayer,
        startX: x,
        startY: y,
        initialCx: hitLayer.cx,
        initialCy: hitLayer.cy
      };
      renderLayerList();
      syncInspector();
      render();
      return;
    }

    // 3. Clicked empty canvas area -> deselect
    if (state.selectedId !== null) {
      state.selectedId = null;
      renderLayerList();
      syncInspector();
      render();
    }
  }

  function onPointerMove(e) {
    if (!state.baseImage) return;
    const { x, y } = clientToPhotoCoords(e.clientX, e.clientY);

    // Eyedropper live color preview
    if (state.eyedropperActive) {
      canvas.style.cursor = 'crosshair';
      const hex = sampleBaseColorAt(x, y);
      updateEyedropperPreview(e.clientX, e.clientY, hex);
      return;
    }

    // Update hover cursor when idle
    if (!state.interaction) {
      const selected = getSelectedLayer();
      if (selected && selected.visible) {
        const handle = hitTestSelectedHandles(x, y, selected);
        if (handle) {
          if (handle.type === 'rotate') canvas.style.cursor = 'grab';
          else if (handle.type === 'resize') canvas.style.cursor = 'nwse-resize';
          else if (handle.type === 'resize-edge') {
            canvas.style.cursor = handle.edge === 'left' || handle.edge === 'right'
              ? 'ew-resize'
              : 'ns-resize';
          }
          return;
        }
      }
      canvas.style.cursor = hitTestLayers(x, y) ? 'move' : 'default';
      return;
    }

    if (e.pointerId !== state.interaction.pointerId) return;

    const { type, layer } = state.interaction;
    const baseW = state.baseImage.naturalWidth;
    const baseH = state.baseImage.naturalHeight;

    if (type === 'move') {
      let nextCx = state.interaction.initialCx + (x - state.interaction.startX);
      let nextCy = state.interaction.initialCy + (y - state.interaction.startY);

      const snapThreshold = 8 / state.viewScale;
      state.snapGuides.x = Math.abs(nextCx - baseW / 2) < snapThreshold;
      state.snapGuides.y = Math.abs(nextCy - baseH / 2) < snapThreshold;
      if (state.snapGuides.x) nextCx = baseW / 2;
      if (state.snapGuides.y) nextCy = baseH / 2;

      layer.cx = nextCx;
      layer.cy = nextCy;
      render();
    } else if (type === 'resize') {
      const curDist = Math.max(8, Math.hypot(x - layer.cx, y - layer.cy));
      const ratio = curDist / state.interaction.startDist;
      const minW = baseW * 0.015;
      const maxW = baseW * 1.5;
      const nextW = Math.max(minW, Math.min(maxW, state.interaction.initialWidth * ratio));
      const appliedRatio = nextW / state.interaction.initialWidth;
      layer.width = nextW;
      if (layer.kind === 'shape' && state.interaction.initialHeight) {
        layer.height = Math.max(baseH * 0.015, state.interaction.initialHeight * appliedRatio);
      }
      syncInspector();
      render();
    } else if (type === 'resize-edge') {
      // Project pointer into initial layer local space so opposite edge stays anchored
      const dx = x - state.interaction.initialCx;
      const dy = y - state.interaction.initialCy;
      const cos = Math.cos(-layer.rotation);
      const sin = Math.sin(-layer.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      const minW = baseW * 0.01;
      const minH = baseH * 0.01;
      const halfW0 = state.interaction.initialWidth / 2;
      const halfH0 = state.interaction.initialHeight / 2;

      let localShiftX = 0;
      let localShiftY = 0;

      if (state.interaction.edge === 'right') {
        const nextW = Math.max(minW, Math.min(baseW * 1.5, lx + halfW0));
        layer.width = nextW;
        localShiftX = (nextW - state.interaction.initialWidth) / 2;
      } else if (state.interaction.edge === 'left') {
        const nextW = Math.max(minW, Math.min(baseW * 1.5, halfW0 - lx));
        layer.width = nextW;
        localShiftX = -(nextW - state.interaction.initialWidth) / 2;
      } else if (state.interaction.edge === 'bottom') {
        const nextH = Math.max(minH, Math.min(baseH * 1.5, ly + halfH0));
        layer.height = nextH;
        localShiftY = (nextH - state.interaction.initialHeight) / 2;
      } else if (state.interaction.edge === 'top') {
        const nextH = Math.max(minH, Math.min(baseH * 1.5, halfH0 - ly));
        layer.height = nextH;
        localShiftY = -(nextH - state.interaction.initialHeight) / 2;
      }

      const fCos = Math.cos(layer.rotation);
      const fSin = Math.sin(layer.rotation);
      layer.cx = state.interaction.initialCx + localShiftX * fCos - localShiftY * fSin;
      layer.cy = state.interaction.initialCy + localShiftX * fSin + localShiftY * fCos;

      syncInspector();
      render();
    } else if (type === 'rotate') {
      const curAngle = Math.atan2(y - layer.cy, x - layer.cx);
      let nextRot = state.interaction.initialRotation + (curAngle - state.interaction.startAngle);

      const deg = normalizeAngleDeg(radToDeg(nextRot));
      const snapAngles = [0, 90, -90, 180, -180];
      for (const target of snapAngles) {
        if (Math.abs(deg - target) <= 3) {
          nextRot = degToRad(target);
          break;
        }
      }

      layer.rotation = nextRot;
      syncInspector();
      render();
    }
  }

  function onPointerUp(e) {
    if (state.interaction && e.pointerId === state.interaction.pointerId) {
      state.interaction = null;
      state.snapGuides.x = false;
      state.snapGuides.y = false;
      render();
    }
  }

  // =========================================================================
  // Original-Resolution Export (PNG / JPG / WebP / PDF)
  // =========================================================================

  function buildSingleImagePdf(jpegBytes, widthPx, heightPx) {
    const encoder = new TextEncoder();
    const chunks = [];
    let offset = 0;

    const pushBytes = (bytes) => {
      chunks.push(bytes);
      offset += bytes.length;
    };
    const pushStr = (str) => {
      pushBytes(encoder.encode(str));
    };

    const dpi = Math.max(widthPx, heightPx) > 1200 ? 300 : 72;
    const pageW = Number(((widthPx * 72) / dpi).toFixed(2));
    const pageH = Number(((heightPx * 72) / dpi).toFixed(2));

    pushStr('%PDF-1.4\n');
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const offsets = [0];

    offsets.push(offset);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    offsets.push(offset);
    pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    offsets.push(offset);
    pushStr(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );

    offsets.push(offset);
    pushStr(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);
    offsets.push(offset);
    pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    const xrefOffset = offset;
    pushStr(`xref\n0 ${offsets.length}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }

    pushStr(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    );

    return new Blob(chunks, { type: 'application/pdf' });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function exportOriginalImage() {
    if (!state.baseImage) return;

    const natW = state.baseImage.naturalWidth;
    const natH = state.baseImage.naturalHeight;
    const mime = exportFormat.value;
    const isPdf = mime === 'application/pdf';
    const quality = Number(exportQuality.value) / 100;

    const offscreen = document.createElement('canvas');
    offscreen.width = natW;
    offscreen.height = natH;
    const octx = offscreen.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';

    if (mime === 'image/jpeg' || isPdf) {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, natW, natH);
    }

    // 1. Draw base photo at 1:1 original pixels
    octx.drawImage(state.baseImage, 0, 0, natW, natH);

    // 2. Draw all visible layers (images + shapes) at 1:1 original pixels
    state.layers.forEach((layer) => {
      if (!layer.visible) return;
      drawLayer(octx, layer, 1);
    });

    const ext = isPdf ? 'pdf' : mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const downloadName = `${state.baseFileName}_徽章.${ext}`;
    const canvasMime = isPdf ? 'image/jpeg' : mime;

    try {
      offscreen.toBlob(
        async (blob) => {
          if (!blob) {
            showToast('匯出失敗，請再試一次。');
            return;
          }

          if (isPdf) {
            const buffer = await blob.arrayBuffer();
            const pdfBlob = buildSingleImagePdf(new Uint8Array(buffer), natW, natH);
            triggerDownload(pdfBlob, downloadName);
            showToast(`已匯出原解析度 PDF（${natW} × ${natH} px）`, 3200);
          } else {
            triggerDownload(blob, downloadName);
            showToast(`已匯出原尺寸圖片（${natW} × ${natH} px）`, 3200);
          }
        },
        canvasMime,
        canvasMime === 'image/png' ? undefined : quality
      );
    } catch (err) {
      console.error(err);
      showToast('瀏覽器安全限制無法匯出：請透過 GitHub Pages 或本機伺服器開啟網頁。', 4500);
    }
  }

  // =========================================================================
  // Event Bindings
  // =========================================================================

  // Open / Change base photo
  openPhotoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    basePhotoInput.click();
  });
  emptyDropzone.addEventListener('click', () => basePhotoInput.click());
  emptyDropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      basePhotoInput.click();
    }
  });
  changePhotoBtn.addEventListener('click', () => basePhotoInput.click());

  basePhotoInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleBasePhotoFile(file);
    basePhotoInput.value = '';
  });

  // Drag & Drop photo onto stage
  let dragCounter = 0;
  stageContainer.addEventListener('dragenter', (e) => {
    // Ignore internal layer-list drags
    if (state.draggedDisplayIdx !== null) return;
    e.preventDefault();
    dragCounter++;
    dragOverlay.classList.remove('hidden');
  });
  stageContainer.addEventListener('dragover', (e) => {
    if (state.draggedDisplayIdx !== null) return;
    e.preventDefault();
  });
  stageContainer.addEventListener('dragleave', (e) => {
    if (state.draggedDisplayIdx !== null) return;
    e.preventDefault();
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) dragOverlay.classList.add('hidden');
  });
  stageContainer.addEventListener('drop', (e) => {
    if (state.draggedDisplayIdx !== null) return;
    e.preventDefault();
    dragCounter = 0;
    dragOverlay.classList.add('hidden');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleBasePhotoFile(file);
  });

  // Custom overlay upload & Shape add buttons
  uploadCustomBtn.addEventListener('click', () => customOverlayInput.click());
  customOverlayInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleCustomOverlayFile(file);
    customOverlayInput.value = '';
  });

  addRectShapeBtn.addEventListener('click', () => addShapeLayer('rect'));
  addEllipseShapeBtn.addEventListener('click', () => addShapeLayer('ellipse'));

  // Category filter tabs
  categoryTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    categoryTabs.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    state.activeCategory = btn.dataset.category;
    renderPresetGrid();
  });

  // Shape Inspector Controls
  shapeTypeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const layer = getSelectedLayer();
      if (!layer || layer.kind !== 'shape') return;
      layer.shape = btn.dataset.shape;
      renderLayerList();
      syncInspector();
      render();
    });
  });

  shapeColorInput.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind !== 'shape') return;
    const hex = shapeColorInput.value.toUpperCase();
    layer.color = hex;
    shapeColorHex.textContent = hex;
    renderLayerList();
    render();
  });

  eyedropperBtn.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind !== 'shape' || !state.baseImage) return;
    setEyedropperMode(!state.eyedropperActive);
    render();
  });

  radiusSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind !== 'shape') return;
    layer.borderRadius = Number(radiusSlider.value);
    radiusValue.textContent = `${layer.borderRadius}%`;
    renderLayerList();
    render();
  });

  shapeWidthSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind !== 'shape' || !state.baseImage) return;
    const pct = Number(shapeWidthSlider.value);
    layer.width = (pct / 100) * state.baseImage.naturalWidth;
    shapeWidthValue.textContent = `${Math.round(pct)}%`;
    render();
  });

  shapeHeightSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind !== 'shape' || !state.baseImage) return;
    const pct = Number(shapeHeightSlider.value);
    layer.height = (pct / 100) * state.baseImage.naturalHeight;
    shapeHeightValue.textContent = `${Math.round(pct)}%`;
    render();
  });

  // Alignment buttons
  document.querySelectorAll('.align-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      alignSelectedLayer(btn.dataset.align);
    });
  });

  // Image scale, rotation, opacity sliders
  scaleSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.kind === 'shape' || !state.baseImage) return;
    const pct = Number(scaleSlider.value);
    layer.width = (pct / 100) * state.baseImage.naturalWidth;
    scaleValue.textContent = `${Math.round(pct)}%`;
    render();
  });

  rotationSlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    const deg = Number(rotationSlider.value);
    layer.rotation = degToRad(deg);
    rotationValue.textContent = `${deg}°`;
    render();
  });

  zeroRotationBtn.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.rotation = 0;
    syncInspector();
    render();
  });

  opacitySlider.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    const pct = Number(opacitySlider.value);
    layer.opacity = pct / 100;
    opacityValue.textContent = `${pct}%`;
    render();
  });

  resetLayerBtn.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;
    const baseW = state.baseImage.naturalWidth;
    const baseH = state.baseImage.naturalHeight;
    if (layer.kind === 'shape') {
      layer.width = layer.shape === 'ellipse' ? Math.min(baseW, baseH) * 0.2 : baseW * 0.22;
      layer.height = layer.shape === 'ellipse' ? layer.width : baseH * 0.12;
      layer.rotation = 0;
      layer.opacity = 1;
      alignSelectedLayer('mc');
    } else {
      layer.width = Math.min(baseW * 0.22, baseH * 0.28);
      layer.rotation = 0;
      layer.opacity = 1;
      alignSelectedLayer('br');
    }
    syncInspector();
    render();
  });

  duplicateLayerBtn.addEventListener('click', duplicateSelectedLayer);
  deleteLayerBtn.addEventListener('click', () => {
    if (state.selectedId !== null) deleteLayerById(state.selectedId);
  });

  // Export format & quality
  function updateExportButtonLabel() {
    if (!state.baseImage) {
      exportBtn.textContent = exportFormat.value === 'application/pdf'
        ? '下載原解析度 PDF'
        : '下載原尺寸圖片';
      return;
    }
    const w = state.baseImage.naturalWidth;
    const h = state.baseImage.naturalHeight;
    exportBtn.textContent = exportFormat.value === 'application/pdf'
      ? `下載原解析度 PDF (${w} × ${h})`
      : `下載原尺寸圖片 (${w} × ${h})`;
  }

  exportFormat.addEventListener('change', () => {
    const showQuality = exportFormat.value !== 'image/png';
    qualityGroup.classList.toggle('hidden', !showQuality);
    updateExportButtonLabel();
  });

  exportQuality.addEventListener('input', () => {
    qualityValue.textContent = `${exportQuality.value}%`;
  });

  exportBtn.addEventListener('click', exportOriginalImage);
  topExportBtn.addEventListener('click', exportOriginalImage);

  // Canvas pointer events
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', () => {
    if (state.eyedropperActive) {
      eyedropperPreview.classList.add('hidden');
    }
  });

  // Keyboard shortcuts (Esc to cancel eyedropper, arrows to nudge, Delete to remove)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.eyedropperActive) {
      setEyedropperMode(false);
      render();
      return;
    }

    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    const layer = getSelectedLayer();
    if (!layer || !state.baseImage) return;

    const step = (e.shiftKey ? 15 : 3) / state.viewScale;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      layer.cx -= step;
      render();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      layer.cx += step;
      render();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      layer.cy -= step;
      render();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      layer.cy += step;
      render();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteLayerById(layer.id);
    }
  });

  // Responsive resize
  window.addEventListener('resize', () => {
    if (state.baseImage) {
      fitCanvasToStage();
      render();
    }
  });

  // Initial Render
  renderPresetGrid();
})();
