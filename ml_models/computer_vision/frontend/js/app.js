/**
 * Controlador principal de la interfaz TechGear para Visión Artificial.
 * Gestiona carga de imágenes, imagen de muestra (faces.webp), cámara en tiempo real,
 * parámetros de detectMultiScale, vista en escala de grises y pestañas teóricas.
 */

(() => {
  const DEFAULT_PARAMS = {
    scaleFactor: 1.1,
    minNeighbors: 5,
    minSize: 40,
  };

  const detector = new window.FaceCascadeDetector();

  const state = {
    mode: 'image', // 'image' | 'camera'
    sourceLabel: 'faces.webp',
    loadedImage: null,
    lastFaces: [],
    highlightedIndex: -1,
    cameraStream: null,
    cameraActive: false,
    cameraMaximized: false,
    facingMode: 'user', // 'user' (frontal) | 'environment' (trasera)
    rafId: null,
    params: { ...DEFAULT_PARAMS },
    showGrayscale: false,
    mirrorCamera: true,
    lastFrameTime: 0,
    fps: 0,
    mediaRecorder: null,
    recordedChunks: [],
    isRecording: false,
    recordingStartedAt: 0,
    recordingTimerId: null,
    recordedVideoUrl: null,
    liveFaces: [],
    lastDetectMs: 0,
    liveFrameIndex: 0,
    missedLiveCount: 0,
  };

  // Canvas oculto para preparar la imagen/fotograma antes de pasar a OpenCV
  const workCanvas = document.createElement('canvas');
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  // Elementos del DOM
  const els = {
    statusPill: document.getElementById('model-status-pill'),
    statusText: document.getElementById('model-status-text'),
    stageModeBadge: document.getElementById('stage-mode-badge'),
    stageShapeBadge: document.getElementById('stage-shape-badge'),
    stageTiming: document.getElementById('stage-timing'),
    outputCanvas: document.getElementById('output-canvas'),
    stageCanvasWrap: document.getElementById('stage-canvas-wrap'),
    stageLiveOverlay: document.getElementById('stage-live-overlay'),
    stagePlaceholder: document.getElementById('stage-placeholder'),
    stagePlaceholderText: document.getElementById('stage-placeholder-text'),
    downloadBtn: document.getElementById('download-btn'),
    cameraVideo: document.getElementById('camera-video'),

    modeImageBtn: document.getElementById('mode-image-btn'),
    modeCameraBtn: document.getElementById('mode-camera-btn'),
    panelImage: document.getElementById('panel-image'),
    panelCamera: document.getElementById('panel-camera'),

    dropzone: document.getElementById('dropzone'),
    imageInput: document.getElementById('image-input'),
    imageUrlForm: document.getElementById('image-url-form'),
    imageUrlInput: document.getElementById('image-url-input'),
    imageUrlBtn: document.getElementById('image-url-btn'),

    cameraStartBtn: document.getElementById('camera-start-btn'),
    cameraStopBtn: document.getElementById('camera-stop-btn'),
    cameraFlipBtn: document.getElementById('camera-flip-btn'),
    cameraMaximizeBtn: document.getElementById('camera-maximize-btn'),
    cameraCaptureBtn: document.getElementById('camera-capture-btn'),
    cameraRecordBtn: document.getElementById('camera-record-btn'),
    recordingIndicator: document.getElementById('recording-indicator'),
    recordingTimer: document.getElementById('recording-timer'),
    recordedVideoBar: document.getElementById('recorded-video-bar'),
    recordedVideoDownload: document.getElementById('recorded-video-download'),

    errorBox: document.getElementById('vision-error-box'),
    errorText: document.getElementById('vision-error-text'),

    paramScale: document.getElementById('param-scale'),
    paramNeighbors: document.getElementById('param-neighbors'),
    paramMinsize: document.getElementById('param-minsize'),
    valScale: document.getElementById('val-scale'),
    valNeighbors: document.getElementById('val-neighbors'),
    valMinsize: document.getElementById('val-minsize'),
    resetParamsBtn: document.getElementById('reset-params-btn'),
    grayscaleToggle: document.getElementById('grayscale-toggle'),

    resultCount: document.getElementById('result-count'),
    resultHint: document.getElementById('result-hint'),
    bboxList: document.getElementById('bbox-list'),
  };

  function setStatus(type, message) {
    els.statusPill.classList.remove('is-loading', 'is-ready', 'is-error');
    els.statusPill.classList.add(`is-${type}`);
    els.statusText.textContent = message;
  }

  function showError(message) {
    if (!message) {
      els.errorBox.classList.add('is-hidden');
      els.errorText.textContent = '';
      return;
    }
    els.errorText.textContent = message;
    els.errorBox.classList.remove('is-hidden');
  }

  function updateStageVisibility(hasVisual) {
    els.outputCanvas.classList.toggle('is-hidden', !hasVisual);
    els.stagePlaceholder.classList.toggle('is-hidden', hasVisual);
    els.downloadBtn.disabled = !hasVisual;
  }

  function formatShape(height, width, channels) {
    return channels === 1
      ? `gray_img.shape: (${height}, ${width})`
      : `image.shape: (${height}, ${width}, ${channels})`;
  }

  function renderResults(summary, isLive = false) {
    const count = summary.faces.length;
    state.lastFaces = summary.faces;

    els.resultCount.textContent =
      count === 1 ? '1 rostro detectado' : `${count} rostros detectados`;

    const modeDesc = isLive
      ? `Cámara en vivo · ${state.fps.toFixed(0)} FPS`
      : `Imagen: ${state.sourceLabel}`;
    const grayTag = state.showGrayscale ? ' · Blanco y negro' : '';

    els.resultHint.textContent = `${modeDesc}${grayTag} · Detectado en ${summary.elapsedMs.toFixed(1)} ms`;
    if (els.stageShapeBadge) {
      els.stageShapeBadge.textContent = formatShape(
        summary.height,
        summary.width,
        summary.channels
      );
    }
    if (els.stageTiming) {
      els.stageTiming.textContent = `Tiempo de detección: ${summary.elapsedMs.toFixed(1)} ms`;
    }

    renderBBoxPills(summary.faces);
  }

  function renderBBoxPills(faces) {
    if (!els.bboxList) return;
    els.bboxList.innerHTML = '';
    if (!faces.length) {
      const empty = document.createElement('span');
      empty.className = 'dropzone__hint';
      empty.textContent = 'No se encontraron rostros con los parámetros actuales.';
      els.bboxList.appendChild(empty);
      return;
    }

    faces.forEach((face, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bbox-pill';
      if (state.highlightedIndex === index) {
        btn.classList.add('is-highlighted');
      }
      btn.textContent = `#${index + 1} (${face.x}, ${face.y}, ${face.w}, ${face.h})`;
      btn.title = 'Resaltar este Bounding Box en el visor';

      btn.addEventListener('mouseenter', () => {
        state.highlightedIndex = index;
        if (state.mode === 'image') processCurrentImage();
      });

      btn.addEventListener('mouseleave', () => {
        state.highlightedIndex = -1;
        if (state.mode === 'image') processCurrentImage();
      });

      btn.addEventListener('click', () => {
        state.highlightedIndex = state.highlightedIndex === index ? -1 : index;
        if (state.mode === 'image') processCurrentImage();
      });

      els.bboxList.appendChild(btn);
    });
  }

  function drawRawPreview(img) {
    const maxDim = 1280;
    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;

    if (targetW > maxDim || targetH > maxDim) {
      const ratio = Math.min(maxDim / targetW, maxDim / targetH);
      targetW = Math.round(targetW * ratio);
      targetH = Math.round(targetH * ratio);
    }

    workCanvas.width = targetW;
    workCanvas.height = targetH;
    workCtx.clearRect(0, 0, targetW, targetH);
    workCtx.drawImage(img, 0, 0, targetW, targetH);

    els.outputCanvas.width = targetW;
    els.outputCanvas.height = targetH;
    const outCtx = els.outputCanvas.getContext('2d');
    outCtx.clearRect(0, 0, targetW, targetH);
    outCtx.drawImage(workCanvas, 0, 0, targetW, targetH);

    updateStageVisibility(true);
    els.outputCanvas.classList.remove('is-live');
    if (els.stageModeBadge) {
      els.stageModeBadge.classList.remove('stage-badge--live');
      els.stageModeBadge.textContent = `Imagen · ${state.sourceLabel}`;
    }
    if (els.stageShapeBadge) {
      els.stageShapeBadge.textContent = formatShape(targetH, targetW, 3);
    }
  }

  function processCurrentImage() {
    if (!state.loadedImage) return;

    drawRawPreview(state.loadedImage);

    if (!detector.ready) {
      els.resultHint.textContent = `Imagen ${state.sourceLabel} cargada. Inicializando clasificador...`;
      return;
    }

    showError('');
    try {
      const summary = detector.detectFromCanvas(workCanvas, els.outputCanvas, {
        ...state.params,
        showGrayscale: state.showGrayscale,
        highlightedIndex: state.highlightedIndex,
        detectMaxWidth: 1024,
        highQuality: true,
      });
      renderResults(summary, false);
    } catch (err) {
      showError(err.message || 'No se pudo procesar la imagen seleccionada.');
    }
  }

  function loadImageFromUrl(url, label, useCors = false) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (useCors) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        state.loadedImage = img;
        state.sourceLabel = label;
        state.highlightedIndex = -1;
        processCurrentImage();
        resolve();
      };
      img.onerror = () => {
        reject(new Error(`No se pudo cargar la imagen: ${label}`));
      };
      img.src = url;
    });
  }

  async function loadRemoteImageUrl(rawUrl) {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      showError('Pega el enlace de una imagen (http:// o https://).');
      return;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      showError('El enlace ingresado no es una URL válida.');
      return;
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      showError('Solo se permiten enlaces que empiecen con http:// o https://.');
      return;
    }

    const pathPart = parsedUrl.pathname.split('/').filter(Boolean).pop();
    const label = pathPart && pathPart.length <= 40 ? pathPart : parsedUrl.hostname;

    showError('');
    els.imageUrlBtn.disabled = true;
    els.imageUrlBtn.textContent = 'Cargando...';

    try {
      // Intento directo primero (si el servidor remoto permite CORS)
      await loadImageFromUrl(parsedUrl.toString(), label, true);
    } catch {
      // Respaldo vía proxy serverless (/api/image-proxy) para evitar bloqueos CORS
      try {
        const proxyResponse = await fetch(
          `/api/image-proxy?url=${encodeURIComponent(parsedUrl.toString())}`
        );
        if (!proxyResponse.ok) {
          let errMsg = `No se pudo cargar la imagen remota (HTTP ${proxyResponse.status}).`;
          try {
            const payload = await proxyResponse.json();
            if (payload && payload.error) errMsg = payload.error;
          } catch (_) {
            // Ignorar si no es JSON
          }
          throw new Error(errMsg);
        }

        const blob = await proxyResponse.blob();
        const objectUrl = URL.createObjectURL(blob);
        try {
          await loadImageFromUrl(objectUrl, label, false);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      } catch (proxyErr) {
        showError(
          proxyErr.message ||
            'No se pudo cargar la imagen desde ese enlace. Verifica que sea público y directo a una imagen.'
        );
      }
    } finally {
      els.imageUrlBtn.disabled = false;
      els.imageUrlBtn.textContent = 'Cargar link';
    }
  }

  function handleFileUpload(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showError('Por favor selecciona un archivo de imagen válido (JPG, PNG o WEBP).');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    loadImageFromUrl(objectUrl, file.name)
      .then(() => {
        URL.revokeObjectURL(objectUrl);
      })
      .catch((err) => {
        URL.revokeObjectURL(objectUrl);
        showError(err.message);
      });
  }

  async function startCamera() {
    if (!detector.ready) {
      showError('Espera un momento a que termine de cargar el clasificador Haar Cascade.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showError(
        'Tu navegador no soporta acceso a la cámara web o requiere conexión segura HTTPS.'
      );
      return;
    }

    showError('');
    try {
      const stream = await requestCameraStream(state.facingMode);

      state.cameraStream = stream;
      state.cameraActive = true;
      els.cameraVideo.srcObject = stream;
      await els.cameraVideo.play();

      els.cameraStartBtn.classList.add('is-hidden');
      els.cameraStopBtn.classList.remove('is-hidden');
      els.cameraCaptureBtn.disabled = false;
      els.cameraRecordBtn.disabled = false;
      els.outputCanvas.classList.add('is-live');
      if (els.stageLiveOverlay) {
        els.stageLiveOverlay.classList.remove('is-hidden');
      }
      if (els.stageModeBadge) {
        els.stageModeBadge.classList.add('stage-badge--live');
        els.stageModeBadge.textContent = 'Cámara en vivo';
      }
      setStatus(
        'ready',
        state.facingMode === 'environment' ? 'Cámara trasera activa' : 'Cámara frontal activa'
      );
      updateStageVisibility(true);

      state.lastFrameTime = performance.now();
      runCameraLoop();
    } catch (err) {
      showError(
        'No se pudo acceder a la cámara. Verifica los permisos del navegador o que exista una cámara disponible.'
      );
      stopCamera();
    }
  }

  function isMobileOrTabletDevice() {
    const ua = navigator.userAgent || '';
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Tablet/i.test(ua)) {
      return true;
    }
    // iPadOS 13+ se identifica como Macintosh pero con pantalla táctil
    return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  }

  function updateCameraFlipUI() {
    if (!els.cameraFlipBtn) return;
    const isRear = state.facingMode === 'environment';
    const label = isRear ? 'Cambiar a cámara frontal (actual: trasera)' : 'Cambiar a cámara trasera (actual: frontal)';
    els.cameraFlipBtn.classList.toggle('is-rear', isRear);
    els.cameraFlipBtn.setAttribute('title', label);
    els.cameraFlipBtn.setAttribute('aria-label', label);
  }

  async function requestCameraStream(facingMode) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 960 },
          height: { ideal: 540 },
        },
        audio: false,
      });
    } catch (err) {
      if (err && (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError')) {
        return navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      throw err;
    }
  }

  async function flipCamera() {
    if (state.isRecording) return;

    const nextFacing = state.facingMode === 'user' ? 'environment' : 'user';
    state.facingMode = nextFacing;
    state.mirrorCamera = !isMobileOrTabletDevice() || nextFacing === 'user';
    updateCameraFlipUI();

    if (!state.cameraActive) return;

    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }
    state.liveFaces = [];
    state.liveFrameIndex = 0;
    state.missedLiveCount = 0;

    await startCamera();
  }

  function setCameraMaximized(maximized) {
    state.cameraMaximized = Boolean(maximized);
    if (els.stageCanvasWrap) {
      els.stageCanvasWrap.classList.toggle('is-maximized', state.cameraMaximized);
    }
    document.body.classList.toggle('is-camera-maximized', state.cameraMaximized);
    if (els.cameraMaximizeBtn) {
      const maxIcon = els.cameraMaximizeBtn.querySelector('.icon-maximize');
      const minIcon = els.cameraMaximizeBtn.querySelector('.icon-minimize');
      if (maxIcon) maxIcon.classList.toggle('is-hidden', state.cameraMaximized);
      if (minIcon) minIcon.classList.toggle('is-hidden', !state.cameraMaximized);
      const label = state.cameraMaximized ? 'Salir de pantalla completa' : 'Ampliar cámara';
      els.cameraMaximizeBtn.setAttribute('title', label);
      els.cameraMaximizeBtn.setAttribute('aria-label', label);
      els.cameraMaximizeBtn.setAttribute('aria-pressed', String(state.cameraMaximized));
    }
  }

  function stopCamera() {
    setCameraMaximized(false);
    if (els.stageLiveOverlay) {
      els.stageLiveOverlay.classList.add('is-hidden');
    }
    if (state.isRecording) {
      stopRecording();
    }
    state.cameraActive = false;
    state.liveFaces = [];
    state.liveFrameIndex = 0;
    state.missedLiveCount = 0;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }

    els.cameraVideo.srcObject = null;
    els.cameraStartBtn.classList.remove('is-hidden');
    els.cameraStopBtn.classList.add('is-hidden');
    els.cameraCaptureBtn.disabled = true;
    els.cameraRecordBtn.disabled = true;
    els.outputCanvas.classList.remove('is-live');
    if (els.stageModeBadge) {
      els.stageModeBadge.classList.remove('stage-badge--live');
    }

    if (detector.ready) {
      setStatus('ready', 'Listo para detectar');
    }

    if (state.mode === 'camera') {
      if (els.stageModeBadge) {
        els.stageModeBadge.textContent = 'Cámara en espera';
      }
      els.stagePlaceholderText.textContent =
        'Activa la cámara web para iniciar la detección de rostros en tiempo real.';
      updateStageVisibility(false);
    }
  }

  function smoothFaces(prevFaces, nextFaces) {
    if (!nextFaces.length) {
      state.missedLiveCount += 1;
      return state.missedLiveCount <= 2 ? prevFaces : [];
    }
    state.missedLiveCount = 0;
    if (prevFaces.length !== nextFaces.length) {
      return nextFaces;
    }
    const alpha = 0.55;
    return nextFaces.map((f, i) => {
      const p = prevFaces[i];
      return {
        x: Math.round(p.x + (f.x - p.x) * alpha),
        y: Math.round(p.y + (f.y - p.y) * alpha),
        w: Math.round(p.w + (f.w - p.w) * alpha),
        h: Math.round(p.h + (f.h - p.h) * alpha),
      };
    });
  }

  function runCameraLoop() {
    if (!state.cameraActive) return;

    const video = els.cameraVideo;
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
      const maxWidth = 640;
      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const w = Math.round(video.videoWidth * scale);
      const h = Math.round(video.videoHeight * scale);

      if (workCanvas.width !== w || workCanvas.height !== h) {
        workCanvas.width = w;
        workCanvas.height = h;
      }
      workCtx.save();
      if (state.mirrorCamera) {
        workCtx.translate(w, 0);
        workCtx.scale(-1, 1);
      }
      workCtx.drawImage(video, 0, 0, w, h);
      workCtx.restore();

      const now = performance.now();
      const dt = now - state.lastFrameTime;
      state.lastFrameTime = now;
      if (dt > 0) {
        state.fps = state.fps ? state.fps * 0.8 + (1000 / dt) * 0.2 : 1000 / dt;
      }

      state.liveFrameIndex += 1;
      const detectInterval = state.lastDetectMs > 45 ? 3 : 2;
      const shouldDetect = state.liveFrameIndex % detectInterval === 1;

      if (shouldDetect) {
        try {
          const summary = detector.detectFromCanvas(workCanvas, els.outputCanvas, {
            ...state.params,
            showGrayscale: state.showGrayscale,
            highlightedIndex: -1,
            detectMaxWidth: 320,
          });
          state.liveFaces = smoothFaces(state.liveFaces, summary.faces);
          state.lastDetectMs = summary.elapsedMs;
          renderResults({ ...summary, faces: state.liveFaces }, true);
        } catch (err) {
          showError(err.message);
          stopCamera();
          return;
        }
      } else {
        if (els.outputCanvas.width !== w || els.outputCanvas.height !== h) {
          els.outputCanvas.width = w;
          els.outputCanvas.height = h;
        }
        const outCtx = els.outputCanvas.getContext('2d');
        outCtx.save();
        outCtx.filter = state.showGrayscale ? 'grayscale(100%)' : 'none';
        outCtx.drawImage(workCanvas, 0, 0);
        outCtx.restore();
        detector._drawBoundingBoxes(els.outputCanvas, state.liveFaces, -1);

        renderResults(
          {
            faces: state.liveFaces,
            width: w,
            height: h,
            channels: state.showGrayscale ? 1 : 3,
            elapsedMs: state.lastDetectMs,
          },
          true
        );
      }
    }

    state.rafId = requestAnimationFrame(runCameraLoop);
  }

  function getSupportedRecordingMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ];
    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
  }

  function formatRecordingDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function startRecording() {
    if (!state.cameraActive || state.isRecording) return;

    if (typeof MediaRecorder === 'undefined' || !els.outputCanvas.captureStream) {
      showError('Tu navegador no soporta grabación de video desde el lienzo (MediaRecorder).');
      return;
    }

    showError('');
    if (state.recordedVideoUrl) {
      URL.revokeObjectURL(state.recordedVideoUrl);
      state.recordedVideoUrl = null;
    }
    els.recordedVideoBar.classList.add('is-hidden');

    const stream = els.outputCanvas.captureStream(30);
    const mimeType = getSupportedRecordingMimeType();
    const options = mimeType ? { mimeType } : undefined;

    let recorder;
    try {
      recorder = new MediaRecorder(stream, options);
    } catch {
      showError('No se pudo iniciar la grabación de video en este navegador.');
      return;
    }

    state.recordedChunks = [];
    state.mediaRecorder = recorder;
    state.isRecording = true;
    state.recordingStartedAt = Date.now();

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        state.recordedChunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(state.recordedChunks, { type: finalMime });
      state.recordedChunks = [];

      if (blob.size > 0) {
        state.recordedVideoUrl = URL.createObjectURL(blob);
        els.recordedVideoDownload.href = state.recordedVideoUrl;
        els.recordedVideoDownload.download = `deteccion_rostros_${Date.now()}.${ext}`;
        els.recordedVideoBar.classList.remove('is-hidden');
      }
    };

    recorder.start(250);
    els.cameraRecordBtn.textContent = 'Detener grabación';
    els.cameraRecordBtn.classList.remove('tg-btn--secondary');
    els.cameraRecordBtn.classList.add('tg-btn--danger');
    if (els.cameraFlipBtn) els.cameraFlipBtn.disabled = true;
    els.recordingTimer.textContent = '00:00';
    els.recordingIndicator.classList.remove('is-hidden');

    state.recordingTimerId = setInterval(() => {
      els.recordingTimer.textContent = formatRecordingDuration(Date.now() - state.recordingStartedAt);
    }, 500);
  }

  function stopRecording() {
    if (!state.isRecording) return;
    state.isRecording = false;

    if (state.recordingTimerId) {
      clearInterval(state.recordingTimerId);
      state.recordingTimerId = null;
    }

    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
      state.mediaRecorder.stop();
    }
    state.mediaRecorder = null;

    els.cameraRecordBtn.textContent = 'Grabar video';
    els.cameraRecordBtn.classList.remove('tg-btn--danger');
    els.cameraRecordBtn.classList.add('tg-btn--secondary');
    if (els.cameraFlipBtn) els.cameraFlipBtn.disabled = false;
    els.recordingIndicator.classList.add('is-hidden');
  }

  function captureCameraFrame() {
    if (!state.cameraActive || !els.outputCanvas.width) return;

    const snapshot = new Image();
    snapshot.onload = () => {
      stopCamera();
      switchMode('image', false);
      state.loadedImage = snapshot;
      state.sourceLabel = 'captura_camara.png';
      processCurrentImage();
    };
    snapshot.src = workCanvas.toDataURL('image/png');
  }

  function switchMode(nextMode, resetVisual = true) {
    if (state.mode === nextMode) return;
    state.mode = nextMode;
    showError('');

    const isImage = nextMode === 'image';
    els.modeImageBtn.classList.toggle('is-active', isImage);
    els.modeImageBtn.setAttribute('aria-selected', String(isImage));
    els.modeCameraBtn.classList.toggle('is-active', !isImage);
    els.modeCameraBtn.setAttribute('aria-selected', String(!isImage));

    els.panelImage.classList.toggle('is-hidden', !isImage);
    els.panelCamera.classList.toggle('is-hidden', isImage);

    if (isImage) {
      stopCamera();
      if (resetVisual && state.loadedImage) {
        processCurrentImage();
      } else if (!state.loadedImage) {
        els.stagePlaceholderText.textContent =
          'Sube una imagen o pega un enlace para detectar rostros.';
        updateStageVisibility(false);
      }
    } else {
      if (els.stageModeBadge) {
        els.stageModeBadge.textContent = 'Cámara en espera';
      }
      els.stagePlaceholderText.textContent =
        'Activa la cámara web para iniciar la detección de rostros en tiempo real.';
      updateStageVisibility(false);
    }
  }

  function syncParameterUI() {
    els.paramScale.value = state.params.scaleFactor.toFixed(2);
    els.valScale.textContent = state.params.scaleFactor.toFixed(2).replace(/0$/, '');

    els.paramNeighbors.value = String(state.params.minNeighbors);
    els.valNeighbors.textContent = String(state.params.minNeighbors);

    els.paramMinsize.value = String(state.params.minSize);
    els.valMinsize.textContent = `${state.params.minSize} px`;
  }

  function bindEvents() {
    els.modeImageBtn.addEventListener('click', () => switchMode('image'));
    els.modeCameraBtn.addEventListener('click', () => switchMode('camera'));

    els.dropzone.addEventListener('click', () => els.imageInput.click());
    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.imageInput.click();
      }
    });

    els.imageInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleFileUpload(file);
    });

    els.dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.dropzone.classList.add('is-dragover');
    });

    els.dropzone.addEventListener('dragleave', () => {
      els.dropzone.classList.remove('is-dragover');
    });

    els.dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropzone.classList.remove('is-dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleFileUpload(file);
    });

    els.imageUrlForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadRemoteImageUrl(els.imageUrlInput.value);
    });

    els.cameraStartBtn.addEventListener('click', startCamera);
    els.cameraStopBtn.addEventListener('click', stopCamera);
    if (els.cameraFlipBtn) {
      els.cameraFlipBtn.addEventListener('click', flipCamera);
    }
    if (els.cameraMaximizeBtn) {
      els.cameraMaximizeBtn.addEventListener('click', () => {
        if (!state.cameraActive) return;
        setCameraMaximized(!state.cameraMaximized);
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.cameraMaximized) {
        setCameraMaximized(false);
      }
    });
    els.cameraCaptureBtn.addEventListener('click', captureCameraFrame);
    els.cameraRecordBtn.addEventListener('click', () => {
      if (state.isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    });

    els.paramScale.addEventListener('input', (e) => {
      state.params.scaleFactor = parseFloat(e.target.value);
      syncParameterUI();
      if (state.mode === 'image') processCurrentImage();
    });

    els.paramNeighbors.addEventListener('input', (e) => {
      state.params.minNeighbors = parseInt(e.target.value, 10);
      syncParameterUI();
      if (state.mode === 'image') processCurrentImage();
    });

    els.paramMinsize.addEventListener('input', (e) => {
      state.params.minSize = parseInt(e.target.value, 10);
      syncParameterUI();
      if (state.mode === 'image') processCurrentImage();
    });

    els.resetParamsBtn.addEventListener('click', () => {
      state.params = { ...DEFAULT_PARAMS };
      state.showGrayscale = false;
      els.grayscaleToggle.checked = false;
      syncParameterUI();
      if (state.mode === 'image') processCurrentImage();
    });

    els.grayscaleToggle.addEventListener('change', (e) => {
      state.showGrayscale = e.target.checked;
      if (state.mode === 'image') processCurrentImage();
    });

    els.downloadBtn.addEventListener('click', () => {
      if (!els.outputCanvas.width) return;
      const link = document.createElement('a');
      link.download = `deteccion_${state.sourceLabel.replace(/\.[^.]+$/, '')}.png`;
      link.href = els.outputCanvas.toDataURL('image/png');
      link.click();
    });

    const tabButtons = document.querySelectorAll('[data-theory-tab]');
    const tabPanels = {
      fundamentos: document.getElementById('tab-fundamentos'),
      opencv: document.getElementById('tab-opencv'),
      aplicaciones: document.getElementById('tab-aplicaciones'),
    };

    tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.theoryTab;
        tabButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });

        Object.entries(tabPanels).forEach(([key, panel]) => {
          panel.classList.toggle('is-hidden', key !== target);
        });
      });
    });

    document.querySelectorAll('[data-copy-target]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetEl = document.getElementById(btn.dataset.copyTarget);
        if (!targetEl) return;
        try {
          await navigator.clipboard.writeText(targetEl.textContent);
          const original = btn.textContent;
          btn.textContent = 'Copiado';
          setTimeout(() => {
            btn.textContent = original;
          }, 1500);
        } catch (_) {
          // Ignorar si el navegador restringe portapapeles
        }
      });
    });
  }

  async function bootstrap() {
    syncParameterUI();
    bindEvents();

    try {
      await detector.init((msg) => setStatus('loading', msg));
      setStatus('ready', 'Listo para detectar');
      if (state.mode === 'image' && state.loadedImage) {
        processCurrentImage();
      } else {
        els.resultHint.textContent = 'Sube una imagen, pega un enlace o activa la cámara.';
      }
    } catch (err) {
      setStatus('error', 'Error al cargar');
      showError(
        err.message ||
          'Error al inicializar OpenCV.js o haarcascade_frontalface_default.xml.'
      );
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
