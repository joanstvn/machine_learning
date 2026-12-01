/**
 * Motor local de detección de rostros Viola-Jones (Haar Cascade) en JavaScript puro.
 * Carga y compila directamente ./models/haarcascade_frontalface_default.xml
 * sin depender de descargas externas pesadas (~10 MB de OpenCV.js),
 * logrando inicialización instantánea (< 100 ms) y resultados equivalentes a OpenCV:
 * - Conversión a escala de grises (luminancia estándar BT.601)
 * - Imagen integral (II) e imagen integral cuadrada (II2)
 * - detectMultiScale(scaleFactor, minNeighbors, minSize)
 * - Agrupación de rectángulos (groupRectangles)
 * - Bounding Boxes verdes (0, 255, 0) de grosor 2
 */

const CASCADE_URL =
  typeof document !== 'undefined'
    ? './models/haarcascade_frontalface_default.xml'
    : '../models/haarcascade_frontalface_default.xml';

class FaceCascadeDetector {
  constructor() {
    this.model = null;
    this.ready = false;
    this._off = null;
    this._weakOff = null;
    this._weakW = null;
    this._weakRC = null;
    this._strideCache = new Map();
    this._iiBuf = new Int32Array(0);
    this._ii2Buf = new Float64Array(0);
    this._detectCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this._detectCtx = this._detectCanvas
      ? this._detectCanvas.getContext('2d', { willReadFrequently: true })
      : null;
  }

  async init(onStatus) {
    if (this.ready) return;

    if (onStatus) onStatus('Cargando clasificador XML...');
    const response = await fetch(CASCADE_URL);
    if (!response.ok) {
      throw new Error(`No se pudo cargar ${CASCADE_URL} (HTTP ${response.status}).`);
    }

    const xmlText = await response.text();
    this.model = this._compileCascadeXML(xmlText);

    const totalWeaks = this.model.weakFeat.length;
    this._off = new Int32Array(this.model.numFeatures * 12);
    this._weakOff = new Int32Array(totalWeaks * 12);
    this._weakW = new Float64Array(totalWeaks * 3);
    this._weakRC = new Uint8Array(totalWeaks);

    for (let w = 0; w < totalWeaks; w += 1) {
      const fi = this.model.weakFeat[w];
      this._weakRC[w] = this.model.featRectCount[fi];
      this._weakW[w * 3] = this.model.featWeights[fi * 3];
      this._weakW[w * 3 + 1] = this.model.featWeights[fi * 3 + 1];
      this._weakW[w * 3 + 2] = this.model.featWeights[fi * 3 + 2];
    }

    this.ready = true;
  }

