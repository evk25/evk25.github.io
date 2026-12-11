/**
 * Groq LPU — Slide Graphics Studio & Export Engine
 * Zero-dependency ES6+ module for Evan Kaba's Groq LPU presentation.
 *
 * Responsibilities:
 *   1. Export live interactive panels (00 Architecture, 01 Compiler, 02 LPU Die/Rack)
 *      as slide-ready 16:9 SVG / Hi-Res PNG (2x 1920x1080 or 3x 2880x1620).
 *   2. Generate & render 8 publication-grade 16:9 vector SVG slide graphics covering
 *      all presentation topics beyond Panels 00-02, with per-card and batch export.
 *
 * Exposes on `window.GroqLPU`:
 *   - SLIDE_GRAPHICS
 *   - exportSlideGraphic(id, format, options)
 *   - exportLivePanel(panelKey, format, options)
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Design Tokens (Aligned with /v3.css — Pure #FFFFFF Ground & #282828 Ink)
  // ---------------------------------------------------------------------------
  const C = {
    MEM: '#1D5FD6',
    MEM_BG: '#F2F6FE',
    MXM: '#0F8A5F',
    MXM_BG: '#EFF9F5',
    VXM: '#C87A0A',
    VXM_BG: '#FEF8EE',
    SXM: '#7B3FE4',
    SXM_BG: '#F6F2FE',
    ICU: '#D63B2F',
    ICU_BG: '#FDF2F1',
    ink: '#282828',
    muted: '#595959',
    subtle: '#767676',
    hairline: '#D8D8D8',
    hairlineSoft: '#EAEAEA',
    paper: '#F7F7F5',
    panelAlt: '#FFFFFF',
    white: '#FFFFFF',
  };

  const BG_MAP = {
    white: '#FFFFFF',
    paper: '#F7F7F5',
    transparent: null,
  };

  const SLIDE_W = 960;
  const SLIDE_H = 540;

  const FONT_MONO = 'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, monospace';
  const FONT_SANS = '"Helvetica Neue", Helvetica, Arial, -apple-system, BlinkMacSystemFont, sans-serif';

  // ---------------------------------------------------------------------------
  // 2. Shared SVG Framing & XML Helpers
  // ---------------------------------------------------------------------------
  function escXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgStyles() {
    return `
      .f-sans { font-family: ${FONT_SANS}; }
      .f-mono { font-family: ${FONT_MONO}; }
      .title { font-family: ${FONT_SANS}; font-size: 18px; font-weight: 700; fill: ${C.ink}; letter-spacing: -0.015em; }
      .sub { font-family: ${FONT_SANS}; font-size: 11.5px; font-weight: 400; fill: ${C.muted}; }
      .tag { font-family: ${FONT_MONO}; font-size: 10px; font-weight: 700; letter-spacing: 0.06em; }
      .sec-head { font-family: ${FONT_MONO}; font-size: 10.5px; font-weight: 700; fill: ${C.ink}; letter-spacing: 0.05em; }
      .lbl { font-family: ${FONT_SANS}; font-size: 11px; font-weight: 600; fill: ${C.ink}; }
      .lbl-sm { font-family: ${FONT_SANS}; font-size: 10px; font-weight: 500; fill: ${C.muted}; }
      .mono { font-family: ${FONT_MONO}; font-size: 10px; fill: ${C.ink}; }
      .mono-sm { font-family: ${FONT_MONO}; font-size: 9px; fill: ${C.muted}; }
      .mono-bold { font-family: ${FONT_MONO}; font-size: 10.5px; font-weight: 700; fill: ${C.ink}; }
      .num-lg { font-family: ${FONT_MONO}; font-size: 18px; font-weight: 700; fill: ${C.ink}; }
      .foot { font-family: ${FONT_MONO}; font-size: 9px; fill: ${C.subtle}; letter-spacing: 0.03em; }
    `;
  }

  function wrapSlideSvg({ badge, title, footerLeft, footerRight, bgHex, body, defs = '' }) {
    const bgRect = bgHex
      ? `<rect x="0" y="0" width="${SLIDE_W}" height="${SLIDE_H}" fill="${bgHex}" />`
      : '';
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}" width="${SLIDE_W}" height="${SLIDE_H}" role="img" aria-label="${escXml(title)}">`,
      `  <defs>`,
      `    <style>${svgStyles()}</style>`,
      `    <marker id="arr-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.ink}" /></marker>`,
      `    <marker id="arr-mem" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.MEM}" /></marker>`,
      `    <marker id="arr-mxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.MXM}" /></marker>`,
      `    <marker id="arr-vxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.VXM}" /></marker>`,
      `    <marker id="arr-sxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.SXM}" /></marker>`,
      `    <marker id="arr-icu" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${C.ICU}" /></marker>`,
      `    ${defs}`,
      `  </defs>`,
      `  ${bgRect}`,
      `  <!-- Minimal Editorial Header -->`,
      `  <text x="36" y="40" class="title">${escXml(title)}</text>`,
      badge
        ? `  <text x="924" y="39" text-anchor="end" class="tag" fill="${C.muted}">${escXml(badge)}</text>`
        : '',
      `  <line x1="36" y1="56" x2="924" y2="56" stroke="${C.ink}" stroke-width="1.5" />`,
      `  <!-- Slide Content -->`,
      body,
      `  <!-- Footer Band -->`,
      `  <line x1="36" y1="504" x2="924" y2="504" stroke="${C.hairline}" stroke-width="1" />`,
      `  <text x="36" y="521" class="foot">${escXml(footerLeft)}</text>`,
      `  <text x="924" y="521" text-anchor="end" class="foot">${escXml(footerRight)}</text>`,
      `</svg>`,
    ].join('\n');
  }

  // ---------------------------------------------------------------------------
  // 3. The 8 Publication-Grade 16:9 Slide Graphics
  // ---------------------------------------------------------------------------

  // Graphic 1: Slides 3 & 5 — Motivation & Tiled GPU vs. Inverted LPU Core
  function renderSlide0305(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- LEFT COLUMN: Dennard Scaling + Silicon Area Allocation -->
    <!-- Top Left: Dennard Scaling Breakdown -->
    <rect x="36" y="72" width="406" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="50" y="92" class="sec-head">01 · DENNARD SCALING BREAKDOWN (~2006)</text>
    <text x="428" y="92" text-anchor="end" class="mono-sm">FIXED POWER ENVELOPE</text>
    <line x1="50" y1="100" x2="428" y2="100" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Chart Axes -->
    <line x1="76" y1="242" x2="416" y2="242" stroke="${C.ink}" stroke-width="1" />
    <line x1="76" y1="116" x2="76" y2="242" stroke="${C.ink}" stroke-width="1" />
    <!-- Gridlines -->
    <line x1="76" y1="146" x2="416" y2="146" stroke="${C.hairlineSoft}" stroke-width="1" stroke-dasharray="3 3" />
    <line x1="76" y1="178" x2="416" y2="178" stroke="${C.hairlineSoft}" stroke-width="1" stroke-dasharray="3 3" />
    <line x1="76" y1="210" x2="416" y2="210" stroke="${C.hairlineSoft}" stroke-width="1" stroke-dasharray="3 3" />
    <!-- X-axis ticks -->
    <text x="86" y="256" class="mono-sm">1990</text>
    <text x="160" y="256" class="mono-sm">2000</text>
    <text x="220" y="256" class="mono-sm" fill="${C.ICU}" font-weight="700">2006</text>
    <text x="298" y="256" class="mono-sm">2016</text>
    <text x="382" y="256" class="mono-sm">2026</text>
    <text x="68" y="122" text-anchor="end" class="mono-sm">HIGH</text>
    <text x="68" y="242" text-anchor="end" class="mono-sm">LOW</text>

    <!-- 2006 Dennard Wall Marker -->
    <line x1="234" y1="114" x2="234" y2="242" stroke="${C.ICU}" stroke-width="1.25" stroke-dasharray="4 3" />
    <rect x="240" y="114" width="166" height="17" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="0.8" />
    <text x="323" y="125.5" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">DENNARD WALL → SPECIALIZE</text>

    <!-- Transistors Curve (keeps climbing) -->
    <polyline points="82,232 140,214 195,192 234,174 300,148 360,132 412,118" fill="none" stroke="${C.MEM}" stroke-width="2.2" />
    <text x="348" y="146" class="mono-sm" fill="${C.MEM}" font-weight="700">Transistors</text>

    <!-- Clock Freq / Perf-per-Watt Curve (flattens after 2006) -->
    <polyline points="82,235 140,218 195,190 234,172 300,170 360,169 412,168" fill="none" stroke="${C.ICU}" stroke-width="2.2" />
    <text x="334" y="184" class="mono-sm" fill="${C.ICU}" font-weight="700">Clock / Single-Thread</text>

    <!-- Power Density plateau -->
    <polyline points="82,226 150,215 234,198 310,196 412,195" fill="none" stroke="${C.VXM}" stroke-width="1.6" stroke-dasharray="5 3" />
    <text x="330" y="211" class="mono-sm" fill="${C.VXM}" font-weight="700">Power Budget Cap</text>

    <!-- Bottom Left: Silicon Area Allocation -->
    <rect x="36" y="286" width="406" height="204" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="50" y="306" class="sec-head">02 · SILICON DIE AREA ALLOCATION</text>
    <text x="428" y="306" text-anchor="end" class="mono-sm">COMPUTE + SRAM VS. OVERHEAD</text>
    <line x1="50" y1="314" x2="428" y2="314" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- GPU Bar -->
    <text x="50" y="335" class="mono-bold">GPU DIE (GENERAL-PURPOSE SIMT)</text>
    <rect x="50" y="343" width="84" height="26" fill="${C.ICU}" fill-opacity="0.85" />
    <rect x="134" y="343" width="114" height="26" fill="${C.muted}" fill-opacity="0.78" />
    <rect x="248" y="343" width="68" height="26" fill="${C.VXM}" fill-opacity="0.82" />
    <rect x="316" y="343" width="112" height="26" fill="${C.MXM}" fill-opacity="0.85" />
    <text x="92" y="359" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">CTRL 22%</text>
    <text x="191" y="359" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">CACHES 30%</text>
    <text x="282" y="359" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">HBM 18%</text>
    <text x="372" y="359" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">ALUs 30%</text>

    <!-- LPU Bar -->
    <text x="50" y="394" class="mono-bold">GROQ LPU DIE (COMPILER-FIRST TSP)</text>
    <rect x="50" y="402" width="24" height="26" fill="${C.ICU}" fill-opacity="0.85" />
    <rect x="74" y="402" width="166" height="26" fill="${C.MEM}" fill-opacity="0.88" />
    <rect x="240" y="402" width="188" height="26" fill="${C.MXM}" fill-opacity="0.88" />
    <text x="62" y="418" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">6%</text>
    <text x="157" y="418" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">ON-CHIP SRAM 44%</text>
    <text x="334" y="418" text-anchor="middle" class="mono-sm" fill="${C.white}" font-weight="700">ARITHMETIC (MXM/VXM/SXM) 50%</text>

    <!-- Area Legend -->
    <rect x="50" y="446" width="10" height="10" fill="${C.ICU}" />
    <text x="65" y="454.5" class="lbl-sm">Warp Schedulers / ICU</text>
    <rect x="190" y="446" width="10" height="10" fill="${C.muted}" />
    <text x="205" y="454.5" class="lbl-sm">L1/L2 Caches &amp; Tags</text>
    <rect x="320" y="446" width="10" height="10" fill="${C.VXM}" />
    <text x="335" y="454.5" class="lbl-sm">HBM PHY / NoC</text>

    <rect x="50" y="466" width="10" height="10" fill="${C.MEM}" />
    <text x="65" y="474.5" class="lbl-sm">Compiler-Managed SRAM</text>
    <rect x="190" y="466" width="10" height="10" fill="${C.MXM}" />
    <text x="205" y="474.5" class="lbl-sm">Dedicated Arithmetic (94% useful)</text>

    <!-- RIGHT COLUMN: Traditional Tiled GPU vs. Inverted Monolithic LPU Core -->
    <!-- Top Right: Traditional Tiled Autonomous Cores -->
    <rect x="458" y="72" width="466" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="472" y="92" class="sec-head">03 · TRADITIONAL TILED AUTONOMOUS CORES (GPU)</text>
    <text x="910" y="92" text-anchor="end" class="mono-sm" fill="${C.ICU}">REPLICATED OVERHEAD</text>
    <line x1="472" y1="100" x2="910" y2="100" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- 4x2 Mini Cores -->
    ${[0, 1, 2, 3].map((col) =>
      [0, 1].map((row) => {
        const x = 476 + col * 108;
        const y = 110 + row * 60;
        return `
        <rect x="${x}" y="${y}" width="98" height="48" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
        <rect x="${x + 4}" y="${y + 4}" width="90" height="11" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="0.7" />
        <text x="${x + 49}" y="${y + 12.2}" text-anchor="middle" class="mono-sm" fill="${C.ICU}">WARP SCHED</text>
        <rect x="${x + 4}" y="${y + 18}" width="42" height="26" fill="${surface}" stroke="${C.hairline}" stroke-width="0.7" />
        <text x="${x + 25}" y="${y + 34}" text-anchor="middle" class="mono-sm">L1/REG</text>
        <rect x="${x + 50}" y="${y + 18}" width="44" height="26" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="0.7" />
        <text x="${x + 72}" y="${y + 34}" text-anchor="middle" class="mono-sm" fill="${C.MXM}">SM ALU</text>`;
      }).join('')
    ).join('')}

    <!-- Central L2 / NoC Crossbar -->
    <rect x="476" y="232" width="422" height="22" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="687" y="246.5" text-anchor="middle" class="mono-bold" fill="${C.VXM}">DYNAMIC NoC CROSSBAR · L2 CACHE COHERENCE · EXTERNAL HBM PHYs</text>
    <text x="687" y="267" text-anchor="middle" class="lbl-sm">Every tile duplicates control logic; dynamic arbitration causes unpredictable tail latency.</text>

    <!-- Bottom Right: Inverted Monolithic LPU Core -->
    <rect x="458" y="286" width="466" height="204" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="472" y="306" class="sec-head">04 · INVERTED LPU CORE (E/W SLICES)</text>
    <text x="910" y="306" text-anchor="end" class="mono-sm" fill="${C.MXM}">0% ARBITRATION</text>
    <line x1="472" y1="314" x2="910" y2="314" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Symmetric Vertical Slices around Central ICU Spine -->
    <!-- West Half: MEM | VXM | MXM | SXM -->
    <rect x="476" y="326" width="48" height="114" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="500" y="362" text-anchor="middle" class="mono-bold" fill="${C.MEM}">MEM</text>
    <text x="500" y="375" text-anchor="middle" class="mono-sm">West</text>

    <rect x="528" y="326" width="46" height="114" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="551" y="362" text-anchor="middle" class="mono-bold" fill="${C.VXM}">VXM</text>
    <text x="551" y="375" text-anchor="middle" class="mono-sm">SIMD</text>

    <rect x="578" y="326" width="54" height="114" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="605" y="362" text-anchor="middle" class="mono-bold" fill="${C.MXM}">MXM</text>
    <text x="605" y="375" text-anchor="middle" class="mono-sm">Systolic</text>

    <rect x="636" y="326" width="34" height="114" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1" />
    <text x="653" y="362" text-anchor="middle" class="mono-bold" fill="${C.SXM}">SXM</text>

    <!-- Central ICU Spine -->
    <rect x="675" y="322" width="32" height="122" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1.3" />
    <text x="691" y="383" text-anchor="middle" class="mono-bold" fill="${C.ICU}" transform="rotate(-90 691 383)">ICU SPINE (VLIW)</text>

    <!-- East Half: SXM | MXM | VXM | MEM -->
    <rect x="712" y="326" width="34" height="114" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1" />
    <text x="729" y="362" text-anchor="middle" class="mono-bold" fill="${C.SXM}">SXM</text>

    <rect x="750" y="326" width="54" height="114" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="777" y="362" text-anchor="middle" class="mono-bold" fill="${C.MXM}">MXM</text>
    <text x="777" y="375" text-anchor="middle" class="mono-sm">Systolic</text>

    <rect x="808" y="326" width="46" height="114" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="831" y="362" text-anchor="middle" class="mono-bold" fill="${C.VXM}">VXM</text>
    <text x="831" y="375" text-anchor="middle" class="mono-sm">SIMD</text>

    <rect x="858" y="326" width="48" height="114" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="882" y="362" text-anchor="middle" class="mono-bold" fill="${C.MEM}">MEM</text>
    <text x="882" y="375" text-anchor="middle" class="mono-sm">East</text>

    <!-- Horizontal Stream Conveyor Arrows -->
    <line x1="484" y1="414" x2="898" y2="414" stroke="${C.ink}" stroke-width="1.5" marker-start="url(#arr-ink)" marker-end="url(#arr-ink)" />
    <rect x="572" y="404" width="238" height="19" fill="${C.white}" stroke="${C.ink}" stroke-width="1" />
    <text x="691" y="416.8" text-anchor="middle" class="mono-bold">32E / 32W STREAM REGS · 512 B/clk</text>

    <text x="691" y="460" text-anchor="middle" class="lbl-sm">One monolithic core: vertical functional columns + horizontal data conveyor.</text>
    <text x="691" y="476" text-anchor="middle" class="mono-sm" fill="${C.MXM}">Static VLIW waves replace all dynamic hardware schedulers.</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDES 03 & 05',
      title: 'Motivation & Tiled GPU vs. Inverted LPU Core',
      rightTag: 'SILICON EFFICIENCY',
      footerLeft: 'SOURCE: Groq Blog [1] · Abts et al., ISCA 2020 [2]',
      footerRight: '32E/32W STREAM REGS = 512 B/CLK',
      bgHex,
      body,
    });
  }

  // Graphic: Slide 4 — Programmable Assembly-Line Conveyor
  function renderSlide04(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const stations = [
      { x: 36, w: 114, cx: 93, label: 'MEM', sub: 'SRAM (W)', col: C.MEM, bg: C.MEM_BG },
      { x: 165, w: 114, cx: 222, label: 'VXM', sub: 'Vector (W)', col: C.VXM, bg: C.VXM_BG },
      { x: 294, w: 114, cx: 351, label: 'MXM', sub: 'Matrix (W)', col: C.MXM, bg: C.MXM_BG },
      { x: 423, w: 114, cx: 480, label: 'SXM', sub: 'Switch (C)', col: C.SXM, bg: C.SXM_BG },
      { x: 552, w: 114, cx: 609, label: 'MXM', sub: 'Matrix (E)', col: C.MXM, bg: C.MXM_BG },
      { x: 681, w: 114, cx: 738, label: 'VXM', sub: 'Vector (E)', col: C.VXM, bg: C.VXM_BG },
      { x: 810, w: 114, cx: 867, label: 'MEM', sub: 'SRAM (E)', col: C.MEM, bg: C.MEM_BG },
    ];

    const gaps = [157, 286, 415, 544, 673, 802];
    const chevE = (x, y) => `<polyline points="${x - 4},${y - 4} ${x + 3},${y} ${x - 4},${y + 4}" fill="none" stroke="${C.MEM}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`;
    const chevW = (x, y) => `<polyline points="${x + 4},${y - 4} ${x - 3},${y} ${x + 4},${y + 4}" fill="none" stroke="${C.VXM}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`;

    const badgeCircle = (cx, cy, num) => `
      <circle cx="${cx}" cy="${cy}" r="10" fill="${C.ink}" />
      <text x="${cx}" y="${cy + 3.5}" text-anchor="middle" class="tag" fill="${C.white}">${num}</text>`;

    const legendItems = [
      { n: '1', col: C.MEM, title: 'Left MEM Drop', l1: 'Drops data block X', l2: 'onto Eastbound track' },
      { n: '2', col: C.MXM, title: 'MXM Pull &amp; Return', l1: 'Pulls X into × W unit,', l2: 'places result back' },
      { n: '3', col: C.SXM, title: 'SXM Lane Switch', l1: 'Shifts block vertically', l2: 'between E &amp; W tracks' },
      { n: '4', col: C.VXM, title: 'VXM In-Flight Op', l1: 'Modifies block in-flight', l2: '(Act / Norm) on track' },
      { n: '5', col: C.MEM, title: 'Right MEM Catch', l1: 'Catches Y; sends return', l2: 'block on Westbound' },
    ];

    const body = `
    <!-- 7 Vertical Functional Stations -->
    ${stations.map((st) => `
      <rect x="${st.x}" y="70" width="${st.w}" height="302" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
      <rect x="${st.x}" y="70" width="${st.w}" height="4" fill="${st.col}" />
      <rect x="${st.x + 1}" y="74" width="${st.w - 2}" height="34" fill="${st.bg}" />
      <text x="${st.cx}" y="91" text-anchor="middle" class="mono-bold" fill="${st.col}">${st.label}</text>
      <text x="${st.cx}" y="103" text-anchor="middle" class="mono-sm">${st.sub}</text>
      <line x1="${st.x}" y1="108" x2="${st.x + st.w}" y2="108" stroke="${C.hairlineSoft}" stroke-width="1" />
    `).join('')}

    <!-- Upper Conveyor Track: Eastbound Stream -> -->
    <line x1="28" y1="210" x2="932" y2="210" stroke="${C.MEM}" stroke-width="2.6" />
    ${gaps.map((gx) => chevE(gx, 210)).join('')}
    <rect x="172" y="176" width="100" height="19" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
    <text x="222" y="189" text-anchor="middle" class="mono-bold" fill="${C.MEM}">Eastbound →</text>

    <!-- Lower Conveyor Track: <- Westbound Stream -->
    <line x1="28" y1="304" x2="932" y2="304" stroke="${C.VXM}" stroke-width="2.6" />
    ${gaps.map((gx) => chevW(gx, 304)).join('')}
    <rect x="172" y="318" width="100" height="19" fill="${C.white}" stroke="${C.VXM}" stroke-width="1" />
    <text x="222" y="331" text-anchor="middle" class="mono-bold" fill="${C.VXM}">← Westbound</text>

    <!-- (1) Left MEM: Drops data block X down onto upper Eastbound conveyor -->
    <rect x="65" y="122" width="56" height="26" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1.3" />
    <text x="93" y="139" text-anchor="middle" class="mono-bold" fill="${C.MEM}">Block X</text>
    <line x1="93" y1="148" x2="93" y2="196" stroke="${C.MEM}" stroke-width="1.8" marker-end="url(#arr-mem)" />
    <rect x="81" y="201" width="24" height="18" fill="${C.MEM}" />
    <text x="93" y="213.5" text-anchor="middle" class="tag" fill="${C.white}">X</text>
    ${badgeCircle(55, 135, '1')}

    <!-- (2) First MXM: Pulls block off Eastbound into multiply unit, places result back -->
    <rect x="313" y="122" width="76" height="32" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1.3" />
    <text x="351" y="136" text-anchor="middle" class="mono-bold" fill="${C.MXM}">MXM × W</text>
    <text x="351" y="148" text-anchor="middle" class="mono-sm">Dot-Product</text>
    <!-- Pull up from conveyor -->
    <line x1="330" y1="204" x2="330" y2="160" stroke="${C.MXM}" stroke-width="1.7" marker-end="url(#arr-mxm)" />
    <!-- Place result back onto conveyor -->
    <line x1="372" y1="154" x2="372" y2="198" stroke="${C.MXM}" stroke-width="1.7" marker-end="url(#arr-mxm)" />
    <rect x="358" y="201" width="32" height="18" fill="${C.MXM}" />
    <text x="374" y="213.5" text-anchor="middle" class="tag" fill="${C.white}">X·W</text>
    ${badgeCircle(308, 136, '2')}

    <!-- (3) Center SXM: Lane-switcher shifting block vertically between E & W tracks -->
    <path d="M 456 210 C 480 210, 480 304, 504 304" fill="none" stroke="${C.SXM}" stroke-width="2.4" marker-end="url(#arr-sxm)" />
    <line x1="480" y1="216" x2="480" y2="296" stroke="${C.SXM}" stroke-width="1.2" stroke-dasharray="3 3" />
    <rect x="454" y="245" width="52" height="24" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1.3" />
    <text x="480" y="260.5" text-anchor="middle" class="mono-bold" fill="${C.SXM}">SWITCH</text>
    ${badgeCircle(441, 257, '3')}

    <!-- (4) Right VXM: Modifies block in-flight along the Eastbound track -->
    <rect x="694" y="191" width="88" height="38" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1.4" />
    <text x="738" y="207" text-anchor="middle" class="mono-bold" fill="${C.VXM}">Act / Norm</text>
    <text x="738" y="220" text-anchor="middle" class="mono-sm">In-Flight Op</text>
    ${badgeCircle(700, 177, '4')}

    <!-- (5) Right MEM: Catches finished block Y off Eastbound; return block goes left on Westbound -->
    <line x1="867" y1="204" x2="867" y2="154" stroke="${C.MEM}" stroke-width="1.8" marker-end="url(#arr-mem)" />
    <rect x="839" y="122" width="56" height="26" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1.3" />
    <text x="867" y="139" text-anchor="middle" class="mono-bold" fill="${C.MEM}">Catch Y</text>
    ${badgeCircle(829, 135, '5')}

    <!-- Return block traveling left along lower Westbound conveyor -->
    <line x1="867" y1="304" x2="867" y2="338" stroke="${C.VXM}" stroke-width="1.5" stroke-dasharray="3 2" />
    <rect x="834" y="338" width="66" height="22" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1.1" />
    <text x="867" y="352" text-anchor="middle" class="mono-bold" fill="${C.VXM}">Return ←</text>
    <rect x="585" y="294" width="48" height="20" fill="${C.VXM}" />
    <text x="609" y="307.5" text-anchor="middle" class="tag" fill="${C.white}">← RET</text>

    <!-- Bottom Numbered Legend Strip (5 Stations) -->
    ${legendItems.map((it, idx) => {
      const lx = 36 + idx * 179.5;
      return `
      <rect x="${lx}" y="388" width="170" height="100" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
      <rect x="${lx}" y="388" width="170" height="3" fill="${it.col}" />
      <circle cx="${lx + 18}" cy="410" r="9.5" fill="${C.ink}" />
      <text x="${lx + 18}" y="413.5" text-anchor="middle" class="tag" fill="${C.white}">${it.n}</text>
      <text x="${lx + 34}" y="413.5" class="lbl">${it.title}</text>
      <line x1="${lx + 10}" y1="427" x2="${lx + 160}" y2="427" stroke="${C.hairlineSoft}" stroke-width="1" />
      <text x="${lx + 12}" y="448" class="lbl-sm">${it.l1}</text>
      <text x="${lx + 12}" y="465" class="lbl-sm">${it.l2}</text>`;
    }).join('')}
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 04',
      title: 'Programmable Assembly-Line Conveyor',
      footerLeft: 'SOURCE: Groq Blog [1] · Abts et al., ISCA 2020 [2]',
      footerRight: '7 FUNCTIONAL STATIONS · ZERO DYNAMIC ARBITRATION',
      bgHex,
      body,
    });
  }

  // Graphic 2 (9th added): Slides 5 & 12 — East MEM ↔ West MEM Streaming & ICU Communication
  function renderSlide0512(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const cols = [
      { x: 52, w: 104, cx: 104, label: 'WEST MEM', sub: 'SRAM 0–1', col: C.MEM, bg: C.MEM_BG },
      { x: 162, w: 96, cx: 210, label: 'W-VXM', sub: 'SIMD 2–3', col: C.VXM, bg: C.VXM_BG },
      { x: 264, w: 116, cx: 322, label: 'W-MXM', sub: 'Systolic 4–7', col: C.MXM, bg: C.MXM_BG },
      { x: 386, w: 188, cx: 480, label: 'CENTER SXM / ICU SPINE', sub: 'Permute · U-Turn · Sync', col: C.SXM, bg: C.SXM_BG },
      { x: 580, w: 116, cx: 638, label: 'E-MXM', sub: 'Systolic 12–15', col: C.MXM, bg: C.MXM_BG },
      { x: 702, w: 96, cx: 750, label: 'E-VXM', sub: 'SIMD 16–17', col: C.VXM, bg: C.VXM_BG },
      { x: 804, w: 104, cx: 856, label: 'EAST MEM', sub: 'SRAM 18–19', col: C.MEM, bg: C.MEM_BG },
    ];

    const timelineStages = [
      { x: 502, w: 74, t: 'T=0', name: 'E-MEM', op: 'Read S20', icu: 'ICU -1', col: C.MEM, bg: C.MEM_BG },
      { x: 584, w: 78, t: 'T=3', name: 'E-MXM/VXM', op: 'Compute', icu: 'ICU +2', col: C.MXM, bg: C.MXM_BG },
      { x: 670, w: 78, t: 'T=6', name: 'SXM+SYNC', op: 'Permute', icu: 'SYNC', col: C.SXM, bg: C.SXM_BG },
      { x: 756, w: 78, t: 'T=9', name: 'W-MXM/VXM', op: 'Fuse Op', icu: 'ICU +8', col: C.VXM, bg: C.VXM_BG },
      { x: 842, w: 68, t: 'T=12', name: 'W-MEM', op: 'Commit', icu: 'ICU +11', col: C.MEM, bg: C.MEM_BG },
    ];

    const body = `
    <!-- TOP SECTION: East MEM <-> West MEM Conveyor & Orthogonal ICU Dispatch -->
    <rect x="36" y="68" width="888" height="228" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="50" y="86" class="sec-head">01 · EAST MEM ↔ WEST MEM CONVEYOR &amp; ORTHOGONAL ICU DISPATCH</text>
    <text x="910" y="86" text-anchor="end" class="mono-sm" fill="${C.ICU}">T = T₀ + Δ_HOPS · ZERO READY/VALID</text>
    <line x1="50" y1="93" x2="910" y2="93" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- North ICU Dispatch Strip -->
    <rect x="52" y="100" width="856" height="20" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="480" y="113.5" text-anchor="middle" class="mono-bold" fill="${C.ICU}">NORTH ICU · PER-SLICE STATIC VLIW QUEUES (↓ ORTHOGONAL INSTRUCTION WAVE)</text>

    <!-- 7 Horizontal Cross-Section Columns -->
    ${cols.map((col) => `
      <rect x="${col.x}" y="126" width="${col.w}" height="134" fill="${col.bg}" stroke="${col.col}" stroke-width="1" />
      <text x="${col.cx}" y="142" text-anchor="middle" class="mono-bold" fill="${col.col}">${col.label}</text>
      <text x="${col.cx}" y="154" text-anchor="middle" class="mono-sm">${col.sub}</text>
    `).join('')}

    <!-- Central Vertical ICU Spine Accent inside Center SXM -->
    <rect x="473" y="159" width="14" height="96" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="0.9" stroke-dasharray="3 2" />

    <!-- Vertical Coral-Red Orthogonal ICU Instruction Waves -->
    ${cols.map((col) => `
      <line x1="${col.cx}" y1="120" x2="${col.cx}" y2="264" stroke="${C.ICU}" stroke-width="1.2" stroke-dasharray="4 3" />
    `).join('')}

    <!-- Westbound Data Stream: East MEM -> West MEM (S20 <-) -->
    <line x1="856" y1="184" x2="112" y2="184" stroke="${C.MEM}" stroke-width="2.2" marker-end="url(#arr-mem)" />
    <rect x="548" y="173" width="248" height="21" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
    <text x="672" y="186.8" text-anchor="middle" class="mono-bold" fill="${C.MEM}">S20 ← EAST→WEST · 512 B/clk · 1 clk/hop</text>

    <!-- Optional SXM Permute / U-Turn Badge -->
    <rect x="404" y="162" width="152" height="16" fill="${C.white}" stroke="${C.SXM}" stroke-width="0.9" />
    <text x="480" y="173" text-anchor="middle" class="mono-sm" fill="${C.SXM}" font-weight="700">SXM: PERMUTE / U-TURN</text>

    <!-- Parallel Eastbound Data Stream: West MEM -> East MEM (S04 ->) -->
    <line x1="104" y1="224" x2="848" y2="224" stroke="${C.MXM}" stroke-width="2.2" marker-end="url(#arr-mxm)" />
    <rect x="166" y="213" width="234" height="21" fill="${C.white}" stroke="${C.MXM}" stroke-width="1" />
    <text x="283" y="226.8" text-anchor="middle" class="mono-bold" fill="${C.MXM}">S04 → WEST→EAST · 32E/32W CONVEYOR</text>

    <!-- Crosshair Intersection Nodes (Vertical ICU Control x Horizontal Data) -->
    ${cols.map((col) => `
      <circle cx="${col.cx}" cy="184" r="4.5" fill="${C.white}" stroke="${C.ICU}" stroke-width="1.4" />
      <circle cx="${col.cx}" cy="184" r="1.6" fill="${C.ICU}" />
      <circle cx="${col.cx}" cy="224" r="4.5" fill="${C.white}" stroke="${C.ICU}" stroke-width="1.4" />
      <circle cx="${col.cx}" cy="224" r="1.6" fill="${C.ICU}" />
    `).join('')}

    <!-- Crosshair Legend Pill -->
    <rect x="408" y="240" width="144" height="15" fill="${C.white}" stroke="${C.ICU}" stroke-width="0.8" />
    <circle cx="418" cy="247.5" r="3.2" fill="${C.white}" stroke="${C.ICU}" stroke-width="1.2" />
    <circle cx="418" cy="247.5" r="1.2" fill="${C.ICU}" />
    <text x="427" y="250.5" class="mono-sm" fill="${C.ICU}" font-weight="700">CONTROL × DATA SYNC</text>

    <!-- South ICU Dispatch Strip -->
    <rect x="52" y="266" width="856" height="20" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="480" y="279.5" text-anchor="middle" class="mono-bold" fill="${C.ICU}">SOUTH ICU · MIRRORED VLIW DISPATCH (↑ ORTHOGONAL INSTRUCTION WAVE)</text>

    <!-- BOTTOM-LEFT: How the ICUs Communicate (Spine & Sync) -->
    <rect x="36" y="308" width="434" height="184" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="50" y="326" class="sec-head">02 · HOW THE ICUs COMMUNICATE (SPINE &amp; SYNC)</text>
    <text x="456" y="326" text-anchor="end" class="mono-sm" fill="${C.ICU}">0 ARBITERS</text>
    <line x1="50" y1="333" x2="456" y2="333" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- 2x2 Primitive Grid -->
    <rect x="50" y="343" width="198" height="42" fill="${C.white}" stroke="${C.ICU}" stroke-width="1" />
    <rect x="50" y="343" width="52" height="42" fill="${C.ICU}" />
    <text x="76" y="367.5" text-anchor="middle" class="tag" fill="${C.white}">SYNC</text>
    <text x="110" y="360" class="lbl">Hemisphere Barrier</text>
    <text x="110" y="375" class="mono-sm">Locks E/W slice queues</text>

    <rect x="258" y="343" width="198" height="42" fill="${C.white}" stroke="${C.SXM}" stroke-width="1" />
    <rect x="258" y="343" width="58" height="42" fill="${C.SXM}" />
    <text x="287" y="367.5" text-anchor="middle" class="tag" fill="${C.white}">NOTIFY</text>
    <text x="324" y="360" class="lbl">Phase Trigger</text>
    <text x="324" y="375" class="mono-sm">Fires next VLIW wave</text>

    <rect x="50" y="393" width="198" height="42" fill="${C.white}" stroke="${C.VXM}" stroke-width="1" />
    <rect x="50" y="393" width="52" height="42" fill="${C.VXM}" />
    <text x="76" y="417.5" text-anchor="middle" class="tag" fill="${C.white}">NOP</text>
    <text x="110" y="410" class="lbl">Deterministic Delay</text>
    <text x="110" y="425" class="mono-sm">Cycle pad &amp; clock-gate</text>

    <rect x="258" y="393" width="198" height="42" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
    <rect x="258" y="393" width="58" height="42" fill="${C.MEM}" />
    <text x="287" y="417.5" text-anchor="middle" class="tag" fill="${C.white}">DESKEW</text>
    <text x="324" y="410" class="lbl">Rack Alignment</text>
    <text x="324" y="425" class="mono-sm">HAC snap every ~256 clk</text>

    <!-- Spine Callout Footer -->
    <rect x="50" y="445" width="406" height="36" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="253" y="460" text-anchor="middle" class="mono-bold">CENTRAL ICU SPINE → PER-SLICE VLIW QUEUES</text>
    <text x="253" y="474" text-anchor="middle" class="mono-sm">Zero runtime arbiter or backpressure wires between functional slices.</text>

    <!-- BOTTOM-RIGHT: Cycle-Exact East->West Handoff Timeline -->
    <rect x="486" y="308" width="438" height="184" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="500" y="326" class="sec-head">03 · CYCLE-EXACT EAST→WEST HANDOFF</text>
    <text x="910" y="326" text-anchor="end" class="mono-sm" fill="${C.MEM}">T=0 → T=12 CLK</text>
    <line x1="500" y1="333" x2="910" y2="333" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Staggered ICU Dispatch Row + Data Handoff Row -->
    <text x="502" y="348" class="mono-sm" fill="${C.ICU}" font-weight="700">STAGGERED ICU DISPATCH (ISSUED AHEAD OF DATA ARRIVAL):</text>

    ${timelineStages.map((st, idx) => {
      const cx = st.x + st.w / 2;
      return `
      <!-- ICU Dispatch Marker -->
      <rect x="${st.x + 6}" y="355" width="${st.w - 12}" height="17" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="0.9" />
      <text x="${cx}" y="366.5" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">${st.icu}</text>
      <line x1="${cx}" y1="372" x2="${cx}" y2="387" stroke="${C.ICU}" stroke-width="1.1" stroke-dasharray="2 2" marker-end="url(#arr-icu)" />

      <!-- Data Stage Box -->
      <rect x="${st.x}" y="391" width="${st.w}" height="44" fill="${st.bg}" stroke="${st.col}" stroke-width="1.1" />
      <text x="${cx}" y="408" text-anchor="middle" class="mono-bold" fill="${st.col}">${st.name}</text>
      <text x="${cx}" y="423" text-anchor="middle" class="mono-sm">${st.op}</text>

      <!-- Connector Arrow to Next Stage -->
      ${idx < timelineStages.length - 1 ? `<line x1="${st.x + st.w}" y1="413" x2="${timelineStages[idx + 1].x - 2}" y2="413" stroke="${C.ink}" stroke-width="1.2" marker-end="url(#arr-ink)" />` : ''}

      <!-- Cycle Tick -->
      <line x1="${cx}" y1="435" x2="${cx}" y2="447" stroke="${C.hairline}" stroke-width="1" />
      <text x="${cx}" y="458" text-anchor="middle" class="mono-bold">${st.t}</text>
      `;
    }).join('')}

    <!-- Timeline Footer Note -->
    <rect x="500" y="466" width="410" height="18" fill="${C.white}" stroke="${C.hairline}" stroke-width="0.9" />
    <text x="705" y="478" text-anchor="middle" class="mono-sm">ICU waves launch ahead of data → intersect stream S20 on exact target cycle.</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDES 05 & 12',
      title: 'East MEM ↔ West MEM Streaming & ICU Communication',
      rightTag: 'ORTHOGONAL CONTROL',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2] · ISCA 2022 [3]',
      footerRight: '32E/32W STREAMS · 1 CLK/HOP · 0 HANDSHAKES',
      bgHex,
      body,
    });
  }

  // Graphic 2: Slide 7 — 4 Axes of Parallelism (SIMD + Spatial vs. GPU SIMT)
  function renderSlide07(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- LEFT: GPU SIMT Overhead -->
    <rect x="36" y="72" width="286" height="418" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="36" y="72" width="286" height="28" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="50" y="90" class="sec-head" fill="${C.ICU}">GPU · DYNAMIC SIMT MODEL</text>

    <!-- Warp Scheduler Box -->
    <rect x="52" y="116" width="254" height="44" fill="${C.white}" stroke="${C.ICU}" stroke-width="1" />
    <text x="179" y="134" text-anchor="middle" class="mono-bold" fill="${C.ICU}">RUNTIME WARP SCHEDULER</text>
    <text x="179" y="149" text-anchor="middle" class="mono-sm">Scoreboards · Arbiter · Cache Miss Stall</text>

    <!-- Down arrows -->
    <line x1="115" y1="160" x2="115" y2="180" stroke="${C.ICU}" stroke-width="1.2" marker-end="url(#arr-icu)" />
    <line x1="243" y1="160" x2="243" y2="180" stroke="${C.ICU}" stroke-width="1.2" marker-end="url(#arr-icu)" />

    <!-- Divergent Warps Timeline -->
    <rect x="52" y="186" width="254" height="174" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="64" y="204" class="mono-bold">WARP EXECUTION &amp; DIVERGENCE</text>
    ${[
      { label: 'W0', segs: [[0, 60, C.MXM], [64, 48, C.ICU], [116, 72, C.MXM]] },
      { label: 'W1', segs: [[0, 38, C.MXM], [42, 74, C.ICU], [120, 68, C.VXM]] },
      { label: 'W2', segs: [[0, 82, C.VXM], [86, 44, C.ICU], [134, 54, C.MXM]] },
      { label: 'W3', segs: [[0, 44, C.ICU], [48, 80, C.MXM], [132, 56, C.ICU]] },
    ].map((w, i) => {
      const y = 216 + i * 31;
      return `
        <text x="64" y="${y + 14}" class="mono-bold">${w.label}</text>
        ${w.segs.map(([sx, sw, col]) => `
          <rect x="${94 + sx}" y="${y}" width="${sw}" height="20" fill="${col}" fill-opacity="${col === C.ICU ? '0.24' : '0.78'}" stroke="${col}" stroke-width="0.9" />
          ${col === C.ICU ? `<text x="${94 + sx + sw / 2}" y="${y + 13}" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">STALL</text>` : ''}
        `).join('')}
      `;
    }).join('')}
    <text x="64" y="350" class="mono-sm" fill="${C.ICU}">Red = Branch divergence / HBM stall</text>

    <!-- Bottom Penalty Summary -->
    <rect x="52" y="374" width="254" height="100" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="64" y="394" class="mono-bold">SIMT ARCHITECTURAL TAX</text>
    <text x="64" y="413" class="lbl-sm">• Hardware must hide latency via 1000s</text>
    <text x="72" y="427" class="lbl-sm">of concurrent threads &amp; huge reg files.</text>
    <text x="64" y="445" class="lbl-sm">• Runtime arbitration injects jitter.</text>
    <text x="64" y="463" class="lbl-sm">• Low utilization at batch = 1 decode.</text>

    <!-- RIGHT: LPU 4 Axes of Parallelism (2x2 Grid) -->
    <!-- Card 1: Spatial ILP -->
    <rect x="338" y="72" width="286" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="338" y="72" width="286" height="26" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="350" y="89" class="sec-head" fill="${C.MXM}">AXIS 1 · SPATIAL ILP (VERTICAL SLICES)</text>
    <!-- Mini pipeline diagram -->
    <rect x="354" y="114" width="52" height="58" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="380" y="146" text-anchor="middle" class="mono-bold" fill="${C.MEM}">MEM</text>
    <line x1="406" y1="143" x2="420" y2="143" stroke="${C.ink}" stroke-width="1.3" marker-end="url(#arr-ink)" />
    <rect x="424" y="114" width="52" height="58" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="450" y="146" text-anchor="middle" class="mono-bold" fill="${C.MXM}">MXM</text>
    <line x1="476" y1="143" x2="490" y2="143" stroke="${C.ink}" stroke-width="1.3" marker-end="url(#arr-ink)" />
    <rect x="494" y="114" width="52" height="58" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="520" y="146" text-anchor="middle" class="mono-bold" fill="${C.VXM}">VXM</text>
    <line x1="546" y1="143" x2="560" y2="143" stroke="${C.ink}" stroke-width="1.3" marker-end="url(#arr-ink)" />
    <rect x="564" y="114" width="46" height="58" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1" />
    <text x="587" y="146" text-anchor="middle" class="mono-bold" fill="${C.SXM}">SXM</text>
    <text x="481" y="196" text-anchor="middle" class="mono-bold">ALL UNITS ACTIVE IN SAME CYCLE</text>
    <text x="354" y="218" class="lbl-sm">Independent vertical slices execute distinct</text>
    <text x="354" y="233" class="lbl-sm">ops simultaneously on streaming tensors.</text>
    <text x="354" y="255" class="mono-sm" fill="${C.MXM}" font-weight="700">100% compiler-scheduled · 0 pipeline bubbles</text>

    <!-- Card 2: 320-Lane SIMD -->
    <rect x="638" y="72" width="286" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="638" y="72" width="286" height="26" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="650" y="89" class="sec-head" fill="${C.VXM}">AXIS 2 · 320-LANE SIMD PER SLICE</text>
    <!-- Single VLIW instruction fanning out to 320 lanes -->
    <rect x="698" y="110" width="166" height="22" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="781" y="124.5" text-anchor="middle" class="mono-bold" fill="${C.ICU}">1 STATIC VLIW INSTRUCTION</text>
    <line x1="781" y1="132" x2="781" y2="148" stroke="${C.ICU}" stroke-width="1.2" marker-end="url(#arr-icu)" />
    <!-- 16 visual lane ticks representing 320 lanes -->
    ${Array.from({ length: 16 }, (_, i) => {
      const lx = 656 + i * 15.8;
      return `<rect x="${lx}" y="152" width="12" height="26" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="0.9" />`;
    }).join('')}
    <text x="781" y="196" text-anchor="middle" class="mono-bold">LANES 000 ────────────── 319</text>
    <text x="654" y="218" class="lbl-sm">Wide 320-lane vector datapath amortizes</text>
    <text x="654" y="233" class="lbl-sm">instruction fetch across 320 parallel ALUs.</text>
    <text x="654" y="255" class="mono-sm" fill="${C.VXM}" font-weight="700">Zero warp divergence · Lockstep execution</text>

    <!-- Card 3: 88 Dual-Bank (176 Banks) SRAM -->
    <rect x="338" y="288" width="286" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="338" y="288" width="286" height="26" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="350" y="305" class="sec-head" fill="${C.MEM}">AXIS 3 · 88 DUAL-BANK (176) SRAM</text>
    <!-- Dual bank visualization -->
    ${[0, 1, 2, 3].map((i) => {
      const bx = 354 + i * 64;
      return `
      <rect x="${bx}" y="328" width="56" height="58" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
      <rect x="${bx + 4}" y="333" width="48" height="21" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="0.7" />
      <text x="${bx + 28}" y="346.5" text-anchor="middle" class="mono-sm" fill="${C.MEM}">BANK 0</text>
      <rect x="${bx + 4}" y="359" width="48" height="21" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="0.7" />
      <text x="${bx + 28}" y="372.5" text-anchor="middle" class="mono-sm" fill="${C.MEM}">BANK 1</text>`;
    }).join('')}
    <text x="481" y="407" text-anchor="middle" class="mono-bold" fill="${C.MEM}">88 SLICES × 2 BANKS = 176 BANKS</text>
    <text x="354" y="429" class="lbl-sm">Lock-free concurrent Read + Write every</text>
    <text x="354" y="444" class="lbl-sm">cycle with zero hardware tag arbitration.</text>
    <text x="354" y="468" class="mono-sm" fill="${C.MEM}" font-weight="700">80–150 TB/s deterministic on-chip bandwidth</text>

    <!-- Card 4: Multi-Chip Logical Core -->
    <rect x="638" y="288" width="286" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="638" y="288" width="286" height="26" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1" />
    <text x="650" y="305" class="sec-head" fill="${C.SXM}">AXIS 4 · MULTI-CHIP LOGICAL CORE</text>
    <!-- 4-chip ring mini diagram -->
    ${[
      [660, 330, 'LPU 0'],
      [796, 330, 'LPU 1'],
      [660, 376, 'LPU 3'],
      [796, 376, 'LPU 2'],
    ].map(([cx, cy, lbl]) => `
      <rect x="${cx}" y="${cy}" width="92" height="28" fill="${C.white}" stroke="${C.SXM}" stroke-width="1.1" />
      <text x="${cx + 46}" y="${cy + 17.5}" text-anchor="middle" class="mono-bold" fill="${C.SXM}">${lbl}</text>
    `).join('')}
    <line x1="752" y1="344" x2="794" y2="344" stroke="${C.SXM}" stroke-width="1.3" marker-end="url(#arr-sxm)" />
    <line x1="842" y1="358" x2="842" y2="374" stroke="${C.SXM}" stroke-width="1.3" marker-end="url(#arr-sxm)" />
    <line x1="796" y1="390" x2="754" y2="390" stroke="${C.SXM}" stroke-width="1.3" marker-end="url(#arr-sxm)" />
    <line x1="706" y1="376" x2="706" y2="360" stroke="${C.SXM}" stroke-width="1.3" marker-end="url(#arr-sxm)" />

    <text x="654" y="429" class="lbl-sm">Switchless C2C links unify rack SRAM into</text>
    <text x="654" y="444" class="lbl-sm">one deterministic tensor/model-parallel core.</text>
    <text x="654" y="468" class="mono-sm" fill="${C.SXM}" font-weight="700">HAC-aligned · Zero router switch jitter</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 07',
      title: '4 Axes of Parallelism: Spatial SIMD vs. GPU SIMT',
      rightTag: 'DETERMINISTIC EXECUTION',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2] · ISCA 2022 [3]',
      footerRight: 'ZERO WARP DIVERGENCE',
      bgHex,
      body,
    });
  }

  // Graphic 3: Slide 9 — Weight-Stationary Matrix Mapping (Y = X · W)
  function renderSlide09(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- LEFT: MEM Weight Loader + Activation Input X -->
    <rect x="36" y="76" width="188" height="218" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1.2" />
    <text x="130" y="98" text-anchor="middle" class="sec-head" fill="${C.MEM}">ON-CHIP SRAM (MEM)</text>
    <text x="130" y="114" text-anchor="middle" class="mono-sm">Weight Matrix W Banks</text>
    <line x1="50" y1="124" x2="210" y2="124" stroke="${C.MEM}" stroke-opacity="0.35" stroke-width="1" />
    ${[0, 1, 2, 3].map((i) => {
      const y = 134 + i * 32;
      return `
      <rect x="52" y="${y}" width="156" height="24" fill="${C.white}" stroke="${C.MEM}" stroke-width="0.9" />
      <text x="130" y="${y + 15.5}" text-anchor="middle" class="mono-bold" fill="${C.MEM}">TILE W${i} · 320 × 320</text>`;
    }).join('')}
    <rect x="46" y="266" width="168" height="20" fill="${C.MEM}" />
    <text x="130" y="279.5" text-anchor="middle" class="tag" fill="${C.white}">LOAD 409.6K WTS &lt; 40 CLK</text>

    <!-- Activation Stream X Box (Bottom Left) -->
    <rect x="36" y="314" width="188" height="172" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1.2" />
    <text x="130" y="338" text-anchor="middle" class="sec-head" fill="${C.VXM}">ACTIVATION STREAM X</text>
    <text x="130" y="354" text-anchor="middle" class="mono-sm">Horizontal Stream Registers</text>
    <rect x="52" y="368" width="156" height="34" fill="${C.white}" stroke="${C.VXM}" stroke-width="1" />
    <text x="130" y="383" text-anchor="middle" class="mono-bold" fill="${C.VXM}">[ x₀, x₁, x₂, … , x₃₁₉ ]</text>
    <text x="130" y="396" text-anchor="middle" class="mono-sm">320 elements / cycle</text>
    <text x="130" y="424" text-anchor="middle" class="lbl-sm">Streams East/West across all</text>
    <text x="130" y="439" text-anchor="middle" class="lbl-sm">4 systolic planes with zero</text>
    <text x="130" y="454" text-anchor="middle" class="lbl-sm">SRAM re-fetch overhead.</text>
    <text x="130" y="474" text-anchor="middle" class="mono-sm" fill="${C.VXM}" font-weight="700">Y = X · W  (1 vec / clk)</text>

    <!-- Connectors from MEM & X into MXM Planes -->
    <line x1="224" y1="168" x2="264" y2="168" stroke="${C.MEM}" stroke-width="1.8" marker-end="url(#arr-mem)" />
    <text x="244" y="159" text-anchor="middle" class="mono-sm" fill="${C.MEM}" font-weight="700">W</text>
    <line x1="224" y1="386" x2="264" y2="386" stroke="${C.VXM}" stroke-width="2" marker-end="url(#arr-vxm)" />
    <text x="244" y="376" text-anchor="middle" class="mono-sm" fill="${C.VXM}" font-weight="700">X →</text>

    <!-- CENTER: 4x 320x320 MXM Systolic Planes -->
    <rect x="268" y="76" width="424" height="410" fill="${surface}" stroke="${C.MXM}" stroke-width="1.3" />
    <rect x="268" y="76" width="424" height="28" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="480" y="94" text-anchor="middle" class="sec-head" fill="${C.MXM}">4 × MXM SYSTOLIC PLANES (320 × 320 MACs EACH)</text>

    <!-- 4 Systolic Plane Cards -->
    ${[0, 1, 2, 3].map((p) => {
      const px = 284 + p * 98;
      return `
      <rect x="${px}" y="118" width="88" height="218" fill="${C.white}" stroke="${C.MXM}" stroke-width="1.1" />
      <rect x="${px}" y="118" width="88" height="22" fill="${C.MXM}" />
      <text x="${px + 44}" y="132.5" text-anchor="middle" class="tag" fill="${C.white}">PLANE ${p}</text>
      <text x="${px + 44}" y="154" text-anchor="middle" class="mono-sm" fill="${C.MXM}" font-weight="700">W${p} LOCKED</text>
      <!-- Mini 4x4 MAC Grid -->
      ${[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => `
          <rect x="${px + 10 + c * 17.5}" y="${164 + r * 24}" width="14" height="18" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="0.7" />
        `).join('')
      ).join('')}
      <text x="${px + 44}" y="274" text-anchor="middle" class="mono-sm">320 × 320</text>
      <text x="${px + 44}" y="288" text-anchor="middle" class="mono-sm">102,400 MAC</text>
      <!-- Partial Sum Arrow Down -->
      <line x1="${px + 44}" y1="296" x2="${px + 44}" y2="328" stroke="${C.MXM}" stroke-width="1.5" marker-end="url(#arr-mxm)" />
      <text x="${px + 44}" y="315" text-anchor="middle" class="mono-sm" fill="${C.MXM}">Σ</text>
      `;
    }).join('')}

    <!-- Horizontal Activation Wave passing through all 4 planes -->
    <line x1="274" y1="386" x2="684" y2="386" stroke="${C.VXM}" stroke-width="2" stroke-dasharray="6 3" marker-end="url(#arr-vxm)" />
    <rect x="372" y="375" width="216" height="21" fill="${C.white}" stroke="${C.VXM}" stroke-width="1" />
    <text x="480" y="389" text-anchor="middle" class="mono-bold" fill="${C.VXM}">STREAM X FLOWS HORIZONTALLY →</text>

    <!-- Accumulator Bar -->
    <rect x="284" y="410" width="392" height="58" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1.1" />
    <text x="480" y="431" text-anchor="middle" class="mono-bold" fill="${C.MXM}">320-LANE ACCUMULATORS (INT32 / FP32)</text>
    <text x="480" y="449" text-anchor="middle" class="lbl-sm">Produces 1 complete 320-element dot-product vector Y every single clock cycle</text>

    <!-- Arrow to Output -->
    <line x1="692" y1="439" x2="722" y2="439" stroke="${C.MXM}" stroke-width="2" marker-end="url(#arr-mxm)" />

    <!-- RIGHT: Output Y & Quantitative Summary -->
    <rect x="726" y="76" width="198" height="218" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="740" y="98" class="sec-head">SYSTOLIC METRICS</text>
    <line x1="740" y1="106" x2="910" y2="106" stroke="${C.hairlineSoft}" stroke-width="1" />

    <text x="740" y="130" class="mono-sm">STATIONARY WEIGHTS</text>
    <text x="740" y="150" class="num-lg" fill="${C.MEM}">409,600</text>
    <text x="740" y="164" class="mono-sm">4 × (320 × 320) tiles</text>

    <line x1="740" y1="176" x2="910" y2="176" stroke="${C.hairlineSoft}" stroke-width="1" />
    <text x="740" y="196" class="mono-sm">WEIGHT LOAD LATENCY</text>
    <text x="740" y="216" class="num-lg" fill="${C.MXM}">&lt; 40 clk</text>
    <text x="740" y="230" class="mono-sm">Direct from MEM slices</text>

    <line x1="740" y1="242" x2="910" y2="242" stroke="${C.hairlineSoft}" stroke-width="1" />
    <text x="740" y="262" class="mono-sm">OUTPUT CADENCE</text>
    <text x="740" y="280" class="mono-bold" fill="${C.ink}">320 elems / cycle</text>

    <!-- Output Vector Y Card -->
    <rect x="726" y="314" width="198" height="172" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1.2" />
    <text x="825" y="338" text-anchor="middle" class="sec-head" fill="${C.SXM}">OUTPUT VECTOR Y</text>
    <rect x="742" y="354" width="166" height="36" fill="${C.white}" stroke="${C.SXM}" stroke-width="1" />
    <text x="825" y="370" text-anchor="middle" class="mono-bold" fill="${C.SXM}">[ y₀, y₁, … , y₃₁₉ ]</text>
    <text x="825" y="383" text-anchor="middle" class="mono-sm">1 dot-product vec / clk</text>
    <text x="825" y="414" text-anchor="middle" class="lbl-sm">Chains directly into</text>
    <text x="825" y="429" text-anchor="middle" class="lbl-sm">VXM (Norm/Act) or SXM</text>
    <text x="825" y="444" text-anchor="middle" class="lbl-sm">over stream registers.</text>
    <rect x="742" y="456" width="166" height="20" fill="${C.SXM}" />
    <text x="825" y="469.5" text-anchor="middle" class="tag" fill="${C.white}">ZERO SRAM WRITEBACK</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 09',
      title: 'Weight-Stationary Matrix Mapping (Y = X · W)',
      rightTag: '4 × 320×320 MXM',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2]',
      footerRight: '409,600 WEIGHTS · < 40 CLK LOAD',
      bgHex,
      body,
    });
  }

  // Graphic 4: Slide 10 — Memory Bandwidth Wall & 70B FP8 Read Latency
  function renderSlide10(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- TOP PANEL: Memory Bandwidth Comparison -->
    <rect x="36" y="72" width="888" height="214" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="94" class="sec-head">01 · MEMORY BANDWIDTH COMPARISON (SINGLE CHIP &amp; RACK-SCALE POOLED SRAM)</text>
    <text x="908" y="94" text-anchor="end" class="mono-sm">HIGHER IS BETTER →</text>
    <line x1="52" y1="103" x2="908" y2="103" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Row 1: H100 HBM3 -->
    <text x="52" y="128" class="lbl">NVIDIA H100 (HBM3)</text>
    <text x="52" y="141" class="mono-sm">External HBM3 stacks</text>
    <rect x="236" y="116" width="14" height="26" fill="${C.muted}" />
    <text x="258" y="133" class="mono-bold" fill="${C.muted}">3.35 TB/s</text>
    <text x="332" y="133" class="mono-sm">(1.0× baseline)</text>

    <!-- Row 2: GroqChip 1 -->
    <text x="52" y="170" class="lbl">GroqChip 1 (On-Chip SRAM)</text>
    <text x="52" y="183" class="mono-sm">230 MB distributed SRAM</text>
    <rect x="236" y="158" width="240" height="26" fill="${C.MEM}" />
    <text x="486" y="175" class="mono-bold" fill="${C.MEM}">80 TB/s</text>
    <rect x="546" y="161" width="76" height="20" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="0.9" />
    <text x="584" y="174.5" text-anchor="middle" class="mono-bold" fill="${C.MEM}">~24× H100</text>

    <!-- Row 3: Groq 3 LPU -->
    <text x="52" y="212" class="lbl">Groq 3 LPU (On-Chip SRAM)</text>
    <text x="52" y="225" class="mono-sm">500 MB SRAM / chip</text>
    <rect x="236" y="200" width="450" height="26" fill="${C.MXM}" />
    <text x="696" y="217" class="mono-bold" fill="${C.MXM}">150 TB/s</text>
    <rect x="762" y="203" width="78" height="20" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="0.9" />
    <text x="801" y="216.5" text-anchor="middle" class="mono-bold" fill="${C.MXM}">~45× H100</text>

    <!-- Row 4: 256-LPU LPX Rack (broken scale indicator) -->
    <text x="52" y="256" class="lbl">256-LPU LPX Rack (Pooled)</text>
    <text x="52" y="269" class="mono-sm">128 GB SRAM · Dragonfly</text>
    <rect x="236" y="244" width="496" height="26" fill="${C.SXM}" />
    <!-- Scale break chevron -->
    <polygon points="690,242 700,242 692,272 682,272" fill="${surface}" />
    <polygon points="702,242 712,242 704,272 694,272" fill="${surface}" />
    <text x="742" y="261" class="mono-bold" fill="${C.SXM}">40 PB/s</text>
    <rect x="804" y="247" width="102" height="20" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="0.9" />
    <text x="855" y="260.5" text-anchor="middle" class="mono-bold" fill="${C.SXM}">128 GB SRAM</text>

    <!-- BOTTOM PANEL: 70B FP8 Model Read Time per Token -->
    <rect x="36" y="300" width="888" height="190" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="322" class="sec-head">02 · 70B FP8 MODEL WEIGHT READ TIME PER TOKEN (~70 GB FULL SCAN)</text>
    <text x="908" y="322" text-anchor="end" class="mono-sm">LOWER IS BETTER ←</text>
    <line x1="52" y1="331" x2="908" y2="331" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- H100 Read Latency Bar -->
    <text x="52" y="365" class="lbl">NVIDIA H100 (HBM3)</text>
    <text x="52" y="378" class="mono-sm">70 GB ÷ 3.35 TB/s</text>
    <rect x="236" y="352" width="440" height="32" fill="${C.ICU}" fill-opacity="0.86" />
    <text x="456" y="372" text-anchor="middle" class="mono-bold" fill="${C.white}">~21.0 ms / token  (MEMORY-BOUND CEILING)</text>
    <text x="688" y="372" class="mono-sm" fill="${C.ICU}" font-weight="700">≤ 47 tok/s theoretical</text>

    <!-- Groq 3 LPU Read Latency Bar -->
    <text x="52" y="421" class="lbl">Groq 3 LPU (SRAM)</text>
    <text x="52" y="434" class="mono-sm">70 GB ÷ 150 TB/s</text>
    <rect x="236" y="408" width="12" height="32" fill="${C.MXM}" />
    <text x="258" y="428" class="mono-bold" fill="${C.MXM}">~0.47 ms / token</text>
    <rect x="382" y="413" width="164" height="22" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="464" y="427.5" text-anchor="middle" class="mono-bold" fill="${C.MXM}">~45× FASTER READ</text>

    <!-- Bottom Insight Formula Box -->
    <rect x="52" y="454" width="856" height="26" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="480" y="470.5" text-anchor="middle" class="mono">
      Autoregressive Decode is Memory-Bound:  t_token ≈ Model_Bytes / BW   →   On-chip SRAM eliminates the HBM decode wall.
    </text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 10',
      title: 'Memory Bandwidth Wall & 70B FP8 Read Latency',
      rightTag: 'HBM3 VS. ON-CHIP SRAM',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2] · NVIDIA Groq 3 LPX (2026) [4]',
      footerRight: '150 TB/S CHIP · 40 PB/S RACK',
      bgHex,
      body,
    });
  }

  // Graphic 5: Slide 11 — Bank-Aware Tiling on Pseudo-Dual-Port SRAM
  function renderSlide11(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- TOP LEFT: Structural Bank Conflict -->
    <rect x="36" y="72" width="434" height="284" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="36" y="72" width="434" height="28" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="50" y="90" class="sec-head" fill="${C.ICU}">NAIVE MAPPING · STRUCTURAL BANK CONFLICT</text>

    <!-- Incoming Read + Write both hitting Bank 0 -->
    <rect x="56" y="116" width="136" height="32" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="124" y="130" text-anchor="middle" class="mono-bold" fill="${C.MEM}">READ (Stream A)</text>
    <text x="124" y="142" text-anchor="middle" class="mono-sm">Addr 0x100 [bank=0]</text>

    <rect x="56" y="160" width="136" height="32" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="124" y="174" text-anchor="middle" class="mono-bold" fill="${C.VXM}">WRITE (Stream B)</text>
    <text x="124" y="186" text-anchor="middle" class="mono-sm">Addr 0x200 [bank=0]</text>

    <!-- Arrows colliding on Bank 0 -->
    <line x1="192" y1="132" x2="262" y2="146" stroke="${C.ICU}" stroke-width="1.6" marker-end="url(#arr-icu)" />
    <line x1="192" y1="176" x2="262" y2="156" stroke="${C.ICU}" stroke-width="1.6" marker-end="url(#arr-icu)" />

    <!-- MEM Slice with Bank 0 (Conflict) and Bank 1 (Idle) -->
    <rect x="268" y="114" width="184" height="162" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="360" y="130" text-anchor="middle" class="mono-bold">MEM SLICE (1R/1W)</text>

    <rect x="282" y="138" width="156" height="58" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1.4" />
    <text x="360" y="158" text-anchor="middle" class="mono-bold" fill="${C.ICU}">BANK 0 — COLLISION!</text>
    <text x="360" y="173" text-anchor="middle" class="mono-sm" fill="${C.ICU}">Read + Write same cycle</text>
    <text x="360" y="187" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">→ PIPELINE STALL (+1 CLK)</text>

    <rect x="282" y="206" width="156" height="58" fill="${surface}" stroke="${C.hairline}" stroke-width="1" stroke-dasharray="4 3" />
    <text x="360" y="232" text-anchor="middle" class="mono-bold" fill="${C.subtle}">BANK 1 — IDLE</text>
    <text x="360" y="247" text-anchor="middle" class="mono-sm">Unused bandwidth</text>

    <!-- Penalty Footer -->
    <rect x="56" y="294" width="396" height="46" fill="${C.white}" stroke="${C.ICU}" stroke-width="1" />
    <text x="254" y="313" text-anchor="middle" class="mono-bold" fill="${C.ICU}">RESULT: 50% EFFECTIVE BW · SCHEDULE BUBBLES</text>
    <text x="254" y="329" text-anchor="middle" class="lbl-sm">Single-port bank cannot service simultaneous R+W on same cycle.</text>

    <!-- TOP RIGHT: Compiler-Exposed Bank-Bit Tiling -->
    <rect x="488" y="72" width="436" height="284" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="488" y="72" width="436" height="28" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="502" y="90" class="sec-head" fill="${C.MXM}">COMPILER BANK-BIT TILING · 0 STALLS</text>

    <!-- Read -> Bank 0, Write -> Bank 1 -->
    <rect x="508" y="128" width="138" height="36" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="577" y="144" text-anchor="middle" class="mono-bold" fill="${C.MEM}">READ (Stream A)</text>
    <text x="577" y="157" text-anchor="middle" class="mono-sm">Bank-Bit = 0 (Even)</text>

    <rect x="508" y="210" width="138" height="36" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="577" y="226" text-anchor="middle" class="mono-bold" fill="${C.MXM}">WRITE (Stream B)</text>
    <text x="577" y="239" text-anchor="middle" class="mono-sm">Bank-Bit = 1 (Odd)</text>

    <!-- Clean Parallel Arrows -->
    <line x1="646" y1="146" x2="714" y2="162" stroke="${C.MEM}" stroke-width="1.8" marker-end="url(#arr-mem)" />
    <line x1="646" y1="228" x2="714" y2="232" stroke="${C.MXM}" stroke-width="1.8" marker-end="url(#arr-mxm)" />

    <!-- MEM Slice with Simultaneous Active Banks -->
    <rect x="720" y="114" width="186" height="162" fill="${C.white}" stroke="${C.MXM}" stroke-width="1.1" />
    <text x="813" y="130" text-anchor="middle" class="mono-bold">MEM SLICE (PSEUDO-DP)</text>

    <rect x="734" y="138" width="158" height="58" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1.2" />
    <text x="813" y="158" text-anchor="middle" class="mono-bold" fill="${C.MEM}">BANK 0 — ACTIVE READ</text>
    <text x="813" y="173" text-anchor="middle" class="mono-sm">320 B/clk → MXM/VXM</text>
    <text x="813" y="187" text-anchor="middle" class="mono-sm" fill="${C.MEM}" font-weight="700">Cycle T, T+1, T+2…</text>

    <rect x="734" y="206" width="158" height="58" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1.2" />
    <text x="813" y="226" text-anchor="middle" class="mono-bold" fill="${C.MXM}">BANK 1 — ACTIVE WRITE</text>
    <text x="813" y="241" text-anchor="middle" class="mono-sm">320 B/clk ← SXM/VXM</text>
    <text x="813" y="255" text-anchor="middle" class="mono-sm" fill="${C.MXM}" font-weight="700">Simultaneous · 0 Stalls</text>

    <!-- Success Footer -->
    <rect x="508" y="294" width="398" height="46" fill="${C.white}" stroke="${C.MXM}" stroke-width="1" />
    <text x="707" y="313" text-anchor="middle" class="mono-bold" fill="${C.MXM}">RESULT: 100% PSEUDO-DUAL-PORT UTILIZATION</text>
    <text x="707" y="329" text-anchor="middle" class="lbl-sm">Compiler statically separates R/W tiles across bank bits at compile time.</text>

    <!-- BOTTOM STRIP: Fused Horizontal Chaining -->
    <rect x="36" y="370" width="888" height="120" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="392" class="sec-head">FUSED HORIZONTAL STREAM CHAINING (ZERO INTERMEDIATE SRAM SPILL)</text>
    <text x="908" y="392" text-anchor="end" class="mono-sm" fill="${C.MXM}">SINGLE-PASS CONVEYOR</text>
    <line x1="52" y1="400" x2="908" y2="400" stroke="${C.hairlineSoft}" stroke-width="1" />

    ${[
      { x: 56, w: 146, c: C.MEM, bg: C.MEM_BG, t: 'MEM · BANK 0', s: 'Read Weights / X' },
      { x: 228, w: 146, c: C.MXM, bg: C.MXM_BG, t: 'MXM · GEMM', s: 'Systolic Dot-Prod' },
      { x: 400, w: 146, c: C.VXM, bg: C.VXM_BG, t: 'VXM · VECTOR', s: 'RMSNorm / SiLU' },
      { x: 572, w: 146, c: C.SXM, bg: C.SXM_BG, t: 'SXM · SWITCH', s: 'Permute / U-Turn' },
      { x: 744, w: 160, c: C.MEM, bg: C.MEM_BG, t: 'MEM · BANK 1', s: 'Write Result Y' },
    ].map((n, i) => `
      <rect x="${n.x}" y="414" width="${n.w}" height="52" fill="${n.bg}" stroke="${n.c}" stroke-width="1.2" />
      <text x="${n.x + n.w / 2}" y="436" text-anchor="middle" class="mono-bold" fill="${n.c}">${n.t}</text>
      <text x="${n.x + n.w / 2}" y="452" text-anchor="middle" class="mono-sm">${n.s}</text>
      ${i < 4 ? `<line x1="${n.x + n.w}" y1="440" x2="${n.x + n.w + 22}" y2="440" stroke="${C.ink}" stroke-width="1.6" marker-end="url(#arr-ink)" />` : ''}
    `).join('')}
    <text x="480" y="482" text-anchor="middle" class="mono-sm">Intermediate tensors stay in Stream Registers (S00–S31) — never written back to SRAM until final Bank 1 commit.</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 11',
      title: 'Bank-Aware Tiling on Pseudo-Dual-Port SRAM',
      rightTag: 'ZERO BANK STALLS',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2]',
      footerRight: 'SIMULTANEOUS BANK 0 READ + BANK 1 WRITE',
      bgHex,
      body,
    });
  }

  // Graphic 6: Slide 13 — Disaggregated Prefill/Decode & Dragonfly HAC Deskew
  function renderSlide13(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- TOP TIER: Disaggregated Prefill / Decode Serving -->
    <rect x="36" y="72" width="888" height="214" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="92" class="sec-head">01 · DISAGGREGATED PREFILL / DECODE &amp; 256-CHIP DRAGONFLY RACK</text>
    <text x="908" y="92" text-anchor="end" class="mono-sm">BEST-OF-BOTH SERVING</text>
    <line x1="52" y1="100" x2="908" y2="100" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Left Block: NVIDIA Vera Rubin GPU -->
    <rect x="52" y="114" width="308" height="158" fill="${C.white}" stroke="${C.VXM}" stroke-width="1.3" />
    <rect x="52" y="114" width="308" height="24" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="206" y="130" text-anchor="middle" class="mono-bold" fill="${C.VXM}">NVIDIA VERA RUBIN GPU CLUSTER</text>
    <text x="68" y="158" class="lbl">Compute-Bound Prefill &amp; Verification</text>
    <text x="68" y="177" class="lbl-sm">• Massive-context prompt ingestion (100k+ tok)</text>
    <text x="68" y="194" class="lbl-sm">• High-capacity HBM4 KV-cache storage</text>
    <text x="68" y="211" class="lbl-sm">• Parallel speculative draft verification</text>
    <rect x="68" y="230" width="276" height="26" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="206" y="247" text-anchor="middle" class="mono-sm">ROLE: HIGH-COMPUTE PREFILL + VERIFY</text>

    <!-- Middle Handoff Arrows -->
    <line x1="364" y1="172" x2="450" y2="172" stroke="${C.MEM}" stroke-width="1.8" marker-end="url(#arr-mem)" />
    <text x="407" y="164" text-anchor="middle" class="mono-sm" fill="${C.MEM}" font-weight="700">KV / Context</text>
    <line x1="450" y1="214" x2="364" y2="214" stroke="${C.MXM}" stroke-width="1.8" marker-end="url(#arr-mxm)" />
    <text x="407" y="206" text-anchor="middle" class="mono-sm" fill="${C.MXM}" font-weight="700">Draft Tokens</text>

    <!-- Right Block: Groq 3 LPX 256-Chip Dragonfly Rack -->
    <rect x="456" y="114" width="452" height="158" fill="${C.white}" stroke="${C.MXM}" stroke-width="1.3" />
    <rect x="456" y="114" width="452" height="24" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="682" y="130" text-anchor="middle" class="mono-bold" fill="${C.MXM}">GROQ 3 LPX · 256-CHIP DRAGONFLY RACK</text>

    <!-- Mini Dragonfly Topology (4 Groups all-to-all) -->
    <line x1="518" y1="170" x2="618" y2="170" stroke="${C.SXM}" stroke-width="1.2" />
    <line x1="518" y1="226" x2="618" y2="226" stroke="${C.SXM}" stroke-width="1.2" />
    <line x1="518" y1="170" x2="518" y2="226" stroke="${C.SXM}" stroke-width="1.2" />
    <line x1="618" y1="170" x2="618" y2="226" stroke="${C.SXM}" stroke-width="1.2" />
    <line x1="518" y1="170" x2="618" y2="226" stroke="${C.SXM}" stroke-width="1" stroke-dasharray="3 2" />
    <line x1="618" y1="170" x2="518" y2="226" stroke="${C.SXM}" stroke-width="1" stroke-dasharray="3 2" />

    ${[
      [482, 154, 'GRP 0', '64 LPUs'],
      [584, 154, 'GRP 1', '64 LPUs'],
      [482, 212, 'GRP 2', '64 LPUs'],
      [584, 212, 'GRP 3', '64 LPUs'],
    ].map(([gx, gy, gt, gs]) => `
      <rect x="${gx}" y="${gy}" width="72" height="34" fill="${C.SXM_BG}" stroke="${C.SXM}" stroke-width="1" />
      <text x="${gx + 36}" y="${gy + 15}" text-anchor="middle" class="mono-bold" fill="${C.SXM}">${gt}</text>
      <text x="${gx + 36}" y="${gy + 27}" text-anchor="middle" class="mono-sm">${gs}</text>
    `).join('')}

    <!-- LPX Rack Specs -->
    <text x="676" y="160" class="lbl">Ultra-Low-Latency Decode</text>
    <text x="676" y="179" class="mono-bold" fill="${C.MEM}">2.5 TB/s C2C / chip</text>
    <text x="676" y="196" class="mono-bold" fill="${C.MXM}">128 GB Pooled SRAM</text>
    <text x="676" y="213" class="mono-bold" fill="${C.SXM}">40 PB/s Aggregate BW</text>
    <text x="676" y="232" class="lbl-sm">Switchless all-to-all C2C;</text>
    <text x="676" y="246" class="lbl-sm">deterministic speculative decode.</text>

    <!-- BOTTOM TIER: Hardware Aligned Counters (HAC) & DESKEW -->
    <rect x="36" y="300" width="888" height="190" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="320" class="sec-head">02 · PLESIOSYNCHRONOUS HARDWARE ALIGNED COUNTERS (HAC) &amp; PERIODIC DESKEW</text>
    <text x="908" y="320" text-anchor="end" class="mono-sm" fill="${C.ICU}">COMPILER DESKEW EVERY ~256 CYCLES</text>
    <line x1="52" y1="328" x2="908" y2="328" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- 4 Chip Clock Tracks showing slight drift then snap alignment at T=256 -->
    ${[
      { name: 'LPU 0', drift: 0, col: C.MEM },
      { name: 'LPU 1', drift: 8, col: C.MXM },
      { name: 'LPU 2', drift: -6, col: C.VXM },
      { name: 'LPU 3', drift: 12, col: C.SXM },
    ].map((ch, idx) => {
      const y = 348 + idx * 30;
      return `
        <text x="54" y="${y + 13}" class="mono-bold" fill="${ch.col}">${ch.name}</text>
        <line x1="112" y1="${y + 9}" x2="896" y2="${y + 9}" stroke="${C.hairline}" stroke-width="1" />
        <!-- Phase blocks before deskew (drifting slightly) -->
        <rect x="116" y="${y}" width="110" height="18" fill="${ch.col}" fill-opacity="0.16" stroke="${ch.col}" stroke-width="0.9" />
        <rect x="${232 + ch.drift * 0.35}" y="${y}" width="110" height="18" fill="${ch.col}" fill-opacity="0.16" stroke="${ch.col}" stroke-width="0.9" />
        <rect x="${348 + ch.drift * 0.75}" y="${y}" width="110" height="18" fill="${ch.col}" fill-opacity="0.16" stroke="${ch.col}" stroke-width="0.9" />
        <rect x="${464 + ch.drift}" y="${y}" width="106" height="18" fill="${ch.col}" fill-opacity="0.16" stroke="${ch.col}" stroke-width="0.9" />
        <!-- Phase-locked blocks after DESKEW -->
        <rect x="646" y="${y}" width="116" height="18" fill="${ch.col}" fill-opacity="0.26" stroke="${ch.col}" stroke-width="1.1" />
        <rect x="768" y="${y}" width="116" height="18" fill="${ch.col}" fill-opacity="0.26" stroke="${ch.col}" stroke-width="1.1" />
      `;
    }).join('')}

    <!-- DESKEW Barrier Column at ~256 cycles -->
    <rect x="590" y="338" width="46" height="128" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1.4" />
    <text x="613" y="402" text-anchor="middle" class="mono-bold" fill="${C.ICU}" transform="rotate(-90 613 402)">DESKEW (~256 CLK)</text>

    <!-- Bottom timeline labels -->
    <text x="116" y="481" class="mono-sm">T = 0</text>
    <text x="348" y="481" text-anchor="middle" class="mono-sm">Independent crystal oscillators accumulate ±ppm drift</text>
    <text x="613" y="481" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">T = 256</text>
    <text x="770" y="481" text-anchor="middle" class="mono-sm" fill="${C.MXM}" font-weight="700">Re-aligned · Zero cumulative skew</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDE 13',
      title: 'Disaggregated Prefill/Decode & Dragonfly HAC Deskew',
      rightTag: 'RACK-SCALE DETERMINISM',
      footerLeft: 'SOURCE: Abts et al., ISCA 2022 [3] · NVIDIA Groq 3 LPX (2026) [4]',
      footerRight: '256-CHIP DRAGONFLY · DESKEW EVERY ~256 CLK',
      bgHex,
      body,
    });
  }

  // Graphic 7: Slides 14 & 15 — Numerical Precisions & Zero-Jitter Latency (P50 = P99 = P99.9)
  function renderSlide1415(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- LEFT: Latency Distribution Curve (GPU Tail Jitter vs LPU Dirac Spike) -->
    <rect x="36" y="72" width="438" height="418" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="94" class="sec-head">01 · TOKEN LATENCY (P50 / P99 / P99.9)</text>
    <text x="458" y="94" text-anchor="end" class="mono-sm" fill="${C.MXM}">ZERO TAIL JITTER</text>
    <line x1="52" y1="103" x2="458" y2="103" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Axes -->
    <line x1="72" y1="396" x2="450" y2="396" stroke="${C.ink}" stroke-width="1.2" />
    <line x1="72" y1="126" x2="72" y2="396" stroke="${C.ink}" stroke-width="1.2" />
    <text x="261" y="418" text-anchor="middle" class="mono-sm">INTER-TOKEN LATENCY (ms) →</text>
    <text x="56" y="260" text-anchor="middle" class="mono-sm" transform="rotate(-90 56 260)">PROBABILITY DENSITY</text>

    <!-- Horizontal guide lines -->
    <line x1="72" y1="216" x2="450" y2="216" stroke="${C.hairlineSoft}" stroke-width="1" stroke-dasharray="3 3" />
    <line x1="72" y1="306" x2="450" y2="306" stroke="${C.hairlineSoft}" stroke-width="1" stroke-dasharray="3 3" />

    <!-- GPU Long-Tail Distribution Curve -->
    <path d="M 164 396 C 186 394, 206 276, 236 276 C 266 276, 286 352, 338 376 C 378 391, 412 394, 444 395 L 444 396 Z"
          fill="${C.ICU}" fill-opacity="0.16" />
    <path d="M 164 396 C 186 394, 206 276, 236 276 C 266 276, 286 352, 338 376 C 378 391, 412 394, 444 395"
          fill="none" stroke="${C.ICU}" stroke-width="2.2" />

    <!-- GPU P50, P99, P99.9 vertical markers -->
    <line x1="242" y1="276" x2="242" y2="396" stroke="${C.ICU}" stroke-width="1.1" stroke-dasharray="3 2" />
    <text x="242" y="268" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">GPU P50</text>

    <line x1="336" y1="346" x2="336" y2="396" stroke="${C.ICU}" stroke-width="1.1" stroke-dasharray="3 2" />
    <text x="336" y="338" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">P99</text>

    <line x1="414" y1="358" x2="414" y2="396" stroke="${C.ICU}" stroke-width="1.1" stroke-dasharray="3 2" />
    <text x="414" y="350" text-anchor="middle" class="mono-sm" fill="${C.ICU}" font-weight="700">P99.9</text>

    <!-- GPU Callout -->
    <rect x="272" y="220" width="176" height="44" fill="${C.white}" stroke="${C.ICU}" stroke-width="1" />
    <text x="360" y="236" text-anchor="middle" class="mono-bold" fill="${C.ICU}">GPU: P50 &lt; P99 &lt;&lt; P99.9</text>
    <text x="360" y="252" text-anchor="middle" class="mono-sm">Cache misses &amp; warp stalls</text>

    <!-- LPU Deterministic Dirac Spike -->
    <line x1="118" y1="138" x2="118" y2="396" stroke="${C.MXM}" stroke-width="3.2" />
    <circle cx="118" cy="138" r="4.5" fill="${C.MXM}" />
    <rect x="130" y="130" width="178" height="54" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1.2" />
    <text x="219" y="148" text-anchor="middle" class="mono-bold" fill="${C.MXM}">LPU DIRAC SPIKE</text>
    <text x="219" y="163" text-anchor="middle" class="mono-bold" fill="${C.ink}">P50 = P99 = P99.9</text>
    <text x="219" y="177" text-anchor="middle" class="mono-sm" fill="${C.MXM}">0.00 ns execution jitter</text>

    <!-- Bottom summary box -->
    <rect x="52" y="432" width="406" height="44" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="255" y="450" text-anchor="middle" class="lbl">Deterministic SLAs for real-time voice, robotics &amp; agentic loops</text>
    <text x="255" y="465" text-anchor="middle" class="mono-sm">Every token takes the exact same cycle count compiled ahead of time.</text>

    <!-- RIGHT: Precision Pipelines & Throughput Benchmarks -->
    <!-- Top Right Card: GroqChip 1 -->
    <rect x="492" y="72" width="432" height="190" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="492" y="72" width="432" height="28" fill="${C.MEM_BG}" stroke="${C.MEM}" stroke-width="1" />
    <text x="506" y="90" class="sec-head" fill="${C.MEM}">02 · GROQCHIP 1 (14nm) · PRECISION &amp; THROUGHPUT</text>

    <text x="508" y="122" class="mono-sm">NUMERICAL PIPELINE</text>
    <rect x="508" y="129" width="398" height="28" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
    <text x="707" y="147" text-anchor="middle" class="mono-bold" fill="${C.MEM}">INT8 / FP16 Weights &amp; Activations  →  INT32 / FP32 Accumulators</text>

    <!-- Benchmark Tiles -->
    <rect x="508" y="170" width="192" height="76" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="520" y="189" class="mono-sm">LLAMA 3 8B DECODE</text>
    <text x="520" y="216" class="num-lg" fill="${C.MEM}">1,300+ tok/s</text>
    <text x="520" y="234" class="mono-sm">Per user · Zero tail jitter</text>

    <rect x="714" y="170" width="192" height="76" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="726" y="189" class="mono-sm">LLAMA 2 70B DECODE</text>
    <text x="726" y="216" class="num-lg" fill="${C.ink}">300 tok/s</text>
    <text x="726" y="234" class="mono-sm">Multi-chip C2C SRAM pool</text>

    <!-- Bottom Right Card: Groq 3 LPX -->
    <rect x="492" y="276" width="432" height="214" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <rect x="492" y="276" width="432" height="28" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="506" y="294" class="sec-head" fill="${C.MXM}">03 · GROQ 3 LPX · NATIVE FP8 &amp; RACK SCALE</text>

    <!-- 2x2 Metric Grid -->
    <rect x="508" y="318" width="192" height="72" fill="${C.white}" stroke="${C.MXM}" stroke-width="1" />
    <text x="520" y="336" class="mono-sm">NATIVE FP8 COMPUTE</text>
    <text x="520" y="361" class="num-lg" fill="${C.MXM}">1,200 TFLOPS</text>
    <text x="520" y="378" class="mono-sm">Per chip · 315 PFLOPS / rack</text>

    <rect x="714" y="318" width="192" height="72" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="726" y="336" class="mono-sm">FRONTIER MODEL SPEED</text>
    <text x="726" y="361" class="num-lg" fill="${C.ink}">1,000+ tok/s</text>
    <text x="726" y="378" class="mono-sm">Deterministic FP8 decode</text>

    <rect x="508" y="402" width="192" height="72" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="520" y="420" class="mono-sm">DATACENTER EFFICIENCY</text>
    <text x="520" y="445" class="num-lg" fill="${C.MEM}">35× tok/MW</text>
    <text x="520" y="462" class="mono-sm">Power-constrained scaling</text>

    <rect x="714" y="402" width="192" height="72" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="726" y="420" class="mono-sm">ULTRA-LOW-LATENCY QEC</text>
    <text x="726" y="445" class="num-lg" fill="${C.SXM}">14× QEC</text>
    <text x="726" y="462" class="mono-sm">Real-time quantum decoding</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDES 14 & 15',
      title: 'Numerical Precisions & Zero-Jitter Latency (P50 = P99 = P99.9)',
      rightTag: 'FP8 · 0.00 NS JITTER',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020 [2] · NVIDIA Groq 3 LPX (2026) [4]',
      footerRight: '315 PFLOPS/RACK · 35× TOK/MW',
      bgHex,
      body,
    });
  }

  // Graphic 8: Slides 16, 18 & 19 — Energy Efficiency & LPU vs. GPU Tradeoffs
  function renderSlide161819(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const body = `
    <!-- LEFT COLUMN: Energy per Token + Tokens per Watt -->
    <!-- Top Left: Energy per Token -->
    <rect x="36" y="72" width="438" height="202" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="92" class="sec-head">01 · ENERGY PER TOKEN (LOWER IS BETTER)</text>
    <text x="458" y="92" text-anchor="end" class="mono-sm">~10× LOWER J/TOK</text>
    <line x1="52" y1="100" x2="458" y2="100" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- GPU Bar -->
    <text x="52" y="126" class="lbl">GPU Inference</text>
    <rect x="174" y="112" width="212" height="24" fill="${C.ICU}" fill-opacity="0.82" />
    <text x="280" y="128" text-anchor="middle" class="mono-bold" fill="${C.white}">10–30 J / token</text>

    <!-- GroqChip 1 Bar -->
    <text x="52" y="166" class="lbl">GroqChip 1 LPU</text>
    <rect x="174" y="152" width="28" height="24" fill="${C.MXM}" />
    <text x="210" y="168" class="mono-bold" fill="${C.MXM}">1–3 J / token</text>

    <!-- Power Envelope Callout -->
    <rect x="52" y="192" width="406" height="68" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="66" y="212" class="mono-bold">THERMAL &amp; POWER DISCIPLINE</text>
    <text x="66" y="230" class="lbl-sm">• GroqChip 1: <tspan font-weight="700" fill="${C.ink}">215W TDP / 185W typical</tspan> (no HBM stack power).</text>
    <text x="66" y="247" class="lbl-sm">• Static <tspan font-weight="700" fill="${C.MXM}">NOP clock gating</tspan> silences idle slices deterministically.</text>

    <!-- Bottom Left: 70B Decode tok/W -->
    <rect x="36" y="286" width="438" height="204" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="306" class="sec-head">02 · 70B DECODE (TOK/W · HIGHER IS BETTER)</text>
    <text x="458" y="306" text-anchor="end" class="mono-sm" fill="${C.MEM}">~35× EFFICIENCY</text>
    <line x1="52" y1="314" x2="458" y2="314" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- H100 Bar -->
    <text x="52" y="348" class="lbl">NVIDIA H100</text>
    <rect x="174" y="334" width="12" height="26" fill="${C.muted}" />
    <text x="196" y="351" class="mono-bold" fill="${C.muted}">4.3 tok/W</text>

    <!-- Groq 3 LPU Bar -->
    <text x="52" y="396" class="lbl">Groq 3 LPU</text>
    <rect x="174" y="382" width="278" height="26" fill="${C.MEM}" />
    <text x="313" y="399" text-anchor="middle" class="mono-bold" fill="${C.white}">150 tok/W  (34.9× vs. H100)</text>

    <rect x="52" y="426" width="406" height="48" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="255" y="446" text-anchor="middle" class="lbl">Eliminating off-chip HBM traffic cuts energy per bit by &gt;10×.</text>
    <text x="255" y="462" text-anchor="middle" class="mono-sm">On-chip SRAM access ≈ pJ/bit vs. external HBM + PCIe overhead.</text>

    <!-- RIGHT COLUMN: Capacity Wall + Sweet-Spot Matrix -->
    <!-- Top Right: The SRAM Capacity Wall -->
    <rect x="492" y="72" width="432" height="142" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="508" y="92" class="sec-head">03 · THE SRAM CAPACITY WALL (FOOTPRINT TRADEOFF)</text>
    <line x1="508" y1="100" x2="908" y2="100" stroke="${C.hairlineSoft}" stroke-width="1" />

    <rect x="508" y="112" width="194" height="86" fill="${C.white}" stroke="${C.MEM}" stroke-width="1" />
    <text x="520" y="130" class="mono-bold" fill="${C.MEM}">256-CHIP LPX RACK</text>
    <text x="520" y="151" class="num-lg" fill="${C.MEM}">128 GB SRAM</text>
    <text x="520" y="168" class="lbl-sm">Holds 70B FP8 (~70 GB) + KV</text>
    <text x="520" y="184" class="mono-sm">Full rack for 1 model instance</text>

    <rect x="714" y="112" width="194" height="86" fill="${C.white}" stroke="${C.VXM}" stroke-width="1" />
    <text x="726" y="130" class="mono-bold" fill="${C.VXM}">MULTI-GPU HBM NODE</text>
    <text x="726" y="151" class="num-lg" fill="${C.VXM}">640 GB HBM</text>
    <text x="726" y="168" class="lbl-sm">1× 8-GPU H100 server</text>
    <text x="726" y="184" class="mono-sm">Higher density · Lower BW/chip</text>

    <!-- Bottom Right: LPU vs. GPU Sweet-Spot Matrix -->
    <rect x="492" y="226" width="432" height="264" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="508" y="246" class="sec-head">04 · LPU VS. GPU ARCHITECTURAL SWEET-SPOT MATRIX</text>
    <line x1="508" y1="254" x2="908" y2="254" stroke="${C.hairlineSoft}" stroke-width="1" />

    <!-- Column Headers -->
    <rect x="508" y="264" width="196" height="24" fill="${C.MXM_BG}" stroke="${C.MXM}" stroke-width="1" />
    <text x="606" y="280" text-anchor="middle" class="mono-bold" fill="${C.MXM}">GROQ LPU EXCELS</text>

    <rect x="712" y="264" width="196" height="24" fill="${C.VXM_BG}" stroke="${C.VXM}" stroke-width="1" />
    <text x="810" y="280" text-anchor="middle" class="mono-bold" fill="${C.VXM}">GPU EXCELS</text>

    <!-- Left List (LPU) -->
    <rect x="508" y="288" width="196" height="136" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="518" y="309" class="lbl">• Autoregressive Decode</text>
    <text x="526" y="323" class="mono-sm">Ultra-low inter-token latency</text>
    <text x="518" y="344" class="lbl">• Real-Time Agentic Loops</text>
    <text x="526" y="358" class="mono-sm">Multi-turn reasoning &amp; voice</text>
    <text x="518" y="379" class="lbl">• Hard P99.9 SLAs</text>
    <text x="526" y="393" class="mono-sm">Cycle-exact 0 ns jitter</text>
    <text x="518" y="413" class="lbl">• High tok/W Inference</text>

    <!-- Right List (GPU) -->
    <rect x="712" y="288" width="196" height="136" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
    <text x="722" y="309" class="lbl">• Model Training</text>
    <text x="730" y="323" class="mono-sm">Backprop, optimizer states</text>
    <text x="722" y="344" class="lbl">• Massive-Context Prefill</text>
    <text x="730" y="358" class="mono-sm">100k–1M token compute-bound</text>
    <text x="722" y="379" class="lbl">• Dynamic Control Flow</text>
    <text x="730" y="393" class="mono-sm">Irregular graphs &amp; MoE routing</text>
    <text x="722" y="413" class="lbl">• High Capacity Density</text>

    <!-- Rigidity Caveat Footer -->
    <rect x="508" y="434" width="400" height="44" fill="${C.ICU_BG}" stroke="${C.ICU}" stroke-width="1" />
    <text x="708" y="452" text-anchor="middle" class="mono-bold" fill="${C.ICU}">KEY TRADEOFF: STATIC COMPILATION RIGIDITY</text>
    <text x="708" y="468" text-anchor="middle" class="mono-sm" fill="${C.ink}">Inference-only specialization · Fixed shapes require recompilation</text>
    `;

    return wrapSlideSvg({
      badge: 'SLIDES 16, 18 & 19',
      title: 'Energy Efficiency & LPU vs. GPU Architectural Tradeoffs',
      rightTag: 'EFFICIENCY & TRADEOFFS',
      footerLeft: 'SOURCE: Groq Blog [1] · Abts et al., ISCA 2020 [2] · NVIDIA (2026) [4]',
      footerRight: '150 TOK/W · 1–3 J/TOK',
      bgHex,
      body,
    });
  }

  // Registry of all 9 slide graphics
  const SLIDE_GRAPHICS = [
    {
      id: 'slide-03-05-motivation-core',
      slideRef: 'SLIDES 03 & 05',
      title: 'Motivation & Tiled GPU vs. Inverted LPU Core',
      subtitle: 'Dennard scaling wall, silicon area allocation & monolithic E/W slices',
      refs: [1, 2],
      filename: 'slide-03-05-motivation-core',
      renderSvg: renderSlide0305,
    },
    {
      id: 'slide-04-assembly-conveyor',
      slideRef: 'SLIDE 04',
      title: 'Programmable Assembly-Line Conveyor',
      subtitle: '7 vertical stations, Eastbound/Westbound tracks & 5 numbered data-block interactions',
      refs: [1, 2],
      filename: 'slide-04-assembly-conveyor',
      renderSvg: renderSlide04,
    },
    {
      id: 'slide-05-12-hemisphere-icu',
      slideRef: 'SLIDES 05 & 12',
      title: 'East MEM ↔ West MEM Streaming & ICU Communication',
      subtitle: 'Bidirectional 32E/32W conveyor, orthogonal ICU waves, SYNC/NOTIFY & T=0..12 handoff',
      refs: [2, 3],
      filename: 'slide-05-12-hemisphere-icu',
      renderSvg: renderSlide0512,
    },
    {
      id: 'slide-07-parallelism',
      slideRef: 'SLIDE 07',
      title: '4 Axes of Parallelism (SIMD + Spatial vs. GPU SIMT)',
      subtitle: 'Spatial ILP, 320-lane SIMD, 176 SRAM banks & multi-chip logical core',
      refs: [2, 3],
      filename: 'slide-07-parallelism',
      renderSvg: renderSlide07,
    },
    {
      id: 'slide-09-weight-stationary',
      slideRef: 'SLIDE 09',
      title: 'Weight-Stationary Matrix Mapping (Y = X · W)',
      subtitle: '4× 320×320 MXM planes, <40 clk load & 1 output vector per cycle',
      refs: [2],
      filename: 'slide-09-weight-stationary',
      renderSvg: renderSlide09,
    },
    {
      id: 'slide-10-memory-wall',
      slideRef: 'SLIDE 10',
      title: 'Memory Bandwidth Wall & 70B FP8 Read Latency',
      subtitle: 'H100 HBM3 (3.35 TB/s) vs. GroqChip 1 (80 TB/s) vs. Groq 3 (150 TB/s)',
      refs: [2, 4],
      filename: 'slide-10-memory-wall',
      renderSvg: renderSlide10,
    },
    {
      id: 'slide-11-bank-tiling',
      slideRef: 'SLIDE 11',
      title: 'Bank-Aware Tiling on Pseudo-Dual-Port SRAM',
      subtitle: 'Structural bank conflict vs. compiler bank-bit tiling & horizontal chaining',
      refs: [2],
      filename: 'slide-11-bank-tiling',
      renderSvg: renderSlide11,
    },
    {
      id: 'slide-13-scalability-rubin',
      slideRef: 'SLIDE 13',
      title: 'Disaggregated Prefill/Decode & Dragonfly HAC Deskew',
      subtitle: 'Vera Rubin + Groq 3 LPX 256-chip rack & ~256-cycle HAC DESKEW',
      refs: [3, 4],
      filename: 'slide-13-scalability-rubin',
      renderSvg: renderSlide13,
    },
    {
      id: 'slide-14-15-precision-latency',
      slideRef: 'SLIDES 14 & 15',
      title: 'Numerical Precisions & Zero-Jitter Latency',
      subtitle: 'P50 = P99 = P99.9 Dirac spike vs. GPU tail jitter & FP8 rack specs',
      refs: [2, 4],
      filename: 'slide-14-15-precision-latency',
      renderSvg: renderSlide1415,
    },
    {
      id: 'slide-16-18-19-efficiency-tradeoffs',
      slideRef: 'SLIDES 16, 18 & 19',
      title: 'Energy Efficiency & LPU vs. GPU Tradeoffs',
      subtitle: 'J/tok, 150 tok/W, SRAM capacity wall & workload sweet-spot matrix',
      refs: [1, 2, 4],
      filename: 'slide-16-18-19-efficiency-tradeoffs',
      renderSvg: renderSlide161819,
    },
    {
      id: 'slide-dark-spatial-dataflow',
      slideRef: 'DARK SLIDE GRAPHIC',
      title: 'Groq LPU Spatial Dataflow Pipeline',
      subtitle: '7 vertical functional columns, glowing E/W conveyor tracks & MEM → MXM → SXM → VXM → MEM dataflow',
      refs: [1, 2],
      filename: 'groq-lpu-spatial-dataflow-dark',
      featuredOnly: true,
      fixedBg: '#0F172A',
      renderSvg: renderDarkSpatialDataflow,
    },
    {
      id: 'slide-end-to-end-system',
      slideRef: 'SYSTEM ARCHITECTURE',
      title: 'End-to-End Groq LPU System Architecture',
      subtitle: 'Host CPU, PCIe Gen4/Gen5 DMA, dual 20-slice LPU nodes & switchless C2C links',
      refs: [2, 3, 4],
      filename: 'groq-lpu-end-to-end-system',
      featuredOnly: true,
      width: 1280,
      height: 580,
      renderSvg: renderEndToEndSystem,
    },
    {
      id: 'slide-dragonfly-hierarchy',
      slideRef: 'DRAGONFLY SCALING',
      title: 'Three-Tier Groq LPU Dragonfly Scaling Hierarchy',
      subtitle: 'Tier 0 Single LPU, Tier 1 Local Group (8 LPUs), Tier 2 Global C2C Fabric & 3-Hop Deterministic Path',
      refs: [3, 4],
      filename: 'groq-lpu-dragonfly-hierarchy',
      featuredOnly: true,
      width: 1280,
      height: 680,
      renderSvg: renderDragonflyHierarchy,
    },
  ];

  // Featured Widescreen (1280x680) Three-Tier Groq LPU Dragonfly Scaling Hierarchy
  function renderDragonflyHierarchy(bgHex) {
    const W = 1280;
    const H = 680;
    const isTransparent = bgHex === null;
    const groundFill = isTransparent ? 'none' : '#FFFFFF';
    const bgRect = isTransparent ? '' : `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF" />`;

    const groups = [
      { id: 1, x: 374, y: 114, title: 'NODE GROUP 1', fill: '#EEF4FD', stroke: '#1D5FD6', highlightSrc: 0, highlightDst: 7 },
      { id: 2, x: 876, y: 114, title: 'NODE GROUP 2', fill: '#ECF8F3', stroke: '#0F8A5F' },
      { id: 3, x: 374, y: 408, title: 'NODE GROUP 3', fill: '#FDF6E9', stroke: '#C87A0A' },
      { id: 4, x: 876, y: 408, title: 'NODE GROUP 4', fill: '#F3EEFD', stroke: '#7B3FE4', highlightSrc: 0, highlightDst: 7 },
    ];

    const miniSlices = [
      { lbl: 'MEM', fill: '#EEF4FD', stroke: '#1D5FD6', text: '#1D5FD6' },
      { lbl: 'VXM', fill: '#FDF6E9', stroke: '#C87A0A', text: '#C87A0A' },
      { lbl: 'MXM', fill: '#ECF8F3', stroke: '#0F8A5F', text: '#0F8A5F' },
      { lbl: 'SXM', fill: '#F3EEFD', stroke: '#7B3FE4', text: '#7B3FE4' },
      { lbl: 'MXM', fill: '#ECF8F3', stroke: '#0F8A5F', text: '#0F8A5F' },
      { lbl: 'VXM', fill: '#FDF6E9', stroke: '#C87A0A', text: '#C87A0A' },
      { lbl: 'MEM', fill: '#EEF4FD', stroke: '#1D5FD6', text: '#1D5FD6' },
    ];

    const renderGroup = (g) => {
      const gw = 372;
      const gh = 212;
      const chipW = 66;
      const chipH = 42;
      const chips = [];
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          const idx = r * 4 + c;
          const x = g.x + 27 + c * 84;
          const y = g.y + 44 + r * 92;
          chips.push({ idx, x, y, cx: x + chipW / 2, cy: y + chipH / 2 });
        }
      }

      // Thin gray all-to-all intra-board mesh lines between all 8 LPUs
      const meshLines = [];
      for (let i = 0; i < chips.length; i += 1) {
        for (let j = i + 1; j < chips.length; j += 1) {
          meshLines.push(
            `  <line x1="${chips[i].cx}" y1="${chips[i].cy}" x2="${chips[j].cx}" y2="${chips[j].cy}" stroke="#CBD5E1" stroke-width="0.9" />`
          );
        }
      }

      const chipNodes = chips.map((ch) => {
        const isHot = ch.idx === g.highlightSrc || ch.idx === g.highlightDst;
        const border = isHot ? '#DC2626' : g.stroke;
        const bw = isHot ? '1.8' : '1.1';
        const bg = isHot ? '#FEF2F2' : '#FFFFFF';
        const tag = ch.idx === g.highlightSrc && g.id === 1
          ? 'SRC'
          : ch.idx === g.highlightDst && g.id === 1
          ? 'GW'
          : ch.idx === g.highlightSrc && g.id === 4
          ? 'IN'
          : ch.idx === g.highlightDst && g.id === 4
          ? 'DST'
          : 'SRAM';
        return [
          `  <rect x="${ch.x}" y="${ch.y}" width="${chipW}" height="${chipH}" fill="${bg}" stroke="${border}" stroke-width="${bw}" />`,
          `  <text x="${ch.cx}" y="${ch.y + 18}" text-anchor="middle" class="df-chip" fill="${isHot ? '#DC2626' : '#282828'}">LPU ${ch.idx}</text>`,
          `  <text x="${ch.cx}" y="${ch.y + 32}" text-anchor="middle" class="df-micro" fill="${isHot ? '#DC2626' : '#595959'}">${tag}</text>`,
        ].join('\n');
      });

      return [
        `  <!-- ${g.title} -->`,
        `  <rect x="${g.x}" y="${g.y}" width="${gw}" height="${gh}" fill="${g.fill}" stroke="${g.stroke}" stroke-width="1.5" />`,
        `  <text x="${g.x + 14}" y="${g.y + 22}" class="df-grp-title" fill="${g.stroke}">${g.title}</text>`,
        `  <text x="${g.x + gw - 14}" y="${g.y + 22}" text-anchor="end" class="df-micro" fill="#595959">TIER 1 · 8 LPUs ALL-TO-ALL (1 HOP)</text>`,
        `  <line x1="${g.x + 12}" y1="${g.y + 30}" x2="${g.x + gw - 12}" y2="${g.y + 30}" stroke="${g.stroke}" stroke-opacity="0.28" stroke-width="1" />`,
        ...meshLines,
        ...chipNodes,
        `  <text x="${g.x + gw / 2}" y="${g.y + gh - 10}" text-anchor="middle" class="df-micro" fill="#595959">INTRA-BOARD ALL-TO-ALL MESH · 1-HOP LOCAL</text>`,
      ].join('\n');
    };

    const hopBadge = (cx, cy, n) => [
      `  <circle cx="${cx}" cy="${cy}" r="11" fill="#DC2626" />`,
      `  <text x="${cx}" y="${cy + 3.8}" text-anchor="middle" class="df-badge" fill="#FFFFFF">${n}</text>`,
    ].join('\n');

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Three-Tier Groq LPU Dragonfly Scaling Hierarchy">`,
      `  <defs>`,
      `    <style>`,
      `      .df-title { font-family: ${FONT_SANS}; font-size: 20px; font-weight: 700; fill: #282828; letter-spacing: -0.015em; }`,
      `      .df-tag { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10px; font-weight: 700; fill: #595959; letter-spacing: 0.05em; }`,
      `      .df-sec { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 11px; font-weight: 700; fill: #282828; letter-spacing: 0.04em; }`,
      `      .df-grp-title { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 11.5px; font-weight: 700; letter-spacing: 0.04em; }`,
      `      .df-chip { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10px; font-weight: 700; letter-spacing: 0.02em; }`,
      `      .df-micro { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 8.5px; letter-spacing: 0.02em; }`,
      `      .df-badge { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10.5px; font-weight: 700; }`,
      `      .df-lbl { font-family: ${FONT_SANS}; font-size: 11px; font-weight: 600; fill: #282828; }`,
      `      .df-sub { font-family: ${FONT_SANS}; font-size: 10px; fill: #595959; }`,
      `      .df-foot { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 9.5px; fill: #767676; letter-spacing: 0.03em; }`,
      `    </style>`,
      `    <marker id="df-arr-sxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7B3FE4" /></marker>`,
      `    <marker id="df-arr-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#DC2626" /></marker>`,
      `    <marker id="df-arr-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#282828" /></marker>`,
      `  </defs>`,
      `  ${bgRect}`,
      ``,
      `  <!-- Minimal /v3.css Editorial Header -->`,
      `  <text x="32" y="42" class="df-title">Three-Tier Groq LPU Dragonfly Scaling Hierarchy</text>`,
      `  <text x="1248" y="41" text-anchor="end" class="df-tag">TIER 0 SINGLE LPU → TIER 1 LOCAL GROUP → TIER 2 GLOBAL FABRIC</text>`,
      `  <line x1="32" y1="58" x2="1248" y2="58" stroke="#282828" stroke-width="1.5" />`,
      ``,
      `  <!-- Dashed Zoom Leader Lines from Tier 0 Inset to LPU 0 in Node Group 1 -->`,
      `  <line x1="326" y1="120" x2="401" y2="158" stroke="#1D5FD6" stroke-width="1.2" stroke-dasharray="4,3" />`,
      `  <line x1="326" y1="296" x2="401" y2="200" stroke="#1D5FD6" stroke-width="1.2" stroke-dasharray="4,3" />`,
      ``,
      `  <!-- 1. TIER 0 CALLOUT (Left Zoomed Inset on One LPU) -->`,
      `  <rect x="32" y="76" width="294" height="286" fill="${groundFill}" stroke="#282828" stroke-width="1.4" />`,
      `  <rect x="32" y="76" width="294" height="4" fill="#1D5FD6" />`,
      `  <text x="46" y="100" class="df-sec" fill="#1D5FD6">TIER 0 · SINGLE LPU</text>`,
      `  <text x="312" y="100" text-anchor="end" class="df-micro" fill="#595959">ZOOMED INSET</text>`,
      `  <line x1="46" y1="108" x2="312" y2="108" stroke="#EAEAEA" stroke-width="1" />`,
      ``,
      `  <!-- Zoomed LPU Chip Schematic -->`,
      `  <rect x="46" y="118" width="266" height="178" fill="#FFFFFF" stroke="#282828" stroke-width="1.2" />`,
      `  <rect x="54" y="125" width="250" height="16" fill="#FDF2F2" stroke="#D63B2F" stroke-width="0.9" />`,
      `  <text x="179" y="136" text-anchor="middle" class="df-micro" fill="#D63B2F" font-weight="700">NORTH ICU · STATIC VLIW WAVE (↓)</text>`,
      ...miniSlices.map((ms, i) => {
        const mx = 54 + i * 36.3;
        const mw = 32;
        return [
          `  <rect x="${mx}" y="146" width="${mw}" height="122" fill="${ms.fill}" stroke="${ms.stroke}" stroke-width="0.9" />`,
          `  <text x="${mx + mw / 2}" y="162" text-anchor="middle" class="df-micro" fill="${ms.text}" font-weight="700">${ms.lbl}</text>`,
        ].join('\n');
      }),
      `  <!-- Horizontal dashed E <-> W stream tracks inside zoomed LPU -->`,
      `  <line x1="58" y1="196" x2="298" y2="196" stroke="#282828" stroke-width="1.4" stroke-dasharray="4,3" marker-end="url(#df-arr-ink)" />`,
      `  <line x1="300" y1="224" x2="60" y2="224" stroke="#282828" stroke-width="1.4" stroke-dasharray="4,3" marker-end="url(#df-arr-ink)" />`,
      `  <rect x="116" y="201" width="126" height="18" fill="#FFFFFF" stroke="#282828" stroke-width="0.9" />`,
      `  <text x="179" y="213" text-anchor="middle" class="df-micro" fill="#282828" font-weight="700">E ↔ W STREAM TRACKS</text>`,
      `  <rect x="54" y="273" width="250" height="16" fill="#FDF2F2" stroke="#D63B2F" stroke-width="0.9" />`,
      `  <text x="179" y="284" text-anchor="middle" class="df-micro" fill="#D63B2F" font-weight="700">SOUTH ICU · STATIC VLIW WAVE (↑)</text>`,
      ``,
      `  <!-- Tier 0 Spec Readout -->`,
      `  <text x="179" y="320" text-anchor="middle" class="df-sec">130 SLICES · 64 E↔W STREAMS</text>`,
      `  <text x="179" y="338" text-anchor="middle" class="df-micro" fill="#595959">ON-CHIP SRAM SCRATCHPAD · 0% ARBITRATION</text>`,
      ``,
      `  <!-- Tier 1 Summary & 3-Hop Deterministic Path Legend Card (Bottom-Left) -->`,
      `  <rect x="32" y="382" width="294" height="238" fill="${groundFill}" stroke="#D8D8D8" stroke-width="1.2" />`,
      `  <rect x="32" y="382" width="294" height="4" fill="#DC2626" />`,
      `  <text x="46" y="405" class="df-sec">TIER 1: LOCAL GROUP</text>`,
      `  <text x="46" y="422" class="df-micro" fill="#595959">8 LPUs ALL-TO-ALL ON MOTHERBOARD · 1 HOP</text>`,
      `  <text x="46" y="437" class="df-micro" fill="#595959">Direct intra-board C2C mesh · Zero switches</text>`,
      `  <line x1="46" y1="450" x2="312" y2="450" stroke="#EAEAEA" stroke-width="1" />`,
      `  <text x="46" y="472" class="df-sec" fill="#DC2626">3-HOP DETERMINISTIC PATH</text>`,
      hopBadge(58, 498, '1'),
      `  <text x="78" y="495" class="df-lbl">1 · LOCAL HOP (GROUP 1)</text>`,
      `  <text x="78" y="509" class="df-sub">Source LPU 0 → Gateway LPU 7</text>`,
      hopBadge(58, 544, '2'),
      `  <text x="78" y="541" class="df-lbl">2 · GLOBAL C2C HOP</text>`,
      `  <text x="78" y="555" class="df-sub">Direct diagonal link (HAC + DESKEW)</text>`,
      hopBadge(58, 590, '3'),
      `  <text x="78" y="587" class="df-lbl">3 · LOCAL HOP (GROUP 4)</text>`,
      `  <text x="78" y="601" class="df-sub">Entry LPU 0 → Destination LPU 7</text>`,
      ``,
      `  <!-- 2. TIER 2 GLOBAL BANNER -->`,
      `  <rect x="374" y="76" width="874" height="26" fill="#FFFFFF" stroke="#7B3FE4" stroke-width="1.3" />`,
      `  <text x="811" y="92.5" text-anchor="middle" class="df-sec" fill="#7B3FE4">TIER 2: GLOBAL GROUP (64–576 LPUs · ALL-TO-ALL DIRECT C2C · NO EXTERNAL SWITCHES)</text>`,
      ``,
      `  <!-- 3. TIER 2 THICK PURPLE BIDIRECTIONAL GLOBAL C2C CABLES -->`,
      `  <!-- Horizontal G1 <-> G2 and G3 <-> G4 -->`,
      `  <line x1="752" y1="220" x2="870" y2="220" stroke="#7B3FE4" stroke-width="3.2" marker-start="url(#df-arr-sxm)" marker-end="url(#df-arr-sxm)" />`,
      `  <line x1="752" y1="514" x2="870" y2="514" stroke="#7B3FE4" stroke-width="3.2" marker-start="url(#df-arr-sxm)" marker-end="url(#df-arr-sxm)" />`,
      `  <!-- Vertical G1 <-> G3 and G2 <-> G4 -->`,
      `  <line x1="560" y1="332" x2="560" y2="402" stroke="#7B3FE4" stroke-width="3.2" marker-start="url(#df-arr-sxm)" marker-end="url(#df-arr-sxm)" />`,
      `  <line x1="1062" y1="332" x2="1062" y2="402" stroke="#7B3FE4" stroke-width="3.2" marker-start="url(#df-arr-sxm)" marker-end="url(#df-arr-sxm)" />`,
      `  <!-- Diagonal G2 <-> G3 (purple) and G1 <-> G4 (purple backing) -->`,
      `  <line x1="872" y1="330" x2="750" y2="404" stroke="#7B3FE4" stroke-width="3.0" marker-start="url(#df-arr-sxm)" marker-end="url(#df-arr-sxm)" />`,
      `  <line x1="750" y1="330" x2="872" y2="404" stroke="#7B3FE4" stroke-width="2.6" stroke-opacity="0.45" />`,
      ``,
      `  <!-- 4. STRUCTURED 2x2 GRID OF FOUR LOCAL NODE GROUPS -->`,
      ...groups.map(renderGroup),
      ``,
      `  <!-- 5. HIGHLIGHTED 3-HOP DETERMINISTIC PATH (#DC2626) -->`,
      `  <!-- Hop 1: LPU 0 (434,179) -> LPU 7 (686,271) in Node Group 1 -->`,
      `  <line x1="467" y1="191" x2="648" y2="257" stroke="#DC2626" stroke-width="3.0" marker-end="url(#df-arr-red)" />`,
      hopBadge(560, 224, '1'),
      ``,
      `  <!-- Hop 2: Direct Diagonal Global C2C from Node Group 1 (746,326) to Node Group 4 (876,408) -->`,
      `  <line x1="746" y1="326" x2="872" y2="405" stroke="#DC2626" stroke-width="3.4" marker-end="url(#df-arr-red)" />`,
      hopBadge(764, 338, '2'),
      `  <rect x="722" y="354" width="178" height="26" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.4" />`,
      `  <text x="811" y="370.5" text-anchor="middle" class="df-chip" fill="#DC2626">HAC + DESKEW CYCLE SYNC</text>`,
      ``,
      `  <!-- Hop 3: LPU 0 (936,473) -> LPU 7 (1188,565) in Node Group 4 -->`,
      `  <line x1="969" y1="485" x2="1150" y2="551" stroke="#DC2626" stroke-width="3.0" marker-end="url(#df-arr-red)" />`,
      hopBadge(1062, 518, '3'),
      ``,
      `  <!-- Footer Band -->`,
      `  <line x1="32" y1="640" x2="1248" y2="640" stroke="#D8D8D8" stroke-width="1" />`,
      `  <text x="32" y="660" class="df-foot">SOURCE: Abts et al., ISCA 2022 [3] · NVIDIA Groq 3 LPX (2026) [4]</text>`,
      `  <text x="1248" y="660" text-anchor="end" class="df-foot">3-HOP MAX DIAMETER · ZERO EXTERNAL SWITCH ARBITRATION</text>`,
      `</svg>`,
    ].join('\n');
  }

  // Featured Widescreen (1280x580) Flat-Vector End-to-End LPU System Architecture
  function renderEndToEndSystem(bgHex) {
    const W = 1280;
    const H = 580;
    const isTransparent = bgHex === null;
    const groundFill = isTransparent ? 'none' : '#FFFFFF';
    const bgRect = isTransparent ? '' : `<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF" />`;

    const sliceSpecs = [
      { label: 'MEM', sub: '0–1', w: 48, fill: '#EEF4FD', stroke: '#1D5FD6', text: '#1D5FD6' },
      { label: 'VXM', sub: '2–3', w: 48, fill: '#FDF6E9', stroke: '#C87A0A', text: '#C87A0A' },
      { label: 'MXM', sub: '4–7 W', w: 58, fill: '#ECF8F3', stroke: '#0F8A5F', text: '#0F8A5F' },
      { label: 'SXM', sub: '8–11', sub2: 'CENTER', w: 66, fill: '#F3EEFD', stroke: '#7B3FE4', text: '#7B3FE4', isSxm: true },
      { label: 'MXM', sub: '12–15 E', w: 58, fill: '#ECF8F3', stroke: '#0F8A5F', text: '#0F8A5F' },
      { label: 'VXM', sub: '16–17', w: 48, fill: '#FDF6E9', stroke: '#C87A0A', text: '#C87A0A' },
      { label: 'MEM', sub: '18–19', w: 48, fill: '#EEF4FD', stroke: '#1D5FD6', text: '#1D5FD6' },
    ];

    const renderLpuChip = (chipX, chipTitle) => {
      const chipW = 422;
      const innerX = chipX + 12;
      const innerW = 398;
      let curX = innerX;
      const colMarkup = sliceSpecs.map((s) => {
        const x = curX;
        const cx = x + s.w / 2;
        curX += s.w + 4;
        const sxmArrows = s.isSxm
          ? [
              `  <line x1="${cx - 10}" y1="264" x2="${cx - 10}" y2="220" stroke="#7B3FE4" stroke-width="1.6" marker-end="url(#sys-arr-sxm-sm)" />`,
              `  <line x1="${cx + 10}" y1="216" x2="${cx + 10}" y2="260" stroke="#7B3FE4" stroke-width="1.6" marker-end="url(#sys-arr-sxm-sm)" />`,
              `  <line x1="${cx - 10}" y1="418" x2="${cx - 10}" y2="372" stroke="#7B3FE4" stroke-width="1.6" marker-end="url(#sys-arr-sxm-sm)" />`,
              `  <line x1="${cx + 10}" y1="368" x2="${cx + 10}" y2="414" stroke="#7B3FE4" stroke-width="1.6" marker-end="url(#sys-arr-sxm-sm)" />`,
              `  <text x="${cx}" y="444" text-anchor="middle" class="sys-micro" fill="#7B3FE4">PERMUTE ↑↓</text>`,
            ].join('\n')
          : '';
        return [
          `  <rect x="${x}" y="152" width="${s.w}" height="312" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.15" />`,
          `  <text x="${cx}" y="174" text-anchor="middle" class="sys-col-lbl" fill="${s.text}">${s.label}</text>`,
          `  <text x="${cx}" y="189" text-anchor="middle" class="sys-micro" fill="#595959">${s.sub}</text>`,
          s.sub2 ? `  <text x="${cx}" y="201" text-anchor="middle" class="sys-micro" fill="#7B3FE4" font-weight="700">${s.sub2}</text>` : '',
          sxmArrows,
        ].join('\n');
      }).join('\n');

      return [
        `  <!-- ${chipTitle} -->`,
        `  <rect x="${chipX}" y="82" width="${chipW}" height="432" fill="${groundFill}" stroke="#282828" stroke-width="1.6" />`,
        `  <text x="${innerX}" y="105" class="sys-chip-title">${escXml(chipTitle)}</text>`,
        `  <text x="${innerX + innerW}" y="105" text-anchor="end" class="sys-micro" fill="#595959">20-SLICE INVERTED TILE</text>`,
        ``,
        `  <!-- North ICU Bar -->`,
        `  <rect x="${innerX}" y="116" width="${innerW}" height="26" fill="#FDF2F2" stroke="#D63B2F" stroke-width="1.15" />`,
        `  <text x="${innerX + innerW / 2}" y="132.5" text-anchor="middle" class="sys-icu-lbl">NORTH ICU · STATIC VLIW INSTRUCTION WAVE (↓)</text>`,
        ``,
        `  <!-- 7 Vertical Functional Columns -->`,
        colMarkup,
        ``,
        `  <!-- Horizontal Dashed Black E <-> W Conveyor Tracks -->`,
        `  <line x1="${innerX + 4}" y1="282" x2="${innerX + innerW - 6}" y2="282" stroke="#282828" stroke-width="1.8" stroke-dasharray="5,4" marker-end="url(#sys-arr-ink-sm)" />`,
        `  <line x1="${innerX + innerW - 4}" y1="342" x2="${innerX + 6}" y2="342" stroke="#282828" stroke-width="1.8" stroke-dasharray="5,4" marker-end="url(#sys-arr-ink-sm)" />`,
        `  <rect x="${innerX + 82}" y="299" width="234" height="26" fill="#FFFFFF" stroke="#282828" stroke-width="1.15" />`,
        `  <text x="${innerX + innerW / 2}" y="315.5" text-anchor="middle" class="sys-stream-lbl">E ↔ W STREAM REGISTERS (S00–S31)</text>`,
        ``,
        `  <!-- South ICU Bar -->`,
        `  <rect x="${innerX}" y="474" width="${innerW}" height="26" fill="#FDF2F2" stroke="#D63B2F" stroke-width="1.15" />`,
        `  <text x="${innerX + innerW / 2}" y="490.5" text-anchor="middle" class="sys-icu-lbl">SOUTH ICU · STATIC VLIW INSTRUCTION WAVE (↑)</text>`,
      ].join('\n');
    };

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="End-to-End Groq LPU System Architecture">`,
      `  <defs>`,
      `    <style>`,
      `      .sys-title { font-family: ${FONT_SANS}; font-size: 20px; font-weight: 700; fill: #282828; letter-spacing: -0.015em; }`,
      `      .sys-tag { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10.5px; font-weight: 700; fill: #595959; letter-spacing: 0.05em; }`,
      `      .sys-chip-title { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 12px; font-weight: 700; fill: #282828; letter-spacing: 0.04em; }`,
      `      .sys-icu-lbl { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10px; font-weight: 700; fill: #D63B2F; letter-spacing: 0.04em; }`,
      `      .sys-col-lbl { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }`,
      `      .sys-stream-lbl { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10px; font-weight: 700; fill: #282828; letter-spacing: 0.03em; }`,
      `      .sys-link-lbl { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 10.5px; font-weight: 700; letter-spacing: 0.03em; }`,
      `      .sys-micro { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 9px; letter-spacing: 0.02em; }`,
      `      .sys-foot { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 9.5px; fill: #767676; letter-spacing: 0.03em; }`,
      `    </style>`,
      `    <marker id="sys-arr-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#282828" /></marker>`,
      `    <marker id="sys-arr-ink-sm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#282828" /></marker>`,
      `    <marker id="sys-arr-sxm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7B3FE4" /></marker>`,
      `    <marker id="sys-arr-sxm-sm" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#7B3FE4" /></marker>`,
      `  </defs>`,
      `  ${bgRect}`,
      ``,
      `  <!-- Minimal /v3.css Editorial Header -->`,
      `  <text x="32" y="42" class="sys-title">End-to-End Groq LPU System Architecture</text>`,
      `  <text x="1248" y="41" text-anchor="end" class="sys-tag">HOST CPU → PCIe DMA → DUAL LPU NODES</text>`,
      `  <line x1="32" y1="58" x2="1248" y2="58" stroke="#282828" stroke-width="1.5" />`,
      ``,
      `  <!-- 1. Far Left: HOST CPU -->`,
      `  <rect x="32" y="128" width="124" height="340" fill="#F4F6F8" stroke="#475569" stroke-width="1.5" />`,
      `  <rect x="32" y="128" width="124" height="4" fill="#475569" />`,
      `  <text x="94" y="156" text-anchor="middle" class="sys-chip-title" fill="#1E293B">HOST CPU</text>`,
      `  <line x1="42" y1="168" x2="146" y2="168" stroke="#CBD5E1" stroke-width="1" />`,
      `  <rect x="42" y="184" width="104" height="52" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />`,
      `  <text x="94" y="207" text-anchor="middle" class="sys-col-lbl" fill="#334155">HOST</text>`,
      `  <text x="94" y="222" text-anchor="middle" class="sys-col-lbl" fill="#334155">MEMORY</text>`,
      `  <rect x="42" y="250" width="104" height="52" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />`,
      `  <text x="94" y="273" text-anchor="middle" class="sys-col-lbl" fill="#334155">COLD</text>`,
      `  <text x="94" y="288" text-anchor="middle" class="sys-col-lbl" fill="#334155">WEIGHTS</text>`,
      `  <rect x="42" y="316" width="104" height="52" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1" />`,
      `  <text x="94" y="339" text-anchor="middle" class="sys-col-lbl" fill="#334155">STATIC</text>`,
      `  <text x="94" y="354" text-anchor="middle" class="sys-col-lbl" fill="#334155">COMPILER</text>`,
      `  <text x="94" y="408" text-anchor="middle" class="sys-micro" fill="#475569">PRE-LOAD ONLY</text>`,
      `  <text x="94" y="422" text-anchor="middle" class="sys-micro" fill="#475569">0% HOT-PATH</text>`,
      `  <text x="94" y="436" text-anchor="middle" class="sys-micro" fill="#475569">INTERVENTION</text>`,
      ``,
      `  <!-- 2. PCIe Gen4/Gen5 DMA Arrow -->`,
      `  <text x="213" y="266" text-anchor="middle" class="sys-link-lbl" fill="#282828">PCIe Gen4/Gen5</text>`,
      `  <text x="213" y="280" text-anchor="middle" class="sys-link-lbl" fill="#282828">DMA</text>`,
      `  <line x1="156" y1="298" x2="262" y2="298" stroke="#282828" stroke-width="2.6" marker-end="url(#sys-arr-ink)" />`,
      `  <text x="213" y="318" text-anchor="middle" class="sys-micro" fill="#595959">Weights,</text>`,
      `  <text x="213" y="332" text-anchor="middle" class="sys-micro" fill="#595959">VLIW Binaries,</text>`,
      `  <text x="213" y="346" text-anchor="middle" class="sys-micro" fill="#595959">Tokens</text>`,
      ``,
      `  <!-- 3. LPU CHIP 1 (GATEWAY) -->`,
      renderLpuChip(270, 'LPU CHIP 1 (GATEWAY)'),
      ``,
      `  <!-- 4. Center Bridge: DIRECT C2C LINKS (Two Thick Purple Arrows) -->`,
      `  <text x="759" y="246" text-anchor="middle" class="sys-link-lbl" fill="#7B3FE4">DIRECT C2C</text>`,
      `  <text x="759" y="260" text-anchor="middle" class="sys-link-lbl" fill="#7B3FE4">LINKS</text>`,
      `  <line x1="692" y1="282" x2="818" y2="282" stroke="#7B3FE4" stroke-width="3.5" marker-end="url(#sys-arr-sxm)" />`,
      `  <text x="759" y="315" text-anchor="middle" class="sys-micro" fill="#282828" font-weight="700">200 GB/s – 2.5 TB/s</text>`,
      `  <line x1="826" y1="342" x2="700" y2="342" stroke="#7B3FE4" stroke-width="3.5" marker-end="url(#sys-arr-sxm)" />`,
      `  <text x="759" y="366" text-anchor="middle" class="sys-micro" fill="#595959">Switchless Dragonfly</text>`,
      `  <text x="759" y="381" text-anchor="middle" class="sys-micro" fill="#595959">HAC + DESKEW Sync</text>`,
      ``,
      `  <!-- 5. LPU CHIP 2 (EXPANSION NODE) -->`,
      renderLpuChip(826, 'LPU CHIP 2 (EXPANSION NODE)'),
      ``,
      `  <!-- Footer Band -->`,
      `  <line x1="32" y1="538" x2="1248" y2="538" stroke="#D8D8D8" stroke-width="1" />`,
      `  <text x="32" y="558" class="sys-foot">SOURCE: Abts et al., ISCA 2020 [2] · ISCA 2022 [3] · NVIDIA Groq 3 LPX (2026) [4]</text>`,
      `  <text x="1248" y="558" text-anchor="end" class="sys-foot">SWITCHLESS C2C FABRIC · PLESIOSYNCHRONOUS MULTI-CHIP EXECUTION</text>`,
      `</svg>`,
    ].join('\n');
  }

  // Featured Dark-Slate 16:9 Spatial Dataflow Pipeline Diagram
  function renderDarkSpatialDataflow() {
    const cols = [
      { x: 36, w: 114, cx: 93, label: 'MEM', sub: 'SRAM', fill: '#0F3A3E', stroke: '#2DD4BF', accent: '#5EEAD4' },
      { x: 165, w: 114, cx: 222, label: 'VXM', sub: 'Vector', fill: '#132B4D', stroke: '#60A5FA', accent: '#93C5FD' },
      { x: 294, w: 114, cx: 351, label: 'MXM', sub: 'Matrix', fill: '#432018', stroke: '#F97316', accent: '#FDBA74' },
      { x: 423, w: 114, cx: 480, label: 'SXM', sub: 'Switch', fill: '#2E1B4B', stroke: '#A78BFA', accent: '#C4B5FD' },
      { x: 552, w: 114, cx: 609, label: 'MXM', sub: 'Matrix', fill: '#432018', stroke: '#F97316', accent: '#FDBA74' },
      { x: 681, w: 114, cx: 738, label: 'VXM', sub: 'Vector', fill: '#132B4D', stroke: '#60A5FA', accent: '#93C5FD' },
      { x: 810, w: 114, cx: 867, label: 'MEM', sub: 'SRAM', fill: '#0F3A3E', stroke: '#2DD4BF', accent: '#5EEAD4' },
    ];

    const tracks = [
      { y: 178, dir: 'E', color: '#22D3EE', glow: 'url(#dark-glow-cyan)' },
      { y: 224, dir: 'W', color: '#FBBF24', glow: 'url(#dark-glow-amber)' },
      { y: 270, dir: 'E', color: '#22D3EE', glow: 'url(#dark-glow-cyan)' },
      { y: 316, dir: 'W', color: '#FBBF24', glow: 'url(#dark-glow-amber)' },
      { y: 362, dir: 'E', color: '#22D3EE', glow: 'url(#dark-glow-cyan)' },
    ];

    const chevronPoints = (x, y, dir) =>
      dir === 'E'
        ? `${x - 4},${y - 3.5} ${x + 3},${y} ${x - 4},${y + 3.5}`
        : `${x + 4},${y - 3.5} ${x - 3},${y} ${x + 4},${y + 3.5}`;

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SLIDE_W} ${SLIDE_H}" width="${SLIDE_W}" height="${SLIDE_H}" role="img" aria-label="Groq LPU Spatial Dataflow Pipeline">`,
      `  <defs>`,
      `    <style>`,
      `      .dk-title { font-family: ${FONT_SANS}; font-size: 19px; font-weight: 700; fill: #F8FAFC; letter-spacing: -0.015em; }`,
      `      .dk-col-lbl { font-family: ${FONT_SANS}; font-size: 16px; font-weight: 700; fill: #F8FAFC; letter-spacing: 0.04em; }`,
      `      .dk-col-sub { font-family: ${FONT_SANS}; font-size: 11px; font-weight: 500; fill: #94A3B8; letter-spacing: 0.03em; }`,
      `      .dk-leg { font-family: ${FONT_MONO}; font-size: 9.5px; font-weight: 600; fill: #CBD5E1; letter-spacing: 0.03em; }`,
      `      .dk-pill { font-family: ${FONT_MONO}; font-size: 9.5px; font-weight: 700; fill: #F8FAFC; letter-spacing: 0.02em; }`,
      `      .dk-foot { font-family: ${FONT_MONO}; font-size: 9px; fill: #94A3B8; letter-spacing: 0.03em; }`,
      `    </style>`,
      `    <pattern id="dark-eng-grid" width="24" height="24" patternUnits="userSpaceOnUse">`,
      `      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#1E293B" stroke-width="0.8" />`,
      `    </pattern>`,
      `    <filter id="dark-glow-cyan" x="-10%" y="-80%" width="120%" height="260%">`,
      `      <feGaussianBlur stdDeviation="2.4" result="blur" />`,
      `      <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>`,
      `    </filter>`,
      `    <filter id="dark-glow-amber" x="-10%" y="-80%" width="120%" height="260%">`,
      `      <feGaussianBlur stdDeviation="2.2" result="blur" />`,
      `      <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>`,
      `    </filter>`,
      `    <filter id="dark-glow-active" x="-15%" y="-35%" width="130%" height="170%">`,
      `      <feGaussianBlur stdDeviation="3.2" result="blur" />`,
      `      <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>`,
      `    </filter>`,
      `    <marker id="dk-arr-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#67E8F9" /></marker>`,
      `    <marker id="dk-arr-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#5EEAD4" /></marker>`,
      `    <marker id="dk-arr-white" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#F8FAFC" /></marker>`,
      `  </defs>`,
      `  <!-- Dark Slate Canvas & Subtle Engineering Grid -->`,
      `  <rect x="0" y="0" width="${SLIDE_W}" height="${SLIDE_H}" fill="#0F172A" />`,
      `  <rect x="0" y="0" width="${SLIDE_W}" height="${SLIDE_H}" fill="url(#dark-eng-grid)" opacity="0.55" />`,
      `  <rect x="0.5" y="0.5" width="${SLIDE_W - 1}" height="${SLIDE_H - 1}" fill="none" stroke="#334155" stroke-width="1" />`,
      ``,
      `  <!-- Top Header & Legend -->`,
      `  <text x="36" y="42" class="dk-title">Groq LPU Spatial Dataflow Pipeline</text>`,
      `  <line x1="472" y1="37" x2="494" y2="37" stroke="#22D3EE" stroke-width="2.2" filter="url(#dark-glow-cyan)" />`,
      `  <text x="500" y="40.5" class="dk-leg" fill="#67E8F9">Eastbound →</text>`,
      `  <line x1="604" y1="37" x2="626" y2="37" stroke="#FBBF24" stroke-width="2.2" filter="url(#dark-glow-amber)" />`,
      `  <text x="632" y="40.5" class="dk-leg" fill="#FDE68A">← Westbound</text>`,
      `  <line x1="740" y1="37" x2="762" y2="37" stroke="#F8FAFC" stroke-width="3" filter="url(#dark-glow-active)" />`,
      `  <text x="768" y="40.5" class="dk-leg" fill="#F8FAFC">Highlighted Dataflow</text>`,
      `  <line x1="36" y1="62" x2="924" y2="62" stroke="#334155" stroke-width="1" />`,
      ``,
      `  <!-- Seven Vertical Functional Columns -->`,
      ...cols.map((col) => [
        `  <rect x="${col.x}" y="82" width="${col.w}" height="388" rx="3" fill="${col.fill}" stroke="${col.stroke}" stroke-width="1.3" />`,
        `  <rect x="${col.x}" y="82" width="${col.w}" height="4" rx="1" fill="${col.stroke}" />`,
        `  <line x1="${col.x + 12}" y1="126" x2="${col.x + col.w - 12}" y2="126" stroke="${col.stroke}" stroke-opacity="0.28" stroke-width="1" />`,
        `  <line x1="${col.x + 12}" y1="432" x2="${col.x + col.w - 12}" y2="432" stroke="${col.stroke}" stroke-opacity="0.28" stroke-width="1" />`,
        `  <text x="${col.cx}" y="112" text-anchor="middle" class="dk-col-lbl">${col.label}</text>`,
        `  <text x="${col.cx}" y="454" text-anchor="middle" class="dk-col-sub">${col.sub}</text>`,
      ].join('\n')),
      ``,
      `  <!-- Parallel Glowing Conveyor-Belt Stream Register Tracks -->`,
      ...tracks.map((tr) => {
        const chevrons = [157, 286, 415, 544, 673, 802]
          .map((cx) => `<polyline points="${chevronPoints(cx, tr.y, tr.dir)}" fill="none" stroke="${tr.color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.82" />`)
          .join('');
        return [
          `  <line x1="22" y1="${tr.y}" x2="938" y2="${tr.y}" stroke="${tr.color}" stroke-width="1.8" opacity="0.48" filter="${tr.glow}" />`,
          `  ${chevrons}`,
        ].join('\n');
      }),
      ``,
      `  <!-- HIGHLIGHTED DATAFLOW PATH: MEM -> MXM -> SXM (vertical curve) -> VXM -> MEM -->`,
      `  <!-- 1. Weights dropping from Left MEM into First MXM -->`,
      `  <path d="M 93 146 L 351 146 L 351 170" fill="none" stroke="#5EEAD4" stroke-width="3" stroke-linejoin="round" filter="url(#dark-glow-active)" marker-end="url(#dk-arr-teal)" />`,
      `  <circle cx="93" cy="146" r="4.5" fill="#5EEAD4" stroke="#0F172A" stroke-width="1.5" />`,
      `  <rect x="174" y="135" width="96" height="20" rx="2" fill="#0F172A" stroke="#2DD4BF" stroke-width="1.1" />`,
      `  <text x="222" y="148.5" text-anchor="middle" class="dk-pill" fill="#5EEAD4">Weights W</text>`,
      ``,
      `  <!-- 2. Activations X streaming horizontally through First MXM into SXM, curving smoothly down inside SXM, passing through Right VXM, and writing to Right MEM -->`,
      `  <path d="M 93 178 L 444 178 C 482 178, 478 362, 516 362 L 859 362" fill="none" stroke="#22D3EE" stroke-width="5.5" opacity="0.32" filter="url(#dark-glow-active)" />`,
      `  <path d="M 93 178 L 444 178 C 482 178, 478 362, 516 362 L 859 362" fill="none" stroke="#F8FAFC" stroke-width="2.6" stroke-linecap="round" marker-end="url(#dk-arr-white)" />`,
      ``,
      `  <!-- Key Execution Intersection Nodes -->`,
      `  <circle cx="93" cy="178" r="5" fill="#22D3EE" stroke="#F8FAFC" stroke-width="1.8" filter="url(#dark-glow-cyan)" />`,
      `  <circle cx="351" cy="178" r="6" fill="#F97316" stroke="#F8FAFC" stroke-width="2" filter="url(#dark-glow-active)" />`,
      `  <circle cx="480" cy="270" r="5" fill="#A78BFA" stroke="#F8FAFC" stroke-width="1.8" filter="url(#dark-glow-active)" />`,
      `  <circle cx="738" cy="362" r="5.5" fill="#60A5FA" stroke="#F8FAFC" stroke-width="2" filter="url(#dark-glow-active)" />`,
      `  <circle cx="867" cy="362" r="5.5" fill="#2DD4BF" stroke="#F8FAFC" stroke-width="2" filter="url(#dark-glow-active)" />`,
      ``,
      `  <!-- Crisp Non-Overlapping Dataflow Labels -->`,
      `  <rect x="167" y="191" width="110" height="20" rx="2" fill="#0F172A" stroke="#22D3EE" stroke-width="1.1" />`,
      `  <text x="222" y="204.5" text-anchor="middle" class="dk-pill" fill="#67E8F9">Activations X →</text>`,
      ``,
      `  <rect x="299" y="191" width="104" height="20" rx="2" fill="#0F172A" stroke="#F97316" stroke-width="1.1" />`,
      `  <text x="351" y="204.5" text-anchor="middle" class="dk-pill" fill="#FDBA74">MXM: Y = X · W</text>`,
      ``,
      `  <rect x="427" y="388" width="106" height="22" rx="2" fill="#0F172A" stroke="#A78BFA" stroke-width="1.1" />`,
      `  <text x="480" y="402.5" text-anchor="middle" class="dk-pill" fill="#DDD6FE">SXM Row Switch</text>`,
      ``,
      `  <rect x="685" y="388" width="106" height="22" rx="2" fill="#0F172A" stroke="#60A5FA" stroke-width="1.1" />`,
      `  <text x="738" y="402.5" text-anchor="middle" class="dk-pill" fill="#BFDBFE">Vector Op / Act</text>`,
      ``,
      `  <rect x="814" y="388" width="106" height="22" rx="2" fill="#0F172A" stroke="#2DD4BF" stroke-width="1.1" />`,
      `  <text x="867" y="402.5" text-anchor="middle" class="dk-pill" fill="#99F6E4">Write Result Y</text>`,
      ``,
      `  <!-- Footer Band -->`,
      `  <line x1="36" y1="494" x2="924" y2="494" stroke="#334155" stroke-width="1" />`,
      `  <text x="36" y="514" class="dk-foot">SOURCE: Abts et al., ISCA 2020 [2] · Groq Blog [1]</text>`,
      `  <text x="924" y="514" text-anchor="end" class="dk-foot">32E / 32W STREAM REGISTERS · DETERMINISTIC SPATIAL STREAMING</text>`,
      `</svg>`,
    ].join('\n');
  }

  // ---------------------------------------------------------------------------
  // 4. Panel 00 Live Floorplan Slide SVG Builder
  // ---------------------------------------------------------------------------
  function buildPanel00SlideSvg(bgHex) {
    const surface = bgHex === null ? 'none' : C.white;
    const liveSvg =
      document.getElementById('arch-floorplan-svg') ||
      document.querySelector('.panel--arch .arch-schematic svg');

    let floorplanInner = '';
    if (liveSvg) {
      floorplanInner = liveSvg.innerHTML;
    } else {
      floorplanInner = `<text x="280" y="70" text-anchor="middle" class="mono-bold">20-SLICE INVERTED TILE SCHEMATIC</text>`;
    }

    const body = `
    <!-- Embedded Live Panel 00 Floorplan Schematic -->
    <rect x="36" y="72" width="888" height="224" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="52" y="92" class="sec-head">20-SLICE SYMMETRIC INVERTED TILE FLOORPLAN (W → E / E → W)</text>
    <text x="908" y="92" text-anchor="end" class="mono-sm">320-LANE SIMD · 0% ARBITRATION</text>
    <svg x="52" y="100" width="856" height="186" viewBox="0 0 560 132">
      ${floorplanInner}
    </svg>

    <!-- Bottom Row: 5 Functional Units + Flat Memory Hierarchy -->
    <rect x="36" y="308" width="536" height="182" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="50" y="328" class="sec-head">FUNCTIONAL NODES</text>
    <line x1="50" y1="336" x2="558" y2="336" stroke="${C.hairlineSoft}" stroke-width="1" />
    ${[
      { b: 'MEM', c: C.MEM, n: 'On-Chip SRAM Slices', s: '~230 MB/die · 80–150 TB/s · Zero cache tags' },
      { b: 'MXM', c: C.MXM, n: 'Matrix Execution Modules', s: 'Systolic 2D GEMM fed directly from stream regs' },
      { b: 'VXM', c: C.VXM, n: 'Vector Execution Modules', s: '320-lane SIMD ALU for RMSNorm, RoPE, Softmax' },
      { b: 'SXM', c: C.SXM, n: 'Switch Execution Modules', s: 'Lane permutation, transpose &amp; East↔West U-turn' },
      { b: 'ICU', c: C.ICU, n: 'Instruction Control Units', s: 'N/S static VLIW waves · 0% runtime arbitration' },
    ].map((u, i) => {
      const y = 346 + i * 28;
      return `
      <rect x="50" y="${y}" width="38" height="18" fill="${u.c}" />
      <text x="69" y="${y + 12.5}" text-anchor="middle" class="tag" fill="${C.white}">${u.b}</text>
      <text x="98" y="${y + 12.5}" class="lbl">${u.n}</text>
      <text x="556" y="${y + 12.5}" text-anchor="end" class="mono-sm">${u.s}</text>`;
    }).join('')}

    <!-- Right: Flat 3-Tier Memory Hierarchy -->
    <rect x="586" y="308" width="338" height="182" fill="${surface}" stroke="${C.hairline}" stroke-width="1" />
    <text x="600" y="328" class="sec-head">FLAT MEMORY HIERARCHY</text>
    <line x1="600" y1="336" x2="910" y2="336" stroke="${C.hairlineSoft}" stroke-width="1" />
    ${[
      { id: 'TIER 0', c: C.MXM, name: 'Stream Registers (S00–S31)', desc: '320-lane conveyor · 0 SRAM spill' },
      { id: 'TIER 1', c: C.MEM, name: 'Distributed SRAM (MEM)', desc: '~230–500 MB/chip · 80–150 TB/s' },
      { id: 'TIER 2', c: C.SXM, name: 'Switchless C2C Rack Pool', desc: 'HAC-synchronized · 5 clk hop' },
    ].map((t, i) => {
      const y = 346 + i * 46;
      return `
      <rect x="600" y="${y}" width="310" height="38" fill="${C.white}" stroke="${C.hairline}" stroke-width="1" />
      <rect x="600" y="${y}" width="4" height="38" fill="${t.c}" />
      <text x="612" y="${y + 15}" class="mono-bold" fill="${t.c}">${t.id} · ${t.name}</text>
      <text x="612" y="${y + 30}" class="mono-sm">${t.desc}</text>`;
    }).join('')}
    `;

    return wrapSlideSvg({
      badge: 'PANEL 00 · ARCH',
      title: 'LPU Architecture: Functional Nodes & Flat Memory Hierarchy',
      rightTag: 'NO L1/L2/L3 CACHE',
      footerLeft: 'SOURCE: Abts et al., ISCA 2020/2022 [2][3] · NVIDIA Groq 3 LPX (2026) [4]',
      footerRight: 'HOST DRAM / PCIE: COLD PATH ONLY',
      bgHex,
      body,
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Export Settings & Conversion Utilities (SVG -> Blob -> Hi-Res PNG)
  // ---------------------------------------------------------------------------
  function getExportSettings(overrides = {}) {
    const bgSelect = document.getElementById('export-bg-select');
    const scaleSelect = document.getElementById('export-scale-select');

    const bgKey = overrides.bg || (bgSelect ? bgSelect.value : 'white') || 'white';
    const bgHex = Object.prototype.hasOwnProperty.call(BG_MAP, bgKey) ? BG_MAP[bgKey] : C.white;
    const rawScale = overrides.scale !== undefined ? overrides.scale : scaleSelect ? Number(scaleSelect.value) : 2;
    const scale = rawScale === 3 ? 3 : 2;

    return { bgKey, bgHex, scale };
  }

  function setStatus(msg) {
    const el = document.getElementById('export-status');
    if (el) el.textContent = msg;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function svgStringToPngBlob(svgString, width, height, scale, bgHex) {
    return new Promise((resolve, reject) => {
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        try {
          const outW = Math.round(width * scale);
          const outH = Math.round(height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d');
          if (bgHex) {
            ctx.fillStyle = bgHex;
            ctx.fillRect(0, 0, outW, outH);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, outW, outH);
          URL.revokeObjectURL(url);
          canvas.toBlob(
            (pngBlob) => {
              if (!pngBlob) {
                reject(new Error('Failed to encode PNG blob'));
                return;
              }
              resolve({ blob: pngBlob, width: outW, height: outH });
            },
            'image/png'
          );
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to rasterize SVG into Image'));
      };
      img.src = url;
    });
  }

  // Compose a live HTML5 <canvas> (Panel 01 or 02) onto a crisp 16:9 slide PNG
  function exportCanvasAsSlidePng({ sourceCanvas, badge, title, rightTag, footerText, sourceText, bgHex, scale }) {
    return new Promise((resolve, reject) => {
      if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
        reject(new Error('Source canvas is not ready'));
        return;
      }
      const outW = SLIDE_W * scale;
      const outH = SLIDE_H * scale;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');

      ctx.save();
      ctx.scale(scale, scale);

      // Background
      if (bgHex) {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
      }

      // Minimal Editorial Header (matches /v3.css)
      ctx.fillStyle = C.ink;
      ctx.font = `700 18px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 36, 34);

      if (rightTag || badge) {
        ctx.fillStyle = C.muted;
        ctx.font = `700 10px ${FONT_MONO}`;
        ctx.textAlign = 'right';
        ctx.fillText(rightTag ? `${badge} · ${rightTag}` : badge, 924, 34);
      }

      // Header rule
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(36, 54);
      ctx.lineTo(924, 54);
      ctx.stroke();

      // Canvas Frame (contain fit inside x:36..924, y:66..482)
      const frameX = 36;
      const frameY = 66;
      const frameW = 888;
      const frameH = 416;

      // Pure white backdrop when not transparent
      if (bgHex) {
        ctx.fillStyle = C.white;
        ctx.fillRect(frameX, frameY, frameW, frameH);
      }

      const srcAspect = sourceCanvas.width / sourceCanvas.height;
      const dstAspect = frameW / frameH;
      let drawW = frameW;
      let drawH = frameH;
      let drawX = frameX;
      let drawY = frameY;

      if (srcAspect > dstAspect) {
        drawH = frameW / srcAspect;
        drawY = frameY + (frameH - drawH) / 2;
      } else {
        drawW = frameH * srcAspect;
        drawX = frameX + (frameW - drawW) / 2;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sourceCanvas, drawX, drawY, drawW, drawH);

      // Hairline border around frame
      ctx.strokeStyle = C.hairline;
      ctx.lineWidth = 1;
      ctx.strokeRect(frameX + 0.5, frameY + 0.5, frameW - 1, frameH - 1);

      // Footer hairline & readout
      ctx.beginPath();
      ctx.moveTo(36, 498);
      ctx.lineTo(924, 498);
      ctx.stroke();

      ctx.fillStyle = C.muted;
      ctx.font = `600 9.5px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxChars = sourceText ? 74 : 112;
      const cleanFooter = footerText.length > maxChars ? footerText.slice(0, maxChars - 1) + '…' : footerText;
      ctx.fillText(cleanFooter, 36, 516);

      ctx.fillStyle = C.subtle;
      ctx.textAlign = 'right';
      ctx.fillText(sourceText || `GROQ LPU · ${outW}×${outH}`, 924, 516);

      ctx.restore();

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to export panel canvas PNG'));
            return;
          }
          resolve({ blob, width: outW, height: outH });
        },
        'image/png'
      );
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Public Export APIs (Slide Graphics + Live Panels)
  // ---------------------------------------------------------------------------
  async function exportSlideGraphic(id, format = 'svg', options = {}) {
    const graphic = SLIDE_GRAPHICS.find((g) => g.id === id);
    if (!graphic) {
      throw new Error(`Unknown slide graphic id: ${id}`);
    }
    const { bgKey, bgHex, scale } = getExportSettings(options);
    const effectiveBgHex = graphic.fixedBg || bgHex;
    const effectiveBgLabel = graphic.fixedBg ? 'dark-slate' : bgKey;
    const svgW = graphic.width || SLIDE_W;
    const svgH = graphic.height || SLIDE_H;
    const shouldDownload = options.download !== false;
    const svgString = graphic.renderSvg(effectiveBgHex);

    if (format === 'svg') {
      const filename = `${graphic.filename}.svg`;
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      if (shouldDownload) triggerDownload(blob, filename);
      setStatus(`Exported ${filename} (vector SVG, ${effectiveBgLabel})`);
      return { id, format: 'svg', filename, size: blob.size, width: svgW, height: svgH, svgString, blob };
    }

    if (format === 'png') {
      const { blob, width, height } = await svgStringToPngBlob(svgString, svgW, svgH, scale, effectiveBgHex);
      const filename = `${graphic.filename}-${scale}x.png`;
      if (shouldDownload) triggerDownload(blob, filename);
      setStatus(`Exported ${filename} (${width}×${height}, ${effectiveBgLabel})`);
      return { id, format: 'png', filename, size: blob.size, width, height, blob };
    }

    throw new Error(`Unsupported export format: ${format}`);
  }

  async function exportLivePanel(panelKey, format = 'png', options = {}) {
    const key = String(panelKey).toLowerCase();
    const { bgKey, bgHex, scale } = getExportSettings(options);
    const shouldDownload = options.download !== false;

    // Panel 00: Architecture Floorplan
    if (key === 'p0' || key === '00' || key === 'arch') {
      const svgString = buildPanel00SlideSvg(bgHex);
      if (format === 'svg') {
        const filename = 'panel-00-lpu-architecture.svg';
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        if (shouldDownload) triggerDownload(blob, filename);
        setStatus(`Exported ${filename} (vector SVG, ${bgKey})`);
        return { panelKey: 'p0', format: 'svg', filename, size: blob.size, width: SLIDE_W, height: SLIDE_H, svgString, blob };
      }
      const { blob, width, height } = await svgStringToPngBlob(svgString, SLIDE_W, SLIDE_H, scale, bgHex);
      const filename = `panel-00-lpu-architecture-${scale}x.png`;
      if (shouldDownload) triggerDownload(blob, filename);
      setStatus(`Exported ${filename} (${width}×${height}, ${bgKey})`);
      return { panelKey: 'p0', format: 'png', filename, size: blob.size, width, height, blob };
    }

    // Panel 01: Compiler Rearrangement & Packing Canvas
    if (key === 'p1' || key === '01' || key === 'compiler') {
      const canvas = document.getElementById('compiler-canvas');
      const activeStageBtn = document.querySelector('#btn-stage-dag.active, #btn-stage-pack.active, #btn-stage-packed.active');
      const stageLabel = activeStageBtn ? activeStageBtn.textContent.trim() : 'Compiled Schedule';
      const readoutEl = document.getElementById('compiler-selection-readout');
      const readout = readoutEl ? readoutEl.textContent.trim() : '2D Spatio-Temporal Static Schedule';

      const { blob, width, height } = await exportCanvasAsSlidePng({
        sourceCanvas: canvas,
        badge: 'PANEL 01 · COMPILER',
        title: 'Compiler Rearrangement & 2D Spatio-Temporal Packing',
        rightTag: stageLabel.toUpperCase(),
        footerText: `STAGE: ${stageLabel} · ${readout}`,
        sourceText: 'SOURCE: Abts et al., ISCA 2020 [2] · NVIDIA Groq 3 LPX (2026) [4]',
        bgHex,
        scale,
      });
      const slug = stageLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const filename = `panel-01-compiler-${slug || 'schedule'}-${scale}x.png`;
      if (shouldDownload) triggerDownload(blob, filename);
      setStatus(`Exported ${filename} (${width}×${height}, ${bgKey})`);
      return { panelKey: 'p1', format: 'png', filename, size: blob.size, width, height, blob };
    }

    // Panel 02: Cycle-Accurate LPU Die / 4-Chip C2C Ring Canvas
    if (key === 'p2' || key === '02' || key === 'lpu') {
      const canvas = document.getElementById('lpu-canvas');
      const ringBtn = document.getElementById('btn-mode-ring');
      const isRing = ringBtn && (ringBtn.classList.contains('active') || ringBtn.getAttribute('aria-pressed') === 'true');
      const modeLabel = isRing ? '4-Chip C2C Ring' : 'Single LPU Die';

      const cycleTxt = (document.getElementById('readout-cycle')?.textContent || 'T = 00 / 64').trim();
      const streamsTxt = (document.getElementById('readout-streams')?.textContent || 'IDLE').trim();
      const bwTxt = (document.getElementById('readout-sram-bw')?.textContent || '0.0 TB/s').trim();
      const overheadTxt = (document.getElementById('readout-overhead')?.textContent || '0%').trim();
      const jitterTxt = (document.getElementById('readout-jitter')?.textContent || '0.00 ns').trim();

      const { blob, width, height } = await exportCanvasAsSlidePng({
        sourceCanvas: canvas,
        badge: 'PANEL 02 · LPU SIM',
        title: 'Cycle-Accurate LPU Die & Plesiosynchronous Rack Visualizer',
        rightTag: `${modeLabel.toUpperCase()} · ${cycleTxt}`,
        footerText: `${cycleTxt} | STREAMS: ${streamsTxt} | BW: ${bwTxt} | JITTER: ${jitterTxt}`,
        sourceText: 'SOURCE: Abts et al., ISCA 2020/2022 [2][3]',
        bgHex,
        scale,
      });
      const cycleSlug = cycleTxt.replace(/[^0-9]+/g, '-').replace(/^-|-$/g, '') || '00';
      const modeSlug = isRing ? 'c2c-ring' : 'single-die';
      const filename = `panel-02-lpu-${modeSlug}-t${cycleSlug}-${scale}x.png`;
      if (shouldDownload) triggerDownload(blob, filename);
      setStatus(`Exported ${filename} (${width}×${height}, ${bgKey})`);
      return { panelKey: 'p2', format: 'png', filename, size: blob.size, width, height, blob };
    }

    throw new Error(`Unknown live panel key: ${panelKey}`);
  }

  // ---------------------------------------------------------------------------
  // 7. DOM Rendering & Event Binding
  // ---------------------------------------------------------------------------
  function renderSlideCards() {
    const grid = document.getElementById('slide-graphics-grid');
    if (!grid) return;

    const { bgHex } = getExportSettings();
    grid.innerHTML = '';

    SLIDE_GRAPHICS.filter((g) => !g.featuredOnly).forEach((g) => {
      const card = document.createElement('article');
      card.className = 'slide-card';
      card.dataset.slideId = g.id;

      const refLinks = (g.refs || [])
        .map((n) => `<a href="#ref-${n}" class="cite-link">[${n}]</a>`)
        .join(' ');

      card.innerHTML = `
        <div class="slide-card-header">
          <h3 class="slide-card-title">${escXml(g.title)}</h3>
          <span class="slide-card-badge">${escXml(g.slideRef)}</span>
        </div>
        <div class="slide-preview" data-preview-id="${escXml(g.id)}">
          ${g.renderSvg(bgHex)}
        </div>
        <div class="slide-card-footer">
          <p class="slide-card-caption">${escXml(g.subtitle)} <span class="slide-card-refs mono-readout">· Sources: ${refLinks}</span></p>
          <div class="slide-actions">
            <button type="button" class="slide-export-btn" data-id="${escXml(g.id)}" data-fmt="svg">Export SVG</button>
            <button type="button" class="slide-export-btn" data-id="${escXml(g.id)}" data-fmt="png">Export PNG</button>
          </div>
        </div>
      `;

      grid.appendChild(card);
    });

    // Delegate click handlers for individual card SVG/PNG buttons
    grid.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('.slide-export-btn');
      if (!btn) return;
      const id = btn.dataset.id;
      const fmt = btn.dataset.fmt;
      btn.disabled = true;
      try {
        await exportSlideGraphic(id, fmt);
      } catch (err) {
        setStatus(`Export error (${id}): ${err.message}`);
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderDarkDiagram() {
    const container = document.getElementById('dark-diagram-preview');
    if (!container) return;
    container.innerHTML = renderDarkSpatialDataflow();
  }

  function renderSystemDiagram() {
    const container = document.getElementById('system-diagram-preview');
    if (!container) return;
    const { bgHex } = getExportSettings();
    container.innerHTML = renderEndToEndSystem(bgHex);
  }

  function renderDragonflyDiagram() {
    const container = document.getElementById('dragonfly-diagram-preview');
    if (!container) return;
    const { bgHex } = getExportSettings();
    container.innerHTML = renderDragonflyHierarchy(bgHex);
  }

  function refreshPreviewBackgrounds() {
    const { bgHex, bgKey } = getExportSettings();
    const previews = document.querySelectorAll('.slide-preview[data-preview-id]');
    previews.forEach((box) => {
      const id = box.dataset.previewId;
      const g = SLIDE_GRAPHICS.find((item) => item.id === id);
      if (g) {
        box.innerHTML = g.renderSvg(bgHex);
      }
      box.classList.toggle('slide-preview--transparent', bgKey === 'transparent');
    });
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function batchExportAll(format) {
    const btnSvg = document.getElementById('btn-export-all-svg');
    const btnPng = document.getElementById('btn-export-all-png');
    if (btnSvg) btnSvg.disabled = true;
    if (btnPng) btnPng.disabled = true;

    try {
      for (let i = 0; i < SLIDE_GRAPHICS.length; i += 1) {
        const g = SLIDE_GRAPHICS[i];
        setStatus(`Exporting ${i + 1}/${SLIDE_GRAPHICS.length}: ${g.filename}.${format}…`);
        await exportSlideGraphic(g.id, format);
        if (i < SLIDE_GRAPHICS.length - 1) {
          await delay(260);
        }
      }
      setStatus(`Batch complete · ${SLIDE_GRAPHICS.length} ${format.toUpperCase()} slide graphics downloaded`);
    } catch (err) {
      setStatus(`Batch export interrupted: ${err.message}`);
    } finally {
      if (btnSvg) btnSvg.disabled = false;
      if (btnPng) btnPng.disabled = false;
    }
  }

  function bindControls() {
    // Live panel header export buttons
    const bindBtn = (id, handler) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', async () => {
        el.disabled = true;
        try {
          await handler();
        } catch (err) {
          setStatus(`Export failed: ${err.message}`);
        } finally {
          el.disabled = false;
        }
      });
    };

    bindBtn('btn-export-p0-svg', () => exportLivePanel('p0', 'svg'));
    bindBtn('btn-export-p0-png', () => exportLivePanel('p0', 'png'));
    bindBtn('btn-export-p1-png', () => exportLivePanel('p1', 'png'));
    bindBtn('btn-export-p2-png', () => exportLivePanel('p2', 'png'));
    bindBtn('btn-export-dark-svg', () => exportSlideGraphic('slide-dark-spatial-dataflow', 'svg'));
    bindBtn('btn-export-dark-png', () => exportSlideGraphic('slide-dark-spatial-dataflow', 'png'));
    bindBtn('btn-export-system-svg', () => exportSlideGraphic('slide-end-to-end-system', 'svg'));
    bindBtn('btn-export-system-png', () => exportSlideGraphic('slide-end-to-end-system', 'png'));
    bindBtn('btn-export-dragonfly-svg', () => exportSlideGraphic('slide-dragonfly-hierarchy', 'svg'));
    bindBtn('btn-export-dragonfly-png', () => exportSlideGraphic('slide-dragonfly-hierarchy', 'png'));

    // Global toolbar controls
    const bgSelect = document.getElementById('export-bg-select');
    if (bgSelect) {
      bgSelect.addEventListener('change', () => {
        refreshPreviewBackgrounds();
        const { bgKey, scale } = getExportSettings();
        setStatus(`Preview updated · bg: ${bgKey} · PNG: ${SLIDE_W * scale}×${SLIDE_H * scale}`);
      });
    }

    const scaleSelect = document.getElementById('export-scale-select');
    if (scaleSelect) {
      scaleSelect.addEventListener('change', () => {
        const { bgKey, scale } = getExportSettings();
        setStatus(`Resolution set · ${scale}× (${SLIDE_W * scale}×${SLIDE_H * scale}) · bg: ${bgKey}`);
      });
    }

    const btnAllSvg = document.getElementById('btn-export-all-svg');
    if (btnAllSvg) {
      btnAllSvg.addEventListener('click', () => batchExportAll('svg'));
    }

    const btnAllPng = document.getElementById('btn-export-all-png');
    if (btnAllPng) {
      btnAllPng.addEventListener('click', () => batchExportAll('png'));
    }
  }

  function init() {
    renderSlideCards();
    renderDarkDiagram();
    renderSystemDiagram();
    renderDragonflyDiagram();
    bindControls();
    const gridCount = SLIDE_GRAPHICS.filter((g) => !g.featuredOnly).length;
    setStatus(`Ready · ${gridCount} slide graphics + 3 live panels`);
  }

  // Expose API on window.GroqLPU without clobbering existing properties
  window.GroqLPU = window.GroqLPU || {};
  window.GroqLPU.SLIDE_GRAPHICS = SLIDE_GRAPHICS;
  window.GroqLPU.exportSlideGraphic = exportSlideGraphic;
  window.GroqLPU.exportLivePanel = exportLivePanel;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
