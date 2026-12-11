/**
 * sim.js — 2.5D/Isometric TPU ICI Dataflow & Collective Visualizer
 * Zero-dependency vanilla ES6+ HTML5 Canvas renderer.
 * Exposes window.TPUVis shared state & pub/sub contract.
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Hardware Specifications (3 Generations on 2x2x2 Slice = 8 Chips)
  // ---------------------------------------------------------------------------
  const GEN_SPECS = {
    v6e: {
      id: 'v6e',
      name: 'TPU v6e (Trillium)',
      shortName: 'TPU v6e',
      topology: '2D Torus (4 ICI links/chip)',
      dimensions: '2 × 2 × 2 physical (2D XY routing)',
      dualChiplet: false,
      iciLinksPerChip: 4,
      iciLinkBwGBs: 200,
      iciTotalBwGBs: 800,
      tensorCores: 1,
      hbmCapacity: '32 GiB HBM',
      hbmBwGBs: 1638,
      tflopsBF16: '918 TFLOPS BF16',
      tflopsFP8: '—',
      d2dBwGBs: 0,
      notes: 'Missing Z-axis ICI links force Z-bound collective traffic to take extra XY perimeter hops.'
    },
    v5p: {
      id: 'v5p',
      name: 'TPU v5p',
      shortName: 'TPU v5p',
      topology: '3D Torus (6 ICI links/chip)',
      dimensions: '2 × 2 × 2 (3D Torus)',
      dualChiplet: false,
      iciLinksPerChip: 6,
      iciLinkBwGBs: 200,
      iciTotalBwGBs: 1200,
      tensorCores: 2,
      hbmCapacity: '95 GiB HBM',
      hbmBwGBs: 2765,
      tflopsBF16: '459 TFLOPS BF16',
      tflopsFP8: '—',
      d2dBwGBs: 0,
      notes: 'Single-die package with full 6-link 3D Torus interconnect across X, Y, and Z.'
    },
    tpu7x: {
      id: 'tpu7x',
      name: 'TPU7x (Ironwood)',
      shortName: 'TPU7x',
      topology: '4D Dual-Chiplet 3D Torus (x,y,z,chiplet)',
      dimensions: '2 × 2 × 2 × 2 (16 Chiplets)',
      dualChiplet: true,
      iciLinksPerChip: 6,
      iciLinkBwGBs: 200,
      iciTotalBwGBs: 1200,
      tensorCores: 2,
      hbmCapacity: '192 GiB HBM3E',
      hbmBwGBs: 7380,
      tflopsBF16: '2,307 TFLOPS BF16',
      tflopsFP8: '4,614 TFLOPS FP8',
      d2dBwGBs: 3200,
      notes: '2 TensorCores split across 2 chiplets linked by ultra-wide Die-to-Die (D2D) interconnect.'
    }
  };

  // Dieter Rams / Braun palette
  const COLORS = {
    bgTop: '#F7F7F5',
    bgBottom: '#EFECE6',
    gridLine: '#E2E0DA',
    border: '#D8D8D4',
    ink: '#181818',
    inkMuted: '#5C5C58',
    chipTop: '#FFFFFF',
    chipLeft: '#F2F2EE',
    chipRight: '#E5E4DE',
    chipSelectedTop: '#FFFBEB',
    chipSelectedBorder: '#D97706',
    d2d: '#D97706',        // Amber/orange superhighway
    d2dGlow: 'rgba(217, 119, 6, 0.25)',
    ici: '#2563EB',        // Cobalt blue 3D ICI
    iciDim: 'rgba(37, 99, 235, 0.28)',
    iciCongest: '#DC2626', // Red congestion pulse
    iciCongestGlow: 'rgba(220, 38, 38, 0.28)',
    pcie: '#9CA3AF',       // Muted grey Host PCIe
    pcieDim: 'rgba(156, 163, 175, 0.45)',
    switchNode: '#27272A',
    switchLink: '#71717A',
    emerald: '#059669'
  };

  const MONO_FONT = "ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace";
  const SANS_FONT = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif";

  // ---------------------------------------------------------------------------
  // 2. Shared State & Pub/Sub Contract (window.TPUVis)
  // ---------------------------------------------------------------------------
  const DEFAULT_STATE = {
    gen: 'tpu7x',
    collective: 'allreduce',
    topologyAware: true,
    batchSize: 32,
    playing: true,
    cycle: 0,
    selectedNode: null
  };

  const existing = window.TPUVis || {};
  const state = Object.assign({}, DEFAULT_STATE, existing.state || {});
  const listeners = new Set();

  function notify(prevState) {
    listeners.forEach((fn) => {
      try {
        fn(state, prevState);
      } catch (err) {
        console.error('[TPUVis] subscriber error:', err);
      }
    });
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.add(fn);
    return function unsubscribe() {
      listeners.delete(fn);
    };
  }

  function setState(partial) {
    const prev = Object.assign({}, state);
    const patch = typeof partial === 'function' ? partial(prev) : partial;
    if (!patch || typeof patch !== 'object') return state;

    let changed = false;
    const keys = Object.keys(patch);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (state[k] !== patch[k]) {
        state[k] = patch[k];
        changed = true;
      }
    }

    // Clear or remap selectedNode if generation changes
    if (patch.gen && patch.gen !== prev.gen && state.selectedNode) {
      if (patch.gen !== 'tpu7x' && state.selectedNode.chiplet !== undefined) {
        state.selectedNode = {
          x: state.selectedNode.x,
          y: state.selectedNode.y,
          z: state.selectedNode.z,
          chipIndex: state.selectedNode.chipIndex,
          chiplet: null
        };
      } else if (patch.gen === 'tpu7x' && state.selectedNode.chiplet === null) {
        state.selectedNode = {
          x: state.selectedNode.x,
          y: state.selectedNode.y,
          z: state.selectedNode.z,
          chipIndex: state.selectedNode.chipIndex,
          chiplet: 0
        };
      }
      changed = true;
    }

    if (changed) {
      notify(prev);
    }
    return state;
  }

  function stepCycle(delta) {
    const step = typeof delta === 'number' && !Number.isNaN(delta) ? delta : 1;
    const prev = Object.assign({}, state);
    state.cycle = state.cycle + step;
    if (!state.playing) {
      animTime += step * 0.16;
    }
    notify(prev);
    return state.cycle;
  }

  function getState() {
    return Object.assign({}, state);
  }

  window.TPUVis = Object.assign(existing, {
    state,
    GEN_SPECS,
    subscribe,
    setState,
    stepCycle,
    getState
  });

  // ---------------------------------------------------------------------------
  // 3. 3D Geometry, Topology Graph & Projection
  // ---------------------------------------------------------------------------
  const camera = {
    yaw: -0.64,       // radians around Y
    pitch: 0.46,      // radians tilt
    zoom: 1.0,
    isDragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0
  };

  // Build 8 chip coordinates in 2x2x2 centered at (0,0,0)
  // Chip index: z*4 + y*2 + x
  const CHIPS = [];
  for (let z = 0; z < 2; z++) {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        CHIPS.push({
          chipIndex: z * 4 + y * 2 + x,
          x,
          y,
          z,
          wx: (x - 0.5) * 2.1,
          wy: (y - 0.5) * 1.9,
          wz: (z - 0.5) * 2.1
        });
      }
    }
  }

  // Ring order for 2x2x2 Gray-code Hamiltonian cycle (direct 1-hop on 3D torus)
  const RING_3D_ORDER = [0, 1, 3, 2, 6, 7, 5, 4];
  // On v6e (2D Torus, missing Z links), traversing between z=0 and z=1 requires
  // routing along XY perimeter detours (illustrated via multi-hop XY paths)
  const V6E_PERIMETER_PATHS = [
    // Pairs of nodes that want to communicate across Z must detour via XY
    [0, 1, 3, 2, 0], // bottom XY ring
    [4, 5, 7, 6, 4]  // top XY ring
  ];

  function projectPoint(wx, wy, wz, cx, cy, scale) {
    // Rotate around Y (yaw)
    const cosY = Math.cos(camera.yaw);
    const sinY = Math.sin(camera.yaw);
    const rx = wx * cosY - wz * sinY;
    const rz = wx * sinY + wz * cosY;

    // Rotate around X (pitch)
    const cosP = Math.cos(camera.pitch);
    const sinP = Math.sin(camera.pitch);
    const ry = wy * cosP - rz * sinP;
    const fz = wy * sinP + rz * cosP;

    // Mild perspective factor for 2.5D depth feel
    const persp = 1 / (1 - fz * 0.065);
    return {
      x: cx + rx * scale * persp,
      y: cy - ry * scale * persp,
      depth: fz,
      persp
    };
  }

  function getChipletWorldPos(chip, chipletIdx) {
    // Split along local X inside the package
    const offset = chipletIdx === 0 ? -0.24 : 0.24;
    return {
      wx: chip.wx + offset,
      wy: chip.wy,
      wz: chip.wz
    };
  }

  // ---------------------------------------------------------------------------
  // 4. Canvas Renderer & Animation State
  // ---------------------------------------------------------------------------
  let canvas = null;
  let ctx = null;
  let inspectorEl = null;
  let width = 800;
  let height = 520;
  let dpr = 1;
  let rafId = null;
  let lastTimestamp = 0;
  let animTime = 0;
  let cycleAccumulator = 0;
  let hitTargets = []; // populated each frame for click-to-inspect
  let hoveredNodeKey = null;

  function makeNodeKey(chipIndex, chiplet) {
    return chiplet === null || chiplet === undefined ? `c${chipIndex}` : `c${chipIndex}_${chiplet}`;
  }

  function isSelected(chipIndex, chiplet) {
    const sel = state.selectedNode;
    if (!sel) return false;
    if (sel.chipIndex !== chipIndex) return false;
    if (state.gen === 'tpu7x') {
      return sel.chiplet === chiplet;
    }
    return true;
  }

  function drawIsoBox(cx, cy, scale, wx, wy, wz, hx, hy, hz, style) {
    // 8 corners of axis-aligned box centered at (wx, wy, wz)
    const corners = [
      projectPoint(wx - hx, wy - hy, wz - hz, cx, cy, scale), // 0: ---
      projectPoint(wx + hx, wy - hy, wz - hz, cx, cy, scale), // 1: +--
      projectPoint(wx + hx, wy + hy, wz - hz, cx, cy, scale), // 2: ++-
      projectPoint(wx - hx, wy + hy, wz - hz, cx, cy, scale), // 3: -+-
      projectPoint(wx - hx, wy - hy, wz + hz, cx, cy, scale), // 4: --+
      projectPoint(wx + hx, wy - hy, wz + hz, cx, cy, scale), // 5: +-+
      projectPoint(wx + hx, wy + hy, wz + hz, cx, cy, scale), // 6: +++
      projectPoint(wx - hx, wy + hy, wz + hz, cx, cy, scale)  // 7: -++
    ];

    // 6 faces with their outward face centers for back-face culling / painter sort
    const faces = [
      { idx: [3, 2, 6, 7], color: style.top, ny: 1, nx: 0, nz: 0 },     // +Y top
      { idx: [0, 1, 5, 4], color: style.bottom, ny: -1, nx: 0, nz: 0 }, // -Y bottom
      { idx: [4, 5, 6, 7], color: style.front, nx: 0, ny: 0, nz: 1 },   // +Z
      { idx: [0, 3, 2, 1], color: style.back, nx: 0, ny: 0, nz: -1 },   // -Z
      { idx: [1, 2, 6, 5], color: style.right, nx: 1, ny: 0, nz: 0 },   // +X
      { idx: [0, 4, 7, 3], color: style.left, nx: -1, ny: 0, nz: 0 }    // -X
    ];

    // Determine visible faces using 2D signed screen area (shoelace)
    const visibleFaces = [];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const p0 = corners[f.idx[0]];
      const p1 = corners[f.idx[1]];
      const p2 = corners[f.idx[2]];
      const p3 = corners[f.idx[3]];
      // Screen-space cross product (note: y grows downward)
      const area =
        (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
      const avgDepth = (p0.depth + p1.depth + p2.depth + p3.depth) * 0.25;
      // Keep faces facing camera or draw back-to-front
      visibleFaces.push({ f, pts: [p0, p1, p2, p3], avgDepth, area });
    }

    visibleFaces.sort((a, b) => a.avgDepth - b.avgDepth);

    // Draw only front-3 faces (highest avgDepth) for crisp solid box
    const startIdx = Math.max(0, visibleFaces.length - 3);
    const polyPts = [];
    for (let i = startIdx; i < visibleFaces.length; i++) {
      const item = visibleFaces[i];
      const pts = item.pts;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fillStyle = item.f.color;
      ctx.fill();
      ctx.lineWidth = style.lineWidth || 1;
      ctx.strokeStyle = style.stroke || COLORS.ink;
      ctx.stroke();
      for (let k = 0; k < 4; k++) polyPts.push(pts[k]);
    }

    // Compute bounding box for hit-testing
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < corners.length; i++) {
      if (corners[i].x < minX) minX = corners[i].x;
      if (corners[i].y < minY) minY = corners[i].y;
      if (corners[i].x > maxX) maxX = corners[i].x;
      if (corners[i].y > maxY) maxY = corners[i].y;
    }
    return { minX, minY, maxX, maxY, center: projectPoint(wx, wy, wz, cx, cy, scale) };
  }

  function drawBackground(w, h, cx, cy, scale) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle isometric ground plane grid below the 2x2x2 slice
    const gridY = -1.65;
    ctx.save();
    ctx.strokeStyle = COLORS.gridLine;
    ctx.lineWidth = 1;
    for (let g = -2; g <= 2; g += 0.5) {
      const p1 = projectPoint(g, gridY, -2, cx, cy, scale);
      const p2 = projectPoint(g, gridY, 2, cx, cy, scale);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      const p3 = projectPoint(-2, gridY, g, cx, cy, scale);
      const p4 = projectPoint(2, gridY, g, cx, cy, scale);
      ctx.beginPath();
      ctx.moveTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAxisTriad(w, h) {
    const ox = w - 58;
    const oy = h - 52;
    const len = 24;
    const axes = [
      { label: 'X', wx: 1, wy: 0, wz: 0, color: COLORS.ink },
      { label: 'Y', wx: 0, wy: 1, wz: 0, color: COLORS.ink },
      { label: 'Z', wx: 0, wy: 0, wz: 1, color: state.gen === 'v6e' ? COLORS.pcie : COLORS.ici }
    ];

    const origin = projectPoint(0, 0, 0, 0, 0, 1);
    ctx.save();
    ctx.font = `600 10px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < axes.length; i++) {
      const a = axes[i];
      const pt = projectPoint(a.wx, a.wy, a.wz, 0, 0, 1);
      const dx = (pt.x - origin.x) * len;
      const dy = (pt.y - origin.y) * len;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + dx, oy + dy);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 1.5;
      if (a.label === 'Z' && state.gen === 'v6e') {
        ctx.setLineDash([2, 2]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = a.color;
      ctx.fillText(a.label, ox + dx * 1.35, oy + dy * 1.35);
    }
    ctx.restore();
  }

  function drawPacket(p1, p2, t, color, radius, glowColor) {
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;

    if (glowColor) {
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = glowColor;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }

  function drawCurvedPacket(p1, ctrl, p2, t, color, radius, glowColor) {
    const inv = 1 - t;
    const x = inv * inv * p1.x + 2 * inv * t * ctrl.x + t * t * p2.x;
    const y = inv * inv * p1.y + 2 * inv * t * ctrl.y + t * t * p2.y;

    if (glowColor) {
      ctx.beginPath();
      ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = glowColor;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }

  function getActiveLinks() {
    // Build list of ICI links between the 8 chips
    const links = [];
    for (let i = 0; i < 8; i++) {
      const a = CHIPS[i];
      // +X neighbor
      if (a.x === 0) {
        links.push({ a: i, b: i + 1, axis: 'x' });
      }
      // +Y neighbor
      if (a.y === 0) {
        links.push({ a: i, b: i + 2, axis: 'y' });
      }
      // +Z neighbor
      if (a.z === 0) {
        links.push({ a: i, b: i + 4, axis: 'z' });
      }
    }
    return links;
  }

  const ICI_LINKS = getActiveLinks();

  function renderScene(w, h) {
    const minDim = Math.min(w, h);
    const scale = (minDim * 0.145) * camera.zoom;
    const cx = w * 0.5;
    const cy = state.collective === 'gpu_compare' ? h * 0.60 : h * 0.52;

    drawBackground(w, h, cx, cy, scale);

    const gen = state.gen;
    const collective = state.collective;
    const isGpuCompare = collective === 'gpu_compare';
    const isTpu7x = gen === 'tpu7x';
    const isV6e = gen === 'v6e';
    const isCongested = isTpu7x && !state.topologyAware && !isGpuCompare;
    const batchFactor = 0.65 + (state.batchSize / 128) * 0.7;

    // 1. Draw Host PCIe stubs (off-board, muted grey #9CA3AF, stays dark during collectives)
    ctx.save();
    for (let i = 0; i < CHIPS.length; i++) {
      const c = CHIPS[i];
      const pNode = projectPoint(c.wx, c.wy, c.wz, cx, cy, scale);
      const pHost = projectPoint(c.wx, c.wy - 0.52, c.wz, cx, cy, scale);
      ctx.beginPath();
      ctx.moveTo(pNode.x, pNode.y);
      ctx.lineTo(pHost.x, pHost.y);
      ctx.strokeStyle = COLORS.pcieDim;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([2, 2]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small PCIe endpoint cap
      ctx.beginPath();
      ctx.arc(pHost.x, pHost.y, 2, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.pcie;
      ctx.fill();
    }
    ctx.restore();

    // 2. Draw ICI Torus Links (under/between chips)
    ctx.save();
    for (let i = 0; i < ICI_LINKS.length; i++) {
      const link = ICI_LINKS[i];
      const ca = CHIPS[link.a];
      const cb = CHIPS[link.b];
      const pa = projectPoint(ca.wx, ca.wy, ca.wz, cx, cy, scale);
      const pb = projectPoint(cb.wx, cb.wy, cb.wz, cx, cy, scale);

      const missingZ = isV6e && link.axis === 'z';

      if (isGpuCompare) {
        // Ghosted direct torus links for comparison
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.14)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      if (missingZ) {
        // v6e missing Z-axis: dashed muted red/grey line showing absent direct link
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = 'rgba(156, 163, 175, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      // Active ICI link
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.5 + i);
      if (isCongested) {
        // Saturated / congested ICI when TPU7x Topology-Aware Sharding is OFF
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = COLORS.iciCongestGlow;
        ctx.lineWidth = 7 + pulse * 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = pulse > 0.5 ? COLORS.iciCongest : COLORS.d2d;
        ctx.lineWidth = 3.2;
        ctx.stroke();
      } else {
        // Normal 3D ICI cobalt blue (#2563EB)
        // Width scaled by bandwidth: 200 GB/s per link
        const bwScale = isTpu7x && state.topologyAware ? 2.2 : 2.8;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = isTpu7x && state.topologyAware ? 'rgba(37, 99, 235, 0.78)' : COLORS.ici;
        ctx.lineWidth = bwScale;
        ctx.stroke();
      }

      // Animate packets along active ICI links
      const speed = (isCongested ? 0.42 : 0.85) * batchFactor;
      const numPackets = isCongested ? 3 : 2;
      const pktColor = isCongested ? COLORS.iciCongest : COLORS.ici;
      const pktGlow = isCongested ? COLORS.iciCongestGlow : 'rgba(37, 99, 235, 0.22)';

      for (let p = 0; p < numPackets; p++) {
        const phase = (animTime * speed + i * 0.19 + p / numPackets) % 1;
        if (collective === 'allreduce') {
          // Bidirectional ring all-reduce (reduce-scatter + all-gather phases)
          const t = p % 2 === 0 ? phase : 1 - phase;
          drawPacket(pa, pb, t, pktColor, isCongested ? 3.5 : 3, pktGlow);
        } else {
          // All-gather: outward wave from root / sequential ring broadcast
          drawPacket(pa, pb, phase, pktColor, 3, pktGlow);
        }
      }
    }

    // On v6e, show extra perimeter detour packets around XY rings to cross missing Z-axis
    if (isV6e && !isGpuCompare) {
      for (let r = 0; r < V6E_PERIMETER_PATHS.length; r++) {
        const ring = V6E_PERIMETER_PATHS[r];
        const segCount = ring.length - 1;
        const speed = 0.55 * batchFactor;
        for (let p = 0; p < 2; p++) {
          const progress = ((animTime * speed + r * 0.5 + p * 0.5) % 1) * segCount;
          const segIdx = Math.floor(progress);
          const localT = progress - segIdx;
          const ca = CHIPS[ring[segIdx]];
          const cb = CHIPS[ring[segIdx + 1]];
          const pa = projectPoint(ca.wx, ca.wy + 0.08, ca.wz, cx, cy, scale);
          const pb = projectPoint(cb.wx, cb.wy + 0.08, cb.wz, cx, cy, scale);
          drawPacket(pa, pb, localT, '#D97706', 3.2, 'rgba(217, 119, 6, 0.25)');
        }
      }
    }
    ctx.restore();

    // 3. If gpu_compare mode, draw Leaf-Spine Switch Fabric above the 8 nodes
    let switchNodes = null;
    if (isGpuCompare) {
      const spinePos = { wx: 0, wy: 2.95, wz: 0 };
      const leafPos = [
        { wx: -1.15, wy: 1.95, wz: -0.55, chips: [0, 1, 2, 3] },
        { wx: 1.15, wy: 1.95, wz: 0.55, chips: [4, 5, 6, 7] }
      ];
      const pSpine = projectPoint(spinePos.wx, spinePos.wy, spinePos.wz, cx, cy, scale);
      const pLeaves = leafPos.map((l) => projectPoint(l.wx, l.wy, l.wz, cx, cy, scale));
      switchNodes = { spinePos, leafPos, pSpine, pLeaves };

      // Draw Leaf <-> Spine links
      ctx.save();
      for (let l = 0; l < pLeaves.length; l++) {
        ctx.beginPath();
        ctx.moveTo(pLeaves[l].x, pLeaves[l].y);
        ctx.lineTo(pSpine.x, pSpine.y);
        ctx.strokeStyle = COLORS.switchLink;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Draw Node <-> Leaf links & multi-hop packets
      for (let l = 0; l < leafPos.length; l++) {
        const leaf = leafPos[l];
        const pLeaf = pLeaves[l];
        for (let k = 0; k < leaf.chips.length; k++) {
          const c = CHIPS[leaf.chips[k]];
          const pChip = projectPoint(c.wx, c.wy + 0.2, c.wz, cx, cy, scale);
          ctx.beginPath();
          ctx.moveTo(pChip.x, pChip.y);
          ctx.lineTo(pLeaf.x, pLeaf.y);
          ctx.strokeStyle = 'rgba(113, 113, 122, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Animate multi-hop switch packets: Chip -> Leaf -> Spine -> Leaf -> Chip
      const hopRoutes = [
        [CHIPS[0], leafPos[0], spinePos, leafPos[1], CHIPS[7]],
        [CHIPS[5], leafPos[1], spinePos, leafPos[0], CHIPS[2]]
      ];
      for (let r = 0; r < hopRoutes.length; r++) {
        const route = hopRoutes[r];
        const totalSegs = route.length - 1;
        const speed = 0.34 * batchFactor; // Slower due to multi-hop switch latency
        const progress = ((animTime * speed + r * 0.5) % 1) * totalSegs;
        const seg = Math.floor(progress);
        const t = progress - seg;
        const a = route[seg];
        const b = route[seg + 1];
        const pa = projectPoint(a.wx, a.wy, a.wz, cx, cy, scale);
        const pb = projectPoint(b.wx, b.wy, b.wz, cx, cy, scale);
        drawPacket(pa, pb, t, COLORS.d2d, 3.6, COLORS.d2dGlow);
      }
      ctx.restore();
    }

    // 4. Sort and render the 8 Chips (or 16 Chiplets on TPU7x) back-to-front
    hitTargets = [];
    const renderQueue = [];

    for (let i = 0; i < CHIPS.length; i++) {
      const chip = CHIPS[i];
      if (isTpu7x) {
        const p0 = getChipletWorldPos(chip, 0);
        const p1 = getChipletWorldPos(chip, 1);
        const proj0 = projectPoint(p0.wx, p0.wy, p0.wz, cx, cy, scale);
        const proj1 = projectPoint(p1.wx, p1.wy, p1.wz, cx, cy, scale);
        const avgDepth = (proj0.depth + proj1.depth) * 0.5;
        renderQueue.push({ type: 'tpu7x_pkg', chip, p0, p1, proj0, proj1, depth: avgDepth });
      } else {
        const proj = projectPoint(chip.wx, chip.wy, chip.wz, cx, cy, scale);
        renderQueue.push({ type: 'single_chip', chip, proj, depth: proj.depth });
      }
    }

    renderQueue.sort((a, b) => a.depth - b.depth);

    for (let i = 0; i < renderQueue.length; i++) {
      const item = renderQueue[i];
      const chip = item.chip;

      if (item.type === 'tpu7x_pkg') {
        // Draw subtle package substrate outline under the 2 chiplets
        const pkgStyle = {
          top: 'rgba(255,255,255,0.45)',
          bottom: 'rgba(229,228,222,0.45)',
          left: 'rgba(242,242,238,0.45)',
          right: 'rgba(229,228,222,0.45)',
          front: 'rgba(242,242,238,0.45)',
          back: 'rgba(229,228,222,0.45)',
          stroke: COLORS.border,
          lineWidth: 1
        };
        drawIsoBox(cx, cy, scale, chip.wx, chip.wy - 0.16, chip.wz, 0.46, 0.04, 0.30, pkgStyle);

        // Order the two chiplets back-to-front
        const chiplets = item.proj0.depth <= item.proj1.depth ? [0, 1] : [1, 0];

        // Draw first chiplet
        drawSingleChiplet(chip, chiplets[0], chiplets[0] === 0 ? item.p0 : item.p1, cx, cy, scale);

        // Draw ultra-wide D2D Superhighway between chiplet 0 and chiplet 1
        const d2dActive = state.topologyAware && !isGpuCompare;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(item.proj0.x, item.proj0.y);
        ctx.lineTo(item.proj1.x, item.proj1.y);
        if (d2dActive) {
          ctx.strokeStyle = COLORS.d2dGlow;
          ctx.lineWidth = 10;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(item.proj0.x, item.proj0.y);
          ctx.lineTo(item.proj1.x, item.proj1.y);
          ctx.strokeStyle = COLORS.d2d;
          ctx.lineWidth = 4.5;
          ctx.stroke();

          // High-velocity D2D packets
          const d2dSpeed = 2.1 * batchFactor;
          const t1 = (animTime * d2dSpeed + chip.chipIndex * 0.13) % 1;
          const t2 = 1 - t1;
          drawPacket(item.proj0, item.proj1, t1, '#FFFFFF', 2.4, COLORS.d2d);
          drawPacket(item.proj0, item.proj1, t2, COLORS.d2d, 2.4, null);
        } else {
          // Underutilized D2D when naive sharding is active
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.32)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();

        // Draw second chiplet
        drawSingleChiplet(chip, chiplets[1], chiplets[1] === 0 ? item.p0 : item.p1, cx, cy, scale);
      } else {
        // Single-die chip (v6e or v5p)
        const selected = isSelected(chip.chipIndex, null);
        const hovered = hoveredNodeKey === makeNodeKey(chip.chipIndex, null);
        const box = drawIsoBox(cx, cy, scale, chip.wx, chip.wy, chip.wz, 0.30, 0.22, 0.30, {
          top: selected ? COLORS.chipSelectedTop : COLORS.chipTop,
          bottom: COLORS.chipRight,
          left: COLORS.chipLeft,
          right: COLORS.chipRight,
          front: COLORS.chipLeft,
          back: COLORS.chipRight,
          stroke: selected ? COLORS.chipSelectedBorder : hovered ? COLORS.ici : COLORS.ink,
          lineWidth: selected ? 2 : hovered ? 1.5 : 1
        });

        // Label
        ctx.save();
        ctx.font = `600 10px ${MONO_FONT}`;
        ctx.fillStyle = selected ? COLORS.chipSelectedBorder : COLORS.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`C${chip.chipIndex}`, box.center.x, box.center.y - 2);
        ctx.restore();

        hitTargets.push({
          chipIndex: chip.chipIndex,
          chiplet: null,
          x: chip.x,
          y: chip.y,
          z: chip.z,
          minX: box.minX,
          minY: box.minY,
          maxX: box.maxX,
          maxY: box.maxY,
          depth: item.depth
        });
      }
    }

    // 5. Render Switch Boxes on top in gpu_compare mode
    if (isGpuCompare && switchNodes) {
      const swStyle = {
        top: '#3F3F46',
        bottom: '#18181B',
        left: '#27272A',
        right: '#18181B',
        front: '#27272A',
        back: '#18181B',
        stroke: COLORS.ink,
        lineWidth: 1
      };
      for (let l = 0; l < switchNodes.leafPos.length; l++) {
        const lp = switchNodes.leafPos[l];
        const b = drawIsoBox(cx, cy, scale, lp.wx, lp.wy, lp.wz, 0.38, 0.12, 0.24, swStyle);
        ctx.save();
        ctx.font = `600 9px ${MONO_FONT}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`LEAF ${l}`, b.center.x, b.center.y);
        ctx.restore();
      }
      const sp = switchNodes.spinePos;
      const sb = drawIsoBox(cx, cy, scale, sp.wx, sp.wy, sp.wz, 0.52, 0.14, 0.26, swStyle);
      ctx.save();
      ctx.font = `600 9px ${MONO_FONT}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SPINE SWITCH', sb.center.x, sb.center.y);
      ctx.restore();
    }

    // 6. Subtle Canvas Status Badge & Axis Triad
    drawStatusOverlay(w, h);
    drawAxisTriad(w, h);
  }

  function drawSingleChiplet(chip, chipletIdx, pos, cx, cy, scale) {
    const selected = isSelected(chip.chipIndex, chipletIdx);
    const hovered = hoveredNodeKey === makeNodeKey(chip.chipIndex, chipletIdx);
    const box = drawIsoBox(cx, cy, scale, pos.wx, pos.wy, pos.wz, 0.16, 0.20, 0.24, {
      top: selected ? COLORS.chipSelectedTop : COLORS.chipTop,
      bottom: COLORS.chipRight,
      left: COLORS.chipLeft,
      right: COLORS.chipRight,
      front: COLORS.chipLeft,
      back: COLORS.chipRight,
      stroke: selected ? COLORS.chipSelectedBorder : hovered ? COLORS.ici : COLORS.ink,
      lineWidth: selected ? 2 : hovered ? 1.5 : 1
    });

    const tag = chipletIdx === 0 ? 'a' : 'b';
    ctx.save();
    ctx.font = `600 9px ${MONO_FONT}`;
    ctx.fillStyle = selected ? COLORS.chipSelectedBorder : COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${chip.chipIndex}${tag}`, box.center.x, box.center.y);
    ctx.restore();

    hitTargets.push({
      chipIndex: chip.chipIndex,
      chiplet: chipletIdx,
      x: chip.x,
      y: chip.y,
      z: chip.z,
      minX: box.minX,
      minY: box.minY,
      maxX: box.maxX,
      maxY: box.maxY,
      depth: box.center.depth
    });
  }

  function drawStatusOverlay(w, h) {
    const spec = GEN_SPECS[state.gen] || GEN_SPECS.tpu7x;
    let headline = `${spec.shortName.toUpperCase()} · ${spec.topology.toUpperCase()}`;
    let subline = '';
    let badgeColor = COLORS.ink;

    if (state.collective === 'gpu_compare') {
      headline = 'GPU LEAF-SPINE COMPARISON · MULTI-HOP SWITCH FABRIC';
      subline = 'Packets traverse Node → Leaf → Spine → Leaf → Node (high tail latency vs. direct ICI)';
      badgeColor = COLORS.d2d;
    } else if (state.gen === 'v6e') {
      subline = 'Missing Z-axis ICI: Z-bound packets take extra XY perimeter hops';
      badgeColor = COLORS.d2d;
    } else if (state.gen === 'tpu7x' && !state.topologyAware) {
      subline = 'CONGESTION: Naive sharding saturates external ICI (D2D underutilized)';
      badgeColor = COLORS.iciCongest;
    } else if (state.gen === 'tpu7x' && state.topologyAware) {
      subline = 'Topology-Aware: Inner Tensor Parallelism mapped to 3.2 TB/s D2D (-50% ICI traffic)';
      badgeColor = COLORS.emerald;
    } else {
      subline = '3D Torus direct neighbor routing · Host PCIe idle during collective';
    }

    ctx.save();
    ctx.font = `600 11px ${MONO_FONT}`;
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(headline, 16, 14);

    ctx.font = `500 11px ${SANS_FONT}`;
    ctx.fillStyle = badgeColor;
    ctx.fillText(subline, 16, 31);
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 5. #node-inspector DOM Renderer
  // ---------------------------------------------------------------------------
  function renderInspector() {
    if (!inspectorEl) return;

    const spec = GEN_SPECS[state.gen] || GEN_SPECS.tpu7x;
    const sel = state.selectedNode;

    if (!sel) {
      inspectorEl.innerHTML = `
        <div class="inspector-header">
          <div class="inspector-eyebrow">NODE INSPECTOR</div>
          <h3 class="inspector-title">${spec.name}</h3>
          <p class="inspector-subtitle">${spec.dimensions}</p>
        </div>
        <div class="inspector-empty">
          <p>Click any chip${spec.dualChiplet ? ' or chiplet' : ''} in the 2×2×2 slice to inspect its coordinates, memory bandwidth, compute, and active ICI/D2D links.</p>
        </div>
        <dl class="inspector-specs">
          <div><dt>Topology</dt><dd>${spec.topology}</dd></div>
          <div><dt>ICI Bandwidth</dt><dd>${spec.iciTotalBwGBs.toLocaleString()} GB/s</dd></div>
          <div><dt>HBM / Node</dt><dd>${spec.hbmCapacity} @ ${spec.hbmBwGBs.toLocaleString()} GB/s</dd></div>
          <div><dt>Compute / Node</dt><dd>${spec.tflopsBF16}${spec.tflopsFP8 !== '—' ? ' / ' + spec.tflopsFP8 : ''}</dd></div>
        </dl>
      `;
      return;
    }

    const isTpu7x = state.gen === 'tpu7x';
    const coordStr = isTpu7x
      ? `(${sel.x}, ${sel.y}, ${sel.z}, ${sel.chiplet ?? 0})`
      : `(${sel.x}, ${sel.y}, ${sel.z})`;
    const nodeLabel = isTpu7x
      ? `Chip ${sel.chipIndex}${sel.chiplet === 1 ? 'b' : 'a'} (Chiplet ${sel.chiplet ?? 0})`
      : `Chip ${sel.chipIndex}`;

    let iciStatus = 'Active · Balanced';
    let iciColor = COLORS.ici;
    if (state.collective === 'gpu_compare') {
      iciStatus = 'Bypassed (Leaf-Spine Fabric)';
      iciColor = COLORS.inkMuted;
    } else if (isTpu7x && !state.topologyAware) {
      iciStatus = 'SATURATED (Congestion)';
      iciColor = COLORS.iciCongest;
    } else if (isTpu7x && state.topologyAware) {
      iciStatus = 'Active · 50% Offloaded to D2D';
      iciColor = COLORS.emerald;
    } else if (state.gen === 'v6e') {
      iciStatus = 'Active · XY Perimeter Detour';
      iciColor = COLORS.d2d;
    }

    const d2dRow = isTpu7x
      ? `<div><dt>D2D Link</dt><dd style="color:${state.topologyAware ? COLORS.d2d : COLORS.inkMuted};font-weight:600;">${
          state.topologyAware ? '3,200 GB/s (Inner TP Active)' : 'Idle / Underutilized'
        }</dd></div>`
      : '';

    inspectorEl.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-eyebrow">SELECTED ${isTpu7x ? 'CHIPLET' : 'CHIP'}</div>
        <h3 class="inspector-title">${nodeLabel}</h3>
        <p class="inspector-subtitle">Coords: <code>${coordStr}</code> · ${spec.shortName}</p>
      </div>
      <dl class="inspector-specs">
        <div><dt>TensorCores</dt><dd>${isTpu7x ? '1 per chiplet (2 / pkg)' : spec.tensorCores + ' / chip'}</dd></div>
        <div><dt>HBM</dt><dd>${spec.hbmCapacity} @ ${spec.hbmBwGBs.toLocaleString()} GB/s</dd></div>
        <div><dt>Compute</dt><dd>${spec.tflopsBF16}${spec.tflopsFP8 !== '—' ? '<br>' + spec.tflopsFP8 : ''}</dd></div>
        <div><dt>ICI Links</dt><dd>${spec.iciLinksPerChip} × ${spec.iciLinkBwGBs} GB/s (${spec.iciTotalBwGBs.toLocaleString()} GB/s)</dd></div>
        ${d2dRow}
        <div><dt>ICI State</dt><dd style="color:${iciColor};font-weight:600;">${iciStatus}</dd></div>
        <div><dt>Host PCIe</dt><dd style="color:${COLORS.pcie};">Dark / Idle during collective</dd></div>
      </dl>
      <p class="inspector-note">${spec.notes}</p>
    `;
  }

  // ---------------------------------------------------------------------------
  // 6. Input Handling & ResizeObserver
  // ---------------------------------------------------------------------------
  function setupEvents() {
    if (!canvas) return;

    canvas.addEventListener('pointerdown', (e) => {
      camera.isDragging = true;
      camera.dragMoved = false;
      camera.lastX = e.clientX;
      camera.lastY = e.clientY;
      camera.downX = e.clientX;
      camera.downY = e.clientY;
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (camera.isDragging) {
        const dx = e.clientX - camera.lastX;
        const dy = e.clientY - camera.lastY;
        if (Math.hypot(e.clientX - camera.downX, e.clientY - camera.downY) > 4) {
          camera.dragMoved = true;
        }
        camera.yaw += dx * 0.008;
        camera.pitch = Math.max(-1.15, Math.min(1.25, camera.pitch + dy * 0.008));
        camera.lastX = e.clientX;
        camera.lastY = e.clientY;
        return;
      }

      // Hover hit-test
      const hit = hitTest(mx, my);
      const nextKey = hit ? makeNodeKey(hit.chipIndex, hit.chiplet) : null;
      if (nextKey !== hoveredNodeKey) {
        hoveredNodeKey = nextKey;
        canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (camera.isDragging && !camera.dragMoved) {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const hit = hitTest(mx, my);
        if (hit) {
          setState({
            selectedNode: {
              chipIndex: hit.chipIndex,
              chiplet: hit.chiplet,
              x: hit.x,
              y: hit.y,
              z: hit.z
            }
          });
        } else {
          setState({ selectedNode: null });
        }
      }
      camera.isDragging = false;
    });

    canvas.addEventListener('pointercancel', () => {
      camera.isDragging = false;
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.94 : 1.06;
        camera.zoom = Math.max(0.6, Math.min(2.0, camera.zoom * factor));
      },
      { passive: false }
    );

    canvas.addEventListener('dblclick', () => {
      camera.yaw = -0.64;
      camera.pitch = 0.46;
      camera.zoom = 1.0;
    });
  }

  function hitTest(mx, my) {
    // Search front-most (highest depth) first
    let best = null;
    for (let i = 0; i < hitTargets.length; i++) {
      const t = hitTargets[i];
      if (mx >= t.minX && mx <= t.maxX && my >= t.minY && my <= t.maxY) {
        if (!best || t.depth > best.depth) {
          best = t;
        }
      }
    }
    return best;
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(300, Math.floor(rect.width || canvas.clientWidth || 720));
    const nextH = Math.max(320, Math.floor(rect.height || canvas.clientHeight || 480));
    dpr = window.devicePixelRatio || 1;
    width = nextW;
    height = nextH;
    canvas.width = Math.round(nextW * dpr);
    canvas.height = Math.round(nextH * dpr);
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function tick(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    if (state.playing) {
      animTime += dt;
      cycleAccumulator += dt;
      if (cycleAccumulator >= 0.16) {
        cycleAccumulator = 0;
        stepCycle(1);
      }
    }

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderScene(width, height);
    }

    rafId = window.requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------------------
  // 7. Auto-Init on DOMContentLoaded
  // ---------------------------------------------------------------------------
  function init() {
    canvas = document.getElementById('tpu-canvas');
    inspectorEl = document.getElementById('node-inspector');

    if (!canvas) return;
    ctx = canvas.getContext('2d');
    canvas.style.cursor = 'grab';

    resizeCanvas();
    setupEvents();
    renderInspector();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    subscribe((next, prev) => {
      if (
        !prev ||
        next.gen !== prev.gen ||
        next.collective !== prev.collective ||
        next.topologyAware !== prev.topologyAware ||
        next.selectedNode !== prev.selectedNode
      ) {
        renderInspector();
      }
    });

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    rafId = window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