  _compileCascadeXML(xmlText) {
    const widthMatch = xmlText.match(/<width>(\d+)<\/width>/);
    const heightMatch = xmlText.match(/<height>(\d+)<\/height>/);
    if (!widthMatch || !heightMatch) {
      throw new Error('Formato inválido en haarcascade_frontalface_default.xml.');
    }

    const winW = parseInt(widthMatch[1], 10);
    const winH = parseInt(heightMatch[1], 10);

    const stagesBlock = xmlText.split('<stages>')[1].split('</stages>')[0];
    const stageChunks = stagesBlock.split('<stageThreshold>').slice(1);
    const numStages = stageChunks.length;
    const stageThresh = new Float64Array(numStages);
    const stageWeakCount = new Int32Array(numStages);

    const wFeat = [];
    const wThresh = [];
    const wLeft = [];
    const wRight = [];

    for (let s = 0; s < numStages; s += 1) {
      const chunk = stageChunks[s];
      stageThresh[s] = parseFloat(chunk.split('</stageThreshold>')[0]);
      const weakChunks = chunk.split('<internalNodes>').slice(1);
      stageWeakCount[s] = weakChunks.length;

      for (let w = 0; w < weakChunks.length; w += 1) {
        const wc = weakChunks[w];
        const nodes = wc.split('</internalNodes>')[0].trim().split(/\s+/);
        const leafStr = wc
          .split('<leafValues>')[1]
          .split('</leafValues>')[0]
          .trim()
          .split(/\s+/);

        wFeat.push(parseInt(nodes[2], 10));
        wThresh.push(parseFloat(nodes[3]));
        wLeft.push(parseFloat(leafStr[0]));
        wRight.push(parseFloat(leafStr[1]));
      }
    }

    const featuresBlock = xmlText.split('<features>')[1].split('</features>')[0];
    const featChunks = featuresBlock.split('<rects>').slice(1);
    const numFeatures = featChunks.length;
    const featRectCount = new Uint8Array(numFeatures);
    const featRects = new Int32Array(numFeatures * 12);
    const featWeights = new Float64Array(numFeatures * 3);
    const rectRe = /<_>\s*([^<]+)<\/_>/g;

    for (let i = 0; i < numFeatures; i += 1) {
      const rectBlock = featChunks[i].split('</rects>')[0];
      rectRe.lastIndex = 0;
      let r = 0;
      let match;
      while ((match = rectRe.exec(rectBlock)) !== null && r < 3) {
        const parts = match[1].trim().split(/\s+/);
        const base = i * 12 + r * 4;
        featRects[base] = parseInt(parts[0], 10);
        featRects[base + 1] = parseInt(parts[1], 10);
        featRects[base + 2] = parseInt(parts[2], 10);
        featRects[base + 3] = parseInt(parts[3], 10);
        featWeights[i * 3 + r] = parseFloat(parts[4]);
        r += 1;
      }
      featRectCount[i] = r;
    }

    return {
      winW,
      winH,
      numStages,
      stageThresh,
      stageWeakCount,
      weakFeat: new Int32Array(wFeat),
      weakThresh: new Float64Array(wThresh),
      weakLeft: new Float64Array(wLeft),
      weakRight: new Float64Array(wRight),
      featRectCount,
      featRects,
      featWeights,
      numFeatures,
    };
  }

  _rgbaToGray(rgba, width, height) {
    const len = width * height;
    const gray = new Uint8Array(len);
    for (let i = 0, p = 0; i < len; i += 1, p += 4) {
      gray[i] = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
    }
    return gray;
  }

  _equalizeHist(gray) {
    const len = gray.length;
    if (len === 0) return gray;

    const hist = new Int32Array(256);
    for (let i = 0; i < len; i += 1) {
      hist[gray[i]] += 1;
    }

    let firstNonZero = 0;
    while (firstNonZero < 256 && hist[firstNonZero] === 0) {
      firstNonZero += 1;
    }

    const minCdf = hist[firstNonZero];
    if (minCdf === len) return gray;

    const lut = new Uint8Array(256);
    const denom = len - minCdf;
    let cdf = 0;
    for (let i = 0; i < 256; i += 1) {
      cdf += hist[i];
      if (cdf <= minCdf) {
        lut[i] = 0;
      } else {
        lut[i] = Math.round(((cdf - minCdf) / denom) * 255);
      }
    }

    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = lut[gray[i]];
    }
    return out;
  }

  _resizeBilinearGray(src, sw, sh, dw, dh) {
    const dst = new Uint8Array(dw * dh);
    const xRatio = sw / dw;
    const yRatio = sh / dh;

    for (let y = 0; y < dh; y += 1) {
      const sy = (y + 0.5) * yRatio - 0.5;
      const y0 = sy < 0 ? 0 : Math.floor(sy);
      const y1 = y0 + 1 < sh ? y0 + 1 : sh - 1;
      const fy = sy - y0;
      const fy0 = 1 - fy;
      const row0 = y0 * sw;
      const row1 = y1 * sw;
      const drow = y * dw;

      for (let x = 0; x < dw; x += 1) {
        const sx = (x + 0.5) * xRatio - 0.5;
        const x0 = sx < 0 ? 0 : Math.floor(sx);
        const x1 = x0 + 1 < sw ? x0 + 1 : sw - 1;
        const fx = sx - x0;
        const top = src[row0 + x0] * (1 - fx) + src[row0 + x1] * fx;
        const bot = src[row1 + x0] * (1 - fx) + src[row1 + x1] * fx;
        dst[drow + x] = (top * fy0 + bot * fy + 0.5) | 0;
      }
    }
    return dst;
  }

  _resizeNearestGray(src, sw, sh, dw, dh) {
    const dst = new Uint8Array(dw * dh);
    const xRatio = sw / dw;
    const yRatio = sh / dh;

    for (let y = 0; y < dh; y += 1) {
      const sy = Math.min(sh - 1, (y * yRatio) | 0);
      const srcRow = sy * sw;
      const dstRow = y * dw;
      for (let x = 0; x < dw; x += 1) {
        dst[dstRow + x] = src[srcRow + ((x * xRatio) | 0)];
      }
    }
    return dst;
  }

  _prepareOffsetsForStride(stride) {
    const cached = this._strideCache.get(stride);
    if (cached) return cached;

    const { numFeatures, featRectCount, featRects, weakFeat } = this.model;
    const off = this._off;
    const totalWeaks = weakFeat.length;
    const weakOff = new Int32Array(totalWeaks * 12);

    for (let fi = 0; fi < numFeatures; fi += 1) {
      const b = fi * 12;
      const rc = featRectCount[fi];
      for (let r = 0; r < rc; r += 1) {
        const rb = b + r * 4;
        const rx = featRects[rb];
        const ry = featRects[rb + 1];
        const rw = featRects[rb + 2];
        const rh = featRects[rb + 3];
        off[rb] = ry * stride + rx;
        off[rb + 1] = ry * stride + (rx + rw);
        off[rb + 2] = (ry + rh) * stride + rx;
        off[rb + 3] = (ry + rh) * stride + (rx + rw);
      }
    }

    for (let w = 0; w < totalWeaks; w += 1) {
      const fb = weakFeat[w] * 12;
      const wb = w * 12;
      for (let k = 0; k < 12; k += 1) {
        weakOff[wb + k] = off[fb + k];
      }
    }

    if (this._strideCache.size > 64) {
      this._strideCache.clear();
    }
    this._strideCache.set(stride, weakOff);
    return weakOff;
  }

  _computeIntegralImages(scaled, sw, sh) {
    const stride = sw + 1;
    const iiLen = stride * (sh + 1);
    if (this._iiBuf.length < iiLen) {
      this._iiBuf = new Int32Array(iiLen);
      this._ii2Buf = new Float64Array(iiLen);
    } else {
      this._iiBuf.fill(0, 0, stride);
      this._ii2Buf.fill(0, 0, stride);
    }
    const II = this._iiBuf;
    const II2 = this._ii2Buf;

    for (let y = 0; y < sh; y += 1) {
      let rowSum = 0;
      let rowSq = 0;
      const srcRow = y * sw;
      const curRow = (y + 1) * stride;
      const prevRow = y * stride;
      II[curRow] = 0;
      II2[curRow] = 0;
      for (let x = 0; x < sw; x += 1) {
        const v = scaled[srcRow + x];
        rowSum += v;
        rowSq += v * v;
        II[curRow + x + 1] = II[prevRow + x + 1] + rowSum;
        II2[curRow + x + 1] = II2[prevRow + x + 1] + rowSq;
      }
    }

    return { II, II2, stride };
  }

  _detectMultiScale(
    gray,
    width,
    height,
    scaleFactor,
    minNeighbors,
    minSize,
    highQuality = false
  ) {
    const {
      winW,
      winH,
      numStages,
      stageThresh,
      stageWeakCount,
      weakThresh,
      weakLeft,
      weakRight,
    } = this.model;

    const weakW = this._weakW;
    const weakRC = this._weakRC;

    const candidates = [];
    const nw = winW - 2;
    const nh = winH - 2;
    const invArea = 1.0 / (nw * nh);

    for (let factor = 1.0; ; factor *= scaleFactor) {
      const sw = Math.round(width / factor);
      const sh = Math.round(height / factor);
      if (sw < winW || sh < winH) break;

      const curWinW = Math.round(winW * factor);
      const curWinH = Math.round(winH * factor);
      if (curWinW < minSize || curWinH < minSize) continue;

      const scaled =
        factor === 1.0
          ? gray
          : highQuality
            ? this._resizeBilinearGray(gray, width, height, sw, sh)
            : this._resizeNearestGray(gray, width, height, sw, sh);

      const { II, II2, stride } = this._computeIntegralImages(scaled, sw, sh);
      const weakOff = this._prepareOffsetsForStride(stride);

      const step = highQuality ? 1 : factor > 3.5 ? 1 : 2;
      const maxY = sh - winH;
      const maxX = sw - winW;

      for (let y = 0; y <= maxY; y += step) {
        const ny1s = (y + 1) * stride;
        const ny2s = (y + 1 + nh) * stride;
        const yStride = y * stride;

        for (let x = 0; x <= maxX; x += step) {
          const nx1 = x + 1;
          const nx2 = nx1 + nw;
          const valSum =
            II[ny2s + nx2] - II[ny2s + nx1] - II[ny1s + nx2] + II[ny1s + nx1];
          const valSqSum =
            II2[ny2s + nx2] - II2[ny2s + nx1] - II2[ny1s + nx2] + II2[ny1s + nx1];

          const mean = valSum * invArea;
          const variance = valSqSum * invArea - mean * mean;
          if (variance < 16) continue;

          const std = Math.sqrt(variance);
          const invNorm = invArea / std;
          const base = yStride + x;

          let passed = true;
          let wPtr = 0;

          for (let s = 0; s < numStages; s += 1) {
            const wEnd = wPtr + stageWeakCount[s];
            let stageSum = 0;

            for (; wPtr < wEnd; wPtr += 1) {
              const wb = wPtr * 12;
              const wbw = wPtr * 3;
              let fSum =
                (II[base + weakOff[wb + 3]] -
                  II[base + weakOff[wb + 1]] -
                  II[base + weakOff[wb + 2]] +
                  II[base + weakOff[wb]]) *
                  weakW[wbw] +
                (II[base + weakOff[wb + 7]] -
                  II[base + weakOff[wb + 5]] -
                  II[base + weakOff[wb + 6]] +
                  II[base + weakOff[wb + 4]]) *
                  weakW[wbw + 1];

              if (weakRC[wPtr] === 3) {
                fSum +=
                  (II[base + weakOff[wb + 11]] -
                    II[base + weakOff[wb + 9]] -
                    II[base + weakOff[wb + 10]] +
                    II[base + weakOff[wb + 8]]) *
                  weakW[wbw + 2];
              }

              stageSum +=
                fSum * invNorm < weakThresh[wPtr] ? weakLeft[wPtr] : weakRight[wPtr];
            }

            if (stageSum < stageThresh[s]) {
              passed = false;
              break;
            }
          }

          if (passed) {
            candidates.push({
              x: Math.round(x * factor),
              y: Math.round(y * factor),
              w: curWinW,
              h: curWinH,
            });
          }
        }
      }
    }

    return this._groupRectangles(candidates, minNeighbors, 0.2);
  }

  _groupRectangles(rects, groupThreshold, eps = 0.2) {
    if (groupThreshold <= 0 || rects.length === 0) return rects;

    const n = rects.length;
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i += 1) parent[i] = i;

    const find = (x) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };

    const unite = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    for (let i = 0; i < n; i += 1) {
      const r1 = rects[i];
      for (let j = i + 1; j < n; j += 1) {
        const r2 = rects[j];
        const delta = eps * (Math.min(r1.w, r2.w) + Math.min(r1.h, r2.h)) * 0.5;
        if (
          Math.abs(r1.x - r2.x) <= delta &&
          Math.abs(r1.y - r2.y) <= delta &&
          Math.abs(r1.x + r1.w - (r2.x + r2.w)) <= delta &&
          Math.abs(r1.y + r1.h - (r2.y + r2.h)) <= delta
        ) {
          unite(i, j);
        }
      }
    }

    const clusters = new Map();
    for (let i = 0; i < n; i += 1) {
      const root = find(i);
      if (!clusters.has(root)) {
        clusters.set(root, { x: 0, y: 0, w: 0, h: 0, count: 0 });
      }
      const c = clusters.get(root);
      c.x += rects[i].x;
      c.y += rects[i].y;
      c.w += rects[i].w;
      c.h += rects[i].h;
      c.count += 1;
    }

    const result = [];
    for (const c of clusters.values()) {
      if (c.count > groupThreshold) {
        result.push({
          x: Math.round(c.x / c.count),
          y: Math.round(c.y / c.count),
          w: Math.round(c.w / c.count),
          h: Math.round(c.h / c.count),
          score: c.count,
        });
      }
    }

    const filtered = this._suppressOverlaps(result);
    return this._sortReadingOrder(filtered);
  }

  /**
   * Elimina cajas duplicadas o anidadas manteniendo la de mayor soporte.
   */
  _suppressOverlaps(boxes) {
    if (boxes.length <= 1) {
      return boxes.map(({ x, y, w, h }) => ({ x, y, w, h }));
    }

    const sorted = [...boxes].sort((a, b) => b.score - a.score || b.w * b.h - a.w * a.h);
    const kept = [];

    for (const candidate of sorted) {
      const candArea = candidate.w * candidate.h;
      let suppressed = false;

      for (const existing of kept) {
        const ix1 = Math.max(candidate.x, existing.x);
        const iy1 = Math.max(candidate.y, existing.y);
        const ix2 = Math.min(candidate.x + candidate.w, existing.x + existing.w);
        const iy2 = Math.min(candidate.y + candidate.h, existing.y + existing.h);

        const iw = Math.max(0, ix2 - ix1);
        const ih = Math.max(0, iy2 - iy1);
        const inter = iw * ih;
        if (inter === 0) continue;

        const existArea = existing.w * existing.h;
        const iou = inter / (candArea + existArea - inter);
        const containment = inter / Math.min(candArea, existArea);

        if (iou > 0.45 || containment > 0.72) {
          suppressed = true;
          break;
        }
      }

      if (!suppressed) {
        kept.push(candidate);
      }
    }

    return kept.map(({ x, y, w, h }) => ({ x, y, w, h }));
  }

  /**
   * Ordena rostros por filas de arriba hacia abajo y de izquierda a derecha.
   */
  _sortReadingOrder(boxes) {
    if (boxes.length <= 1) return boxes;

    const byY = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const face of byY) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(face.y - lastRow.anchorY) <= lastRow.anchorH * 0.45) {
        lastRow.items.push(face);
      } else {
        rows.push({ anchorY: face.y, anchorH: face.h, items: [face] });
      }
    }

    const ordered = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      ordered.push(...row.items);
    }
    return ordered;
  }

  /**
   * Detecta rostros directamente desde un buffer RGBA (usable en Web Worker).
   */
  detectFromRGBA(rgba, width, height, options = {}) {
    if (!this.ready || !this.model) {
      throw new Error('El clasificador aún no está listo.');
    }

    const { scaleFactor = 1.1, minNeighbors = 5, minSize = 40 } = options;
    const t0 = performance.now();
    const gray = this._equalizeHist(this._rgbaToGray(rgba, width, height));
    const faces = this._detectMultiScale(
      gray,
      width,
      height,
      Number(scaleFactor),
      Number(minNeighbors),
      Number(minSize)
    );

    return {
      faces,
      elapsedMs: performance.now() - t0,
    };
  }

  /**
   * Ejecuta detección de rostros sobre un canvas fuente y dibuja el resultado en outputCanvas.
   */
  detectFromCanvas(sourceCanvas, outputCanvas, options = {}) {
    if (!this.ready || !this.model) {
      throw new Error('El clasificador aún no está listo.');
    }

    const {
      scaleFactor = 1.1,
      minNeighbors = 5,
      minSize = 40,
      showGrayscale = false,
      highlightedIndex = -1,
      detectMaxWidth = 0,
      highQuality = false,
    } = options;

    const t0 = performance.now();
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    let fullGray = null;
    let detectGray;
    let detectW = width;
    let detectH = height;
    let coordScale = 1.0;

    if (detectMaxWidth > 0 && width > detectMaxWidth && !showGrayscale) {
      coordScale = width / detectMaxWidth;
      detectW = detectMaxWidth;
      detectH = Math.max(24, Math.round(height / coordScale));
      this._detectCanvas.width = detectW;
      this._detectCanvas.height = detectH;
      this._detectCtx.drawImage(sourceCanvas, 0, 0, detectW, detectH);
      const smallData = this._detectCtx.getImageData(0, 0, detectW, detectH);
      detectGray = this._rgbaToGray(smallData.data, detectW, detectH);
    } else {
      const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
      const imgData = srcCtx.getImageData(0, 0, width, height);
      fullGray = this._rgbaToGray(imgData.data, width, height);
      detectGray = fullGray;

      if (detectMaxWidth > 0 && width > detectMaxWidth) {
        coordScale = width / detectMaxWidth;
        detectW = detectMaxWidth;
        detectH = Math.max(24, Math.round(height / coordScale));
        detectGray = this._resizeBilinearGray(fullGray, width, height, detectW, detectH);
      }
    }

    const scaledMinSize = Math.max(20, Math.round(minSize / coordScale));
    const eqGray = this._equalizeHist(detectGray);
    const rawFaces = this._detectMultiScale(
      eqGray,
      detectW,
      detectH,
      Number(scaleFactor),
      Number(minNeighbors),
      scaledMinSize,
      highQuality
    );

    const faces =
      coordScale === 1.0
        ? rawFaces
        : rawFaces.map((f) => ({
            x: Math.round(f.x * coordScale),
            y: Math.round(f.y * coordScale),
            w: Math.round(f.w * coordScale),
            h: Math.round(f.h * coordScale),
          }));

    if (outputCanvas.width !== width || outputCanvas.height !== height) {
      outputCanvas.width = width;
      outputCanvas.height = height;
    }
    const outCtx = outputCanvas.getContext('2d');

    if (showGrayscale) {
      const grayImgData = outCtx.createImageData(width, height);
      const dst = grayImgData.data;
      for (let i = 0, p = 0; i < fullGray.length; i += 1, p += 4) {
        const g = fullGray[i];
        dst[p] = g;
        dst[p + 1] = g;
        dst[p + 2] = g;
        dst[p + 3] = 255;
      }
      outCtx.putImageData(grayImgData, 0, 0);
    } else {
      outCtx.drawImage(sourceCanvas, 0, 0);
    }

    this._drawBoundingBoxes(outputCanvas, faces, highlightedIndex);

    return {
      faces,
      width,
      height,
      channels: showGrayscale ? 1 : 3,
      elapsedMs: performance.now() - t0,
    };
  }

  _drawBoundingBoxes(canvas, faces, highlightedIndex) {
    const ctx = canvas.getContext('2d');
    if (!ctx || faces.length === 0) return;

    const scale = Math.max(1, canvas.width / 640);
    ctx.save();

    faces.forEach((face, idx) => {
      const isHighlighted = idx === highlightedIndex;
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = isHighlighted ? Math.max(3, 3 * scale) : Math.max(2, 2 * scale);
      ctx.strokeRect(face.x, face.y, face.w, face.h);

      if (isHighlighted) {
        ctx.fillStyle = 'rgba(0, 255, 0, 0.14)';
        ctx.fillRect(face.x, face.y, face.w, face.h);
      }

      const label = `#${idx + 1}`;
      const fontSize = Math.round(12 * scale);
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
      const textWidth = ctx.measureText(label).width;
      const padX = Math.round(6 * scale);
      const boxH = Math.round(18 * scale);
      const labelY = Math.max(0, face.y - boxH - 2);

      ctx.fillStyle = '#00ff00';
      ctx.fillRect(face.x, labelY, textWidth + padX * 2, boxH);
      ctx.fillStyle = '#171918';
      ctx.fillText(label, face.x + padX, labelY + boxH - Math.round(4 * scale));
    });

    ctx.restore();
  }
}

const globalScope = typeof window !== 'undefined' ? window : self;
globalScope.FaceCascadeDetector = FaceCascadeDetector;
