/**
 * Groq LPU Compiler Rearrangement & Tetris Packing Visualizer
 * Zero-dependency ES6+ HTML5 Canvas module.
 *
 * Exports shared contract on `window.GroqLPU`:
 *   - SLICE_LAYOUT: 20 vertical functional slices (Inverted Tile Layout)
 *   - SCHEDULE:     Cycle-exact compiled Transformer layer blocks (T = 0..64)
 *   - selectBlock(block): Selects a block and dispatches `groq:block-select`
 *
 * Listens for:
 *   - `groq:cycle-change` ({ detail: { cycle } }) to render live playhead
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 1. Dieter Rams / Braun Industrial Palette & Typography
  // ---------------------------------------------------------------------------
  const COLORS = {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceAlt: '#FAFAFA',
    hairline: '#D8D8D8',
    hairlineSubtle: '#EAEAEA',
    ink: '#282828',
    inkMuted: '#595959',
    inkFaint: '#8A8A8A',
    MEM: '#1D5FD6',
    MXM: '#0F8A5F',
    VXM: '#C87A0A',
    SXM: '#7B3FE4',
    ICU: '#D63B2F',
  };

  const UNIT_FILL = {
    MEM: 'rgba(29, 95, 214, 0.13)',
    MXM: 'rgba(15, 138, 95, 0.14)',
    VXM: 'rgba(200, 122, 10, 0.14)',
    SXM: 'rgba(123, 63, 228, 0.14)',
    ICU: 'rgba(214, 59, 47, 0.14)',
  };

  const UNIT_BAND_TINT = {
    MEM: 'rgba(29, 95, 214, 0.035)',
    MXM: 'rgba(15, 138, 95, 0.035)',
    VXM: 'rgba(200, 122, 10, 0.035)',
    SXM: 'rgba(123, 63, 228, 0.045)',
  };

  const FONT_MONO =
    'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Monaco, Consolas, monospace';
  const FONT_SANS =
    '"Helvetica Neue", Helvetica, Arial, sans-serif';

  const MAX_CYCLES = 64;
  const NUM_SLICES = 20;

  // ---------------------------------------------------------------------------
  // 2. Shared Contract: SLICE_LAYOUT (20 Vertical Functional Slices)
  // ---------------------------------------------------------------------------
  const SLICE_LAYOUT = [
    { index: 0,  unit: 'MEM', side: 'W', label: 'MEM-W0' },
    { index: 1,  unit: 'MEM', side: 'W', label: 'MEM-W1' },
    { index: 2,  unit: 'VXM', side: 'W', label: 'VXM-W0' },
    { index: 3,  unit: 'VXM', side: 'W', label: 'VXM-W1' },
    { index: 4,  unit: 'MXM', side: 'W', label: 'MXM-W0' },
    { index: 5,  unit: 'MXM', side: 'W', label: 'MXM-W1' },
    { index: 6,  unit: 'MXM', side: 'W', label: 'MXM-W2' },
    { index: 7,  unit: 'MXM', side: 'W', label: 'MXM-W3' },
    { index: 8,  unit: 'SXM', side: 'C', label: 'SXM-0' },
    { index: 9,  unit: 'SXM', side: 'C', label: 'SXM-1' },
    { index: 10, unit: 'SXM', side: 'C', label: 'SXM-2' },
    { index: 11, unit: 'SXM', side: 'C', label: 'SXM-3' },
    { index: 12, unit: 'MXM', side: 'E', label: 'MXM-E0' },
    { index: 13, unit: 'MXM', side: 'E', label: 'MXM-E1' },
    { index: 14, unit: 'MXM', side: 'E', label: 'MXM-E2' },
    { index: 15, unit: 'MXM', side: 'E', label: 'MXM-E3' },
    { index: 16, unit: 'VXM', side: 'E', label: 'VXM-E0' },
    { index: 17, unit: 'VXM', side: 'E', label: 'VXM-E1' },
    { index: 18, unit: 'MEM', side: 'E', label: 'MEM-E0' },
    { index: 19, unit: 'MEM', side: 'E', label: 'MEM-E1' },
  ];

  const SLICE_GROUPS = [
    { unit: 'MEM', side: 'W', start: 0,  end: 1,  title: 'MEM W' },
    { unit: 'VXM', side: 'W', start: 2,  end: 3,  title: 'VXM W' },
    { unit: 'MXM', side: 'W', start: 4,  end: 7,  title: 'MXM W' },
    { unit: 'SXM', side: 'C', start: 8,  end: 11, title: 'SXM'   },
    { unit: 'MXM', side: 'E', start: 12, end: 15, title: 'MXM E' },
    { unit: 'VXM', side: 'E', start: 16, end: 17, title: 'VXM E' },
    { unit: 'MEM', side: 'E', start: 18, end: 19, title: 'MEM E' },
  ];

  // ---------------------------------------------------------------------------
  // 3. Stage 1 Input Computation Graph (Unscheduled DAG Nodes & Edges)
  // ---------------------------------------------------------------------------
  const DAG_NODES = [
    {
      id: 'dag-in',
      title: 'Input Tensor X',
      sub: '[1 × 128 × 320] FP16',
      unit: 'MEM',
      badge: 'SRAM TENSOR',
      nx: 0.08,
      ny: 0.48,
      nw: 0.125,
      nh: 0.24,
    },
    {
      id: 'dag-qkv',
      title: 'QKV MatMul',
      sub: 'X · [W_q, W_k, W_v]',
      unit: 'MXM',
      badge: 'UNSCHED · 12 clk',
      nx: 0.245,
      ny: 0.28,
      nw: 0.145,
      nh: 0.25,
    },
    {
      id: 'dag-rope',
      title: 'RoPE / Scale',
      sub: 'Rotary Pos + 1/√d_k',
      unit: 'VXM',
      badge: 'UNSCHED · 8 clk',
      nx: 0.425,
      ny: 0.20,
      nw: 0.14,
      nh: 0.23,
    },
    {
      id: 'dag-sxm',
      title: 'SXM Transpose',
      sub: 'Permute Kᵀ & Heads',
      unit: 'SXM',
      badge: 'PERMUTE · 8 clk',
      nx: 0.425,
      ny: 0.62,
      nw: 0.14,
      nh: 0.23,
    },
    {
      id: 'dag-softmax',
      title: 'QKᵀ & Softmax',
      sub: 'Attn(Q,K) · V',
      unit: 'VXM',
      badge: 'UNSCHED · 14 clk',
      nx: 0.605,
      ny: 0.34,
      nw: 0.145,
      nh: 0.26,
    },
    {
      id: 'dag-out-mm',
      title: 'Output MatMul',
      sub: 'Concat · W_o + Res',
      unit: 'MXM',
      badge: 'UNSCHED · 10 clk',
      nx: 0.775,
      ny: 0.48,
      nw: 0.135,
      nh: 0.25,
    },
    {
      id: 'dag-out',
      title: 'Output Tensor Y',
      sub: '[1 × 128 × 320] FP16',
      unit: 'MEM',
      badge: 'SRAM COMMIT',
      nx: 0.925,
      ny: 0.48,
      nw: 0.115,
      nh: 0.24,
    },
  ];

  const DAG_EDGES = [
    { from: 'dag-in',      to: 'dag-qkv',     label: 'X_in' },
    { from: 'dag-qkv',     to: 'dag-rope',    label: 'Q, K' },
    { from: 'dag-qkv',     to: 'dag-sxm',     label: 'V, K' },
    { from: 'dag-rope',    to: 'dag-softmax', label: 'Q_rot' },
    { from: 'dag-sxm',     to: 'dag-softmax', label: 'Kᵀ' },
    { from: 'dag-softmax', to: 'dag-out-mm',  label: 'Attn·V' },
    { from: 'dag-in',      to: 'dag-out-mm',  label: 'Residual X', curved: true },
    { from: 'dag-out-mm',  to: 'dag-out',     label: 'Y_out' },
  ];

  // ---------------------------------------------------------------------------
  // 4. Shared Contract: SCHEDULE (Cycle-Exact 2D Tetris Packing, T = 0..64)
  // ---------------------------------------------------------------------------
  const SCHEDULE = [
    // --- Phase 1: Input Activation, RMSNorm, Weight Fetch & QKV MatMul ---
    {
      id: 'b01',
      dagId: 'dag-in',
      op: 'X_in Stream',
      stage: 'Input',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 0,
      tEnd: 8,
      streamId: 0,
      dir: 'E',
      isUTurn: false,
      currentAmps: 24,
      label: 'X_in Fetch',
      desc: 'West SRAM streams input activations X onto Eastbound Stream S00 with zero cache arbitration.',
    },
    {
      id: 'b02',
      dagId: 'dag-in',
      op: 'W_qkv Fetch',
      stage: 'QKV MatMul',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 8,
      tEnd: 16,
      streamId: 2,
      dir: 'E',
      isUTurn: false,
      currentAmps: 28,
      label: 'W_qkv Read',
      desc: 'West SRAM dispatches Q/K projection weight tiles onto Stream S02 aligned to MXM-W arrival.',
    },
    {
      id: 'b03',
      dagId: 'dag-in',
      op: 'RMSNorm',
      stage: 'Input',
      unit: 'VXM',
      sliceStart: 2,
      sliceEnd: 3,
      tStart: 4,
      tEnd: 10,
      streamId: 0,
      dir: 'E',
      isUTurn: false,
      currentAmps: 34,
      label: 'RMSNorm',
      desc: 'West VXM normalizes X_in directly from Stream S00 in-flight without touching SRAM.',
    },
    {
      id: 'b04',
      dagId: 'dag-qkv',
      op: 'QKV MatMul (Q,K)',
      stage: 'QKV MatMul',
      unit: 'MXM',
      sliceStart: 4,
      sliceEnd: 7,
      tStart: 8,
      tEnd: 20,
      streamId: 4,
      dir: 'E',
      isUTurn: false,
      currentAmps: 118,
      label: 'Q/K MatMul',
      desc: 'West MXM computes Q and K projections via 320-lane systolic MACs; outputs chain onto Stream S04.',
    },
    {
      id: 'b05',
      dagId: 'dag-qkv',
      op: 'W_v Fetch',
      stage: 'QKV MatMul',
      unit: 'MEM',
      sliceStart: 18,
      sliceEnd: 19,
      tStart: 8,
      tEnd: 16,
      streamId: 6,
      dir: 'W',
      isUTurn: false,
      currentAmps: 26,
      label: 'W_v Fetch',
      desc: 'East SRAM feeds V-projection weights Westbound on Stream S06 to meet East MXM.',
    },
    {
      id: 'b06',
      dagId: 'dag-qkv',
      op: 'QKV MatMul (V)',
      stage: 'QKV MatMul',
      unit: 'MXM',
      sliceStart: 12,
      sliceEnd: 15,
      tStart: 12,
      tEnd: 24,
      streamId: 6,
      dir: 'E',
      isUTurn: false,
      currentAmps: 112,
      label: 'V MatMul',
      desc: 'East MXM computes V projection in parallel with West MXM, saturating both hemispheres.',
    },

    // --- Phase 2: RoPE / Scale & SXM Transpose ---
    {
      id: 'b07',
      dagId: 'dag-rope',
      op: 'RoPE / Scale',
      stage: 'RoPE / Scale',
      unit: 'VXM',
      sliceStart: 2,
      sliceEnd: 3,
      tStart: 18,
      tEnd: 26,
      streamId: 8,
      dir: 'W',
      isUTurn: true,
      currentAmps: 44,
      label: 'RoPE U-Turn',
      desc: 'Compiler inserts East-to-West U-turn on Stream S08 so Q/K partial sums re-enter West VXM for Rotary Embeddings.',
    },
    {
      id: 'b08',
      dagId: 'dag-sxm',
      op: 'SXM Transpose Kᵀ',
      stage: 'SXM Transpose',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 20,
      tEnd: 28,
      streamId: 10,
      dir: 'E',
      isUTurn: false,
      currentAmps: 52,
      label: 'SXM Kᵀ',
      desc: 'Center SXM switch permutes K vector lanes into transposed Kᵀ layout on Stream S10 in 8 deterministic cycles.',
    },
    {
      id: 'b09',
      dagId: 'dag-rope',
      op: 'V-Scale / Quant',
      stage: 'RoPE / Scale',
      unit: 'VXM',
      sliceStart: 16,
      sliceEnd: 17,
      tStart: 22,
      tEnd: 30,
      streamId: 11,
      dir: 'E',
      isUTurn: false,
      currentAmps: 36,
      label: 'V-Scale',
      desc: 'East VXM applies head scaling to V activations chained directly from East MXM.',
    },
    {
      id: 'b10',
      dagId: 'dag-qkv',
      op: 'K-Pipe Tile 2',
      stage: 'QKV MatMul',
      unit: 'MXM',
      sliceStart: 4,
      sliceEnd: 7,
      tStart: 24,
      tEnd: 36,
      streamId: 5,
      dir: 'E',
      isUTurn: false,
      currentAmps: 98,
      label: 'Q/K Pipe-2',
      desc: 'Pipelined second micro-tile of Q/K MatMul fills West MXM while East MXM begins attention scores.',
    },
    {
      id: 'b11',
      dagId: 'dag-in',
      op: 'KV Cache Stage',
      stage: 'RoPE / Scale',
      unit: 'MEM',
      sliceStart: 18,
      sliceEnd: 19,
      tStart: 24,
      tEnd: 32,
      streamId: 14,
      dir: 'E',
      isUTurn: false,
      currentAmps: 24,
      label: 'KV Stage',
      desc: 'East SRAM commits scaled V tile to on-chip KV cache at deterministic address offset.',
    },
    {
      id: 'b12',
      dagId: 'dag-sxm',
      op: 'SXM Q-Align',
      stage: 'SXM Transpose',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 28,
      tEnd: 34,
      streamId: 12,
      dir: 'E',
      isUTurn: false,
      currentAmps: 48,
      label: 'SXM Align',
      desc: 'Center SXM aligns rotated Q vectors from West VXM onto Eastbound Stream S12 for QKᵀ GEMM.',
    },

    // --- Phase 3: Attention QKᵀ, Online Softmax & Attn·V U-Turn ---
    {
      id: 'b13',
      dagId: 'dag-softmax',
      op: 'QKᵀ Score GEMM',
      stage: 'Softmax',
      unit: 'MXM',
      sliceStart: 12,
      sliceEnd: 15,
      tStart: 24,
      tEnd: 38,
      streamId: 16,
      dir: 'E',
      isUTurn: false,
      currentAmps: 126,
      label: 'QKᵀ GEMM',
      desc: 'East MXM computes Q·Kᵀ attention logits directly from SXM Streams S10 & S12 with zero gaps.',
    },
    {
      id: 'b14',
      dagId: 'dag-in',
      op: 'Residual Hold',
      stage: 'Input',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 26,
      tEnd: 36,
      streamId: 1,
      dir: 'E',
      isUTurn: false,
      currentAmps: 20,
      label: 'Res Hold',
      desc: 'West SRAM stages skip-connection residual tensor for cycle-exact fusion at T=56.',
    },
    {
      id: 'b15',
      dagId: 'dag-sxm',
      op: 'SXM Score Route',
      stage: 'SXM Transpose',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 34,
      tEnd: 42,
      streamId: 17,
      dir: 'E',
      isUTurn: false,
      currentAmps: 46,
      label: 'SXM Route',
      desc: 'Center SXM routes Pipe-2 Q/K lanes Eastward while causal mask vectors prepare in West VXM.',
    },
    {
      id: 'b16',
      dagId: 'dag-softmax',
      op: 'Online Softmax',
      stage: 'Softmax',
      unit: 'VXM',
      sliceStart: 16,
      sliceEnd: 17,
      tStart: 34,
      tEnd: 44,
      streamId: 18,
      dir: 'E',
      isUTurn: false,
      currentAmps: 58,
      label: 'Softmax',
      desc: 'East VXM computes max-subtract, exp, and reciprocal normalization on Stream S18 in-flight.',
    },
    {
      id: 'b17',
      dagId: 'dag-softmax',
      op: 'V Tile Reload',
      stage: 'Softmax',
      unit: 'MEM',
      sliceStart: 18,
      sliceEnd: 19,
      tStart: 36,
      tEnd: 44,
      streamId: 20,
      dir: 'W',
      isUTurn: true,
      currentAmps: 28,
      label: 'V Reload ↺',
      desc: 'East SRAM reverses direction (U-Turn) on Stream S20 to stream cached V tiles Westward into East MXM.',
    },
    {
      id: 'b18',
      dagId: 'dag-softmax',
      op: 'Causal Mask Prep',
      stage: 'Softmax',
      unit: 'VXM',
      sliceStart: 2,
      sliceEnd: 3,
      tStart: 38,
      tEnd: 46,
      streamId: 19,
      dir: 'E',
      isUTurn: false,
      currentAmps: 34,
      label: 'Mask Prep',
      desc: 'West VXM evaluates causal mask indices ahead of head concatenation.',
    },
    {
      id: 'b19',
      dagId: 'dag-softmax',
      op: 'Attn · V GEMM',
      stage: 'Softmax',
      unit: 'MXM',
      sliceStart: 12,
      sliceEnd: 15,
      tStart: 38,
      tEnd: 50,
      streamId: 22,
      dir: 'W',
      isUTurn: true,
      currentAmps: 120,
      label: 'Attn·V ↺',
      desc: 'Softmax weights execute an East-to-West U-turn on Stream S22 to multiply with V inside East MXM.',
    },

    // --- Phase 4: SXM Head Concat, Output MatMul & Commit ---
    {
      id: 'b20',
      dagId: 'dag-out-mm',
      op: 'W_o Weight Read',
      stage: 'Output MatMul',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 44,
      tEnd: 52,
      streamId: 26,
      dir: 'E',
      isUTurn: false,
      currentAmps: 30,
      label: 'W_o Read',
      desc: 'West SRAM dispatches Output Projection weights W_o onto Stream S26 timed to meet Attn·V at T=50.',
    },
    {
      id: 'b21',
      dagId: 'dag-sxm',
      op: 'SXM Head Concat',
      stage: 'SXM Transpose',
      unit: 'SXM',
      sliceStart: 8,
      sliceEnd: 11,
      tStart: 46,
      tEnd: 52,
      streamId: 24,
      dir: 'W',
      isUTurn: true,
      currentAmps: 52,
      label: 'SXM Concat ↺',
      desc: 'Center SXM concatenates multi-head outputs and routes them Westbound across Stream S24 into West MXM.',
    },
    {
      id: 'b22',
      dagId: 'dag-out-mm',
      op: 'Attn Scale Tail',
      stage: 'Output MatMul',
      unit: 'VXM',
      sliceStart: 16,
      sliceEnd: 17,
      tStart: 48,
      tEnd: 56,
      streamId: 23,
      dir: 'W',
      isUTurn: true,
      currentAmps: 36,
      label: 'Tail Scale ↺',
      desc: 'East VXM normalizes tail attention lanes and U-turns Westbound on Stream S23.',
    },
    {
      id: 'b23',
      dagId: 'dag-out-mm',
      op: 'Output MatMul',
      stage: 'Output MatMul',
      unit: 'MXM',
      sliceStart: 4,
      sliceEnd: 7,
      tStart: 50,
      tEnd: 60,
      streamId: 28,
      dir: 'W',
      isUTurn: false,
      currentAmps: 122,
      label: 'Output MatMul',
      desc: 'West MXM computes final Output Projection (Concat · W_o) and streams partial sums Westbound on S28.',
    },
    {
      id: 'b24',
      dagId: 'dag-out-mm',
      op: 'Residual + Bias',
      stage: 'Output MatMul',
      unit: 'VXM',
      sliceStart: 2,
      sliceEnd: 3,
      tStart: 56,
      tEnd: 62,
      streamId: 30,
      dir: 'W',
      isUTurn: false,
      currentAmps: 38,
      label: 'Res + Bias',
      desc: 'West VXM fuses residual skip connection and bias directly from Stream S28 -> S30 with zero SRAM spill.',
    },
    {
      id: 'b25',
      dagId: 'dag-out',
      op: 'Y_out Commit',
      stage: 'Output',
      unit: 'MEM',
      sliceStart: 0,
      sliceEnd: 1,
      tStart: 58,
      tEnd: 64,
      streamId: 31,
      dir: 'W',
      isUTurn: false,
      currentAmps: 26,
      label: 'Y_out Write',
      desc: 'West SRAM commits final Transformer layer output Y_out on Stream S31, completing the layer at exact cycle T=64.',
    },
  ];

  // Explicit producer -> consumer Stream Register links (Stream 0..31)
  const STREAM_LINKS = [
    { from: 'b01', to: 'b03', streamId: 0,  isUTurn: false },
    { from: 'b03', to: 'b04', streamId: 0,  isUTurn: false },
    { from: 'b02', to: 'b04', streamId: 2,  isUTurn: false },
    { from: 'b05', to: 'b06', streamId: 6,  isUTurn: false },
    { from: 'b04', to: 'b07', streamId: 8,  isUTurn: true  },
    { from: 'b04', to: 'b08', streamId: 10, isUTurn: false },
    { from: 'b07', to: 'b12', streamId: 12, isUTurn: false },
    { from: 'b06', to: 'b09', streamId: 11, isUTurn: false },
    { from: 'b09', to: 'b11', streamId: 14, isUTurn: false },
    { from: 'b08', to: 'b13', streamId: 10, isUTurn: false },
    { from: 'b12', to: 'b13', streamId: 12, isUTurn: false },
    { from: 'b13', to: 'b16', streamId: 18, isUTurn: false },
    { from: 'b16', to: 'b19', streamId: 22, isUTurn: true  },
    { from: 'b17', to: 'b19', streamId: 20, isUTurn: true  },
    { from: 'b19', to: 'b21', streamId: 24, isUTurn: true  },
    { from: 'b21', to: 'b23', streamId: 28, isUTurn: false },
    { from: 'b20', to: 'b23', streamId: 26, isUTurn: false },
    { from: 'b23', to: 'b24', streamId: 30, isUTurn: false },
    { from: 'b24', to: 'b25', streamId: 31, isUTurn: false },
  ];

  // Map id -> block for O(1) lookup
  const BLOCK_BY_ID = new Map(SCHEDULE.map((b) => [b.id, b]));
  const DAG_BY_ID = new Map(DAG_NODES.map((n) => [n.id, n]));

  // ---------------------------------------------------------------------------
  // 5. Deterministic Power & Current Envelope (PEP + CPS di/dt Computation)
  // ---------------------------------------------------------------------------
  function computePowerEnvelope() {
    const BASE_AMPS = 42; // Static SRAM + clock tree baseline current (A)
    const raw = new Float64Array(MAX_CYCLES + 1);

    for (let t = 0; t <= MAX_CYCLES; t++) {
      let amps = BASE_AMPS;
      for (let i = 0; i < SCHEDULE.length; i++) {
        const b = SCHEDULE[i];
        if (t >= b.tStart && t < b.tEnd) {
          amps += b.currentAmps;
        }
      }
      raw[t] = amps;
    }

    // PEP (Preemptive Power): look ahead 4 cycles and pre-ramp VRM current
    // before steep MXM activation edges so die voltage never droops.
    const pep = new Float64Array(MAX_CYCLES + 1);
    const PEP_LEAD = 4;
    for (let t = 0; t <= MAX_CYCLES; t++) {
      let target = raw[t];
      for (let k = 1; k <= PEP_LEAD; k++) {
        if (t + k <= MAX_CYCLES && raw[t + k] > raw[t] + 35) {
          const frac = (PEP_LEAD - k + 1) / (PEP_LEAD + 1);
          const leadVal = raw[t] + (raw[t + k] - raw[t]) * frac * 0.72;
          if (leadVal > target) target = leadVal;
        }
      }
      pep[t] = target;
    }

    // CPS (Clock Period Synthesis): deterministic slew-rate limiting (di/dt cap)
    // and subtle 3-tap kernel smoothing representing compiler-scheduled clock
    // period micro-modulation.
    const shaped = new Float64Array(MAX_CYCLES + 1);
    const MAX_DIDT = 22; // Max Amps per clock cycle after CPS smoothing
    shaped[0] = pep[0];
    for (let t = 1; t <= MAX_CYCLES; t++) {
      const prev = shaped[t - 1];
      const avg =
        (pep[Math.max(0, t - 1)] * 0.25 +
          pep[t] * 0.5 +
          pep[Math.min(MAX_CYCLES, t + 1)] * 0.25);
      const delta = avg - prev;
      if (delta > MAX_DIDT) {
        shaped[t] = prev + MAX_DIDT;
      } else if (delta < -MAX_DIDT * 1.15) {
        shaped[t] = prev - MAX_DIDT * 1.15;
      } else {
        shaped[t] = avg;
      }
    }

    let maxRaw = 0;
    let maxShaped = 0;
    let peakRawDidt = 0;
    let peakShapedDidt = 0;
    for (let t = 0; t <= MAX_CYCLES; t++) {
      if (raw[t] > maxRaw) maxRaw = raw[t];
      if (shaped[t] > maxShaped) maxShaped = shaped[t];
      if (t > 0) {
        const rd = Math.abs(raw[t] - raw[t - 1]);
        const sd = Math.abs(shaped[t] - shaped[t - 1]);
        if (rd > peakRawDidt) peakRawDidt = rd;
        if (sd > peakShapedDidt) peakShapedDidt = sd;
      }
    }

    return {
      raw,
      pep,
      shaped,
      maxAmps: Math.ceil(Math.max(maxRaw, maxShaped, 280) / 50) * 50,
      peakRawDidt: Math.round(peakRawDidt),
      peakShapedDidt: Math.round(peakShapedDidt),
    };
  }

  const POWER = computePowerEnvelope();

  // ---------------------------------------------------------------------------
  // 6. State & Shared Global Contract Initialization
  // ---------------------------------------------------------------------------
  const state = {
    stage: 'packed', // 'dag' | 'pack' | 'packed'
    packProgress: 1, // 0 = DAG, 1 = Compiled Tetris Schedule
    animStartTime: 0,
    animDurationMs: 2200,
    rafId: null,
    showStreamChain: true,
    showPowerEnvelope: true,
    selectedBlock: null,
    hoveredBlock: null,
    mouseX: 0,
    mouseY: 0,
    currentCycle: 0,
    width: 0,
    height: 0,
    dpr: 1,
    blockRects: new Map(), // id -> { x, y, w, h } in CSS px (updated each draw)
  };

  let canvas = null;
  let ctx = null;
  let els = {};

  window.GroqLPU = window.GroqLPU || {};
  window.GroqLPU.SLICE_LAYOUT = SLICE_LAYOUT;
  window.GroqLPU.SCHEDULE = SCHEDULE;

  function updateSelectionReadout(block) {
    if (!els.readout) return;
    if (!block) {
      els.readout.textContent =
        'Click any compiled block in the 20×64 schedule to inspect slice binding, Stream Register ID, and jump the LPU die simulator.';
      return;
    }
    const dirLabel =
      block.dir === 'E' ? 'Eastbound (W→E)' : 'Westbound (E→W)';
    const uturnTag = block.isUTurn ? ' · U-TURN' : '';
    const streamStr = `S${String(block.streamId).padStart(2, '0')}`;
    const sliceStr =
      block.sliceStart === block.sliceEnd
        ? `Slice ${block.sliceStart}`
        : `Slices ${block.sliceStart}–${block.sliceEnd}`;
    els.readout.textContent =
      `[${block.unit}] ${block.op} (${block.stage}) | ` +
      `T=${String(block.tStart).padStart(2, '0')}..${String(block.tEnd).padStart(2, '0')} | ` +
      `${sliceStr} | Stream ${streamStr} · ${dirLabel}${uturnTag} | ` +
      `${block.currentAmps} A — ${block.desc}`;
  }

  window.GroqLPU.selectBlock = function selectBlock(block) {
    if (!block) {
      state.selectedBlock = null;
      updateSelectionReadout(null);
      requestRender();
      return;
    }
    const resolved =
      typeof block === 'string' ? BLOCK_BY_ID.get(block) || null : block;
    state.selectedBlock = resolved;
    updateSelectionReadout(resolved);
    if (resolved) {
      window.dispatchEvent(
        new CustomEvent('groq:block-select', { detail: { block: resolved } })
      );
    }
    requestRender();
  };

  // ---------------------------------------------------------------------------
  // 7. Layout Geometry Helpers
  // ---------------------------------------------------------------------------
  function getLayout() {
    const W = state.width;
    const H = state.height;
    const padL = Math.max(76, Math.min(92, Math.round(W * 0.1)));
    const padR = 20;
    const padT = 46;
    const padB = state.showPowerEnvelope ? 14 : 22;

    const powerH = state.showPowerEnvelope
      ? Math.max(88, Math.min(124, Math.round(H * 0.24)))
      : 0;
    const powerGap = state.showPowerEnvelope ? 40 : 0;

    const gridX = padL;
    const gridY = padT;
    const gridW = Math.max(120, W - padL - padR);
    const gridH = Math.max(160, H - padT - padB - powerH - powerGap);

    const powerX = gridX;
    const powerY = gridY + gridH + powerGap;
    const powerW = gridW;

    return {
      W,
      H,
      gridX,
      gridY,
      gridW,
      gridH,
      powerX,
      powerY,
      powerW,
      powerH,
      sliceH: gridH / NUM_SLICES,
      cycleW: gridW / MAX_CYCLES,
    };
  }

  function getDagNodeRect(node, layout) {
    // Use the full vertical canvas space (including power strip area when in DAG)
    const areaX = 24;
    const areaY = 52;
    const areaW = Math.max(200, layout.W - 48);
    const areaH = Math.max(180, layout.H - 86);
    const w = Math.max(88, node.nw * areaW);
    const h = Math.max(54, Math.min(92, node.nh * areaH));
    const cx = areaX + node.nx * areaW;
    const cy = areaY + node.ny * areaH;
    return {
      x: cx - w / 2,
      y: cy - h / 2,
      w,
      h,
      cx,
      cy,
    };
  }

  function getPackedBlockRect(block, layout) {
    const x = layout.gridX + block.tStart * layout.cycleW;
    const w = Math.max(4, (block.tEnd - block.tStart) * layout.cycleW);
    const y = layout.gridY + block.sliceStart * layout.sliceH;
    const h = (block.sliceEnd - block.sliceStart + 1) * layout.sliceH;
    return {
      x: x + 1,
      y: y + 1,
      w: Math.max(3, w - 2),
      h: Math.max(4, h - 2),
    };
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // ---------------------------------------------------------------------------
  // 8. Drawing Primitives
  // ---------------------------------------------------------------------------
  function drawRoundedRect(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function drawArrowHead(c, x, y, angle, size, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-size, -size * 0.48);
    c.lineTo(-size * 0.78, 0);
    c.lineTo(-size, size * 0.48);
    c.closePath();
    c.fill();
    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 9. Stage 1 Renderer: Input Computation Graph (Unscheduled DAG)
  // ---------------------------------------------------------------------------
  function drawStage1DAG(c, layout, alpha) {
    if (alpha <= 0.01) return;
    c.save();
    c.globalAlpha = alpha;

    // Subtle precision blueprint dot grid
    c.fillStyle = COLORS.hairline;
    const step = 20;
    for (let x = 24; x < layout.W - 20; x += step) {
      for (let y = 44; y < layout.H - 20; y += step) {
        c.fillRect(x, y, 1.2, 1.2);
      }
    }

    // Header bar
    c.fillStyle = COLORS.ink;
    c.font = `600 11px ${FONT_MONO}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(
      'STAGE 1 · UNSCHEDULED TRANSFORMER LAYER IR (PyTorch / ONNX DAG)',
      24,
      20
    );

    c.fillStyle = COLORS.inkMuted;
    c.font = `400 10px ${FONT_MONO}`;
    c.textAlign = 'right';
    c.fillText(
      'NO HARDWARE PLACEMENT · NO CYCLE BINDING · DYNAMIC TENSOR DEPS',
      layout.W - 24,
      20
    );

    // Subtle hairline separator under header
    c.strokeStyle = COLORS.hairline;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(24, 34);
    c.lineTo(layout.W - 24, 34);
    c.stroke();

    // Compute DAG node rects
    const rects = new Map();
    for (const node of DAG_NODES) {
      rects.set(node.id, getDagNodeRect(node, layout));
    }

    // Draw directed tensor dependency arrows
    for (const edge of DAG_EDGES) {
      const a = rects.get(edge.from);
      const b = rects.get(edge.to);
      if (!a || !b) continue;

      c.strokeStyle = edge.curved ? COLORS.inkFaint : COLORS.inkMuted;
      c.lineWidth = edge.curved ? 1.25 : 1.5;
      c.setLineDash(edge.curved ? [4, 4] : []);

      let sx = a.x + a.w;
      let sy = a.cy;
      let ex = b.x;
      let ey = b.cy;

      c.beginPath();
      if (edge.curved) {
        // Residual skip connection along bottom arc
        sx = a.cx;
        sy = a.y + a.h;
        ex = b.cx;
        ey = b.y + b.h;
        const dropY = Math.min(layout.H - 34, Math.max(sy, ey) + 56);
        c.moveTo(sx, sy);
        c.bezierCurveTo(sx, dropY, ex, dropY, ex, ey + 4);
        c.stroke();
        c.setLineDash([]);
        drawArrowHead(c, ex, ey + 2, -Math.PI / 2, 7, COLORS.inkFaint);

        // Label on skip connection
        const lx = (sx + ex) / 2;
        const ly = dropY - 12;
        c.fillStyle = COLORS.bg;
        c.fillRect(lx - 34, ly - 8, 68, 15);
        c.fillStyle = COLORS.inkMuted;
        c.font = `500 9.5px ${FONT_MONO}`;
        c.textAlign = 'center';
        c.fillText(edge.label, lx, ly);
      } else {
        const midX = (sx + ex) / 2;
        c.moveTo(sx, sy);
        c.bezierCurveTo(midX, sy, midX, ey, ex - 4, ey);
        c.stroke();
        c.setLineDash([]);
        const angle = Math.atan2(ey - sy, Math.max(12, ex - sx) * 0.4);
        drawArrowHead(c, ex - 1, ey, angle * 0.35, 7, COLORS.inkMuted);

        // Edge tensor label pill
        const lx = (sx + ex) / 2;
        const ly = (sy + ey) / 2 - 9;
        c.fillStyle = COLORS.bg;
        const tw = c.measureText(edge.label).width + 8;
        c.fillRect(lx - tw / 2, ly - 6, tw, 13);
        c.fillStyle = COLORS.inkMuted;
        c.font = `500 9.5px ${FONT_MONO}`;
        c.textAlign = 'center';
        c.fillText(edge.label, lx, ly + 1);
      }
    }

    // Draw unscheduled operator cards
    for (const node of DAG_NODES) {
      const r = rects.get(node.id);
      const accent = COLORS[node.unit] || COLORS.ink;

      // Card surface
      c.fillStyle = COLORS.surface;
      drawRoundedRect(c, r.x, r.y, r.w, r.h, 3);
      c.fill();
      c.strokeStyle = COLORS.hairline;
      c.lineWidth = 1;
      c.stroke();

      // Top accent strip
      c.fillStyle = accent;
      c.fillRect(r.x, r.y, r.w, 3);

      // Unscheduled timing badge
      const badgePad = 6;
      c.fillStyle = UNIT_FILL[node.unit] || COLORS.surfaceAlt;
      c.fillRect(r.x + badgePad, r.y + 9, r.w - badgePad * 2, 15);
      c.fillStyle = accent;
      c.font = `600 8.5px ${FONT_MONO}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(node.badge, r.cx, r.y + 16.5, r.w - 14);

      // Title
      c.fillStyle = COLORS.ink;
      c.font = `600 11.5px ${FONT_SANS}`;
      c.fillText(node.title, r.cx, r.y + r.h * 0.57, r.w - 12);

      // Subtitle
      c.fillStyle = COLORS.inkMuted;
      c.font = `400 9.5px ${FONT_MONO}`;
      c.fillText(node.sub, r.cx, r.y + r.h * 0.81, r.w - 12);
    }

    // Footer hint
    c.fillStyle = COLORS.inkMuted;
    c.font = `500 10px ${FONT_MONO}`;
    c.textAlign = 'left';
    c.fillText(
      'Click "Stage 2: Animate Packing" to run the deterministic spatial-temporal compiler pass →',
      24,
      layout.H - 14
    );

    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 10. Stage 2 / Packed Renderer: 20×64 Space-Time Grid + Tetris Blocks
  // ---------------------------------------------------------------------------
  function drawGridFrame(c, layout, alpha) {
    if (alpha <= 0.01) return;
    c.save();
    c.globalAlpha = alpha;

    const { gridX, gridY, gridW, gridH, sliceH, cycleW } = layout;

    // Header status line
    c.fillStyle = COLORS.ink;
    c.font = `600 11px ${FONT_MONO}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    const titleText =
      state.stage === 'pack'
        ? `STAGE 2 · COMPILER PACKING PASS (${Math.round(state.packProgress * 100)}%)`
        : 'COMPILED BINARY SCHEDULE · 20 FUNCTIONAL SLICES × 64 CYCLES';
    c.fillText(titleText, gridX, 15);

    c.fillStyle = COLORS.inkMuted;
    c.font = `400 10px ${FONT_MONO}`;
    c.textAlign = 'right';
    c.fillText(
      'ZERO GAPS · DETERMINISTIC STREAM CHAINS (S00–S31)',
      gridX + gridW,
      15
    );

    // Phase bracket labels along top of grid
    const phases = [
      { label: 'QKV PROJ', t0: 0, t1: 20 },
      { label: 'RoPE + SXM Kᵀ', t0: 20, t1: 34 },
      { label: 'QKᵀ + SOFTMAX', t0: 34, t1: 48 },
      { label: 'U-TURN + O-PROJ', t0: 48, t1: 64 },
    ];
    c.font = `500 9px ${FONT_MONO}`;
    c.textAlign = 'center';
    for (const p of phases) {
      const px0 = gridX + p.t0 * cycleW;
      const px1 = gridX + p.t1 * cycleW;
      c.fillStyle = COLORS.inkFaint;
      c.fillText(p.label, (px0 + px1) / 2, gridY - 17);
      c.strokeStyle = COLORS.hairline;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(px0 + 2, gridY - 10);
      c.lineTo(px1 - 2, gridY - 10);
      c.stroke();
    }

    // Grid white backing
    c.fillStyle = COLORS.surface;
    c.fillRect(gridX, gridY, gridW, gridH);

    // Slice group background tints & left-rail functional labels
    for (const g of SLICE_GROUPS) {
      const gy = gridY + g.start * sliceH;
      const gh = (g.end - g.start + 1) * sliceH;
      const accent = COLORS[g.unit];

      // Subtle band tint inside grid
      c.fillStyle = UNIT_BAND_TINT[g.unit];
      c.fillRect(gridX, gy, gridW, gh);

      // Left rail pill / accent bar
      c.fillStyle = accent;
      c.fillRect(10, gy + 1, 3, gh - 2);

      // Group label
      c.fillStyle = COLORS.ink;
      c.font = `600 9.5px ${FONT_MONO}`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(g.title, 18, gy + gh / 2 - (gh >= 28 ? 5 : 0));

      if (gh >= 28) {
        c.fillStyle = COLORS.inkFaint;
        c.font = `400 8.5px ${FONT_MONO}`;
        c.fillText(`S${g.start}–${g.end}`, 18, gy + gh / 2 + 7);
      }

      // Crisp group divider line
      if (g.start > 0) {
        c.strokeStyle = COLORS.hairline;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(gridX, gy);
        c.lineTo(gridX + gridW, gy);
        c.stroke();
      }
    }

    // Subtle per-slice minor horizontal lines
    c.strokeStyle = COLORS.hairlineSubtle;
    c.lineWidth = 0.75;
    for (let s = 1; s < NUM_SLICES; s++) {
      const sy = gridY + s * sliceH;
      c.beginPath();
      c.moveTo(gridX, sy);
      c.lineTo(gridX + gridW, sy);
      c.stroke();
    }

    // Center symmetry axis (between SXM slices 9 and 10)
    const midY = gridY + 10 * sliceH;
    c.save();
    c.strokeStyle = 'rgba(123, 63, 228, 0.35)';
    c.setLineDash([3, 3]);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gridX, midY);
    c.lineTo(gridX + gridW, midY);
    c.stroke();
    c.restore();

    // Vertical cycle gridlines & X-axis cycle ticks
    c.font = `500 9px ${FONT_MONO}`;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    for (let t = 0; t <= MAX_CYCLES; t += 2) {
      const tx = gridX + t * cycleW;
      const isMajor = t % 8 === 0;
      c.strokeStyle = isMajor ? COLORS.hairline : COLORS.hairlineSubtle;
      c.lineWidth = isMajor ? 1 : 0.6;
      c.beginPath();
      c.moveTo(tx, gridY);
      c.lineTo(tx, gridY + gridH);
      c.stroke();

      if (isMajor) {
        c.fillStyle = COLORS.inkMuted;
        c.fillText(`T${t}`, tx, gridY + gridH + 4);
      }
    }

    // Outer crisp 1px border around grid
    c.strokeStyle = COLORS.hairline;
    c.lineWidth = 1;
    c.strokeRect(gridX, gridY, gridW, gridH);

    c.restore();
  }

  function drawTetrisBlocks(c, layout, progress) {
    state.blockRects.clear();
    if (progress <= 0.02) return;

    for (let i = 0; i < SCHEDULE.length; i++) {
      const b = SCHEDULE[i];
      const targetRect = getPackedBlockRect(b, layout);
      const dagNode = DAG_BY_ID.get(b.dagId);
      const startRect = dagNode
        ? getDagNodeRect(dagNode, layout)
        : targetRect;

      // Stagger each block's flight slightly by its tStart so the compiler
      // visibly packs the Transformer wave-by-wave from West to East.
      const stagger = (b.tStart / MAX_CYCLES) * 0.28;
      const localT = clamp01((progress - stagger * 0.7) / (1 - stagger * 0.7));
      const eased = easeInOutCubic(localT);

      const x = lerp(startRect.x, targetRect.x, eased);
      const y = lerp(startRect.y, targetRect.y, eased);
      const w = lerp(startRect.w, targetRect.w, eased);
      const h = lerp(startRect.h, targetRect.h, eased);

      state.blockRects.set(b.id, { x, y, w, h });

      const accent = COLORS[b.unit] || COLORS.ink;
      const isSelected = state.selectedBlock && state.selectedBlock.id === b.id;
      const isHovered = state.hoveredBlock && state.hoveredBlock.id === b.id;

      c.save();
      c.globalAlpha = clamp01(progress * 2.4);

      // Block fill
      c.fillStyle = isSelected
        ? accent
        : isHovered
          ? UNIT_FILL[b.unit].replace('0.13', '0.24').replace('0.14', '0.25')
          : UNIT_FILL[b.unit];
      drawRoundedRect(c, x, y, w, h, 2);
      c.fill();

      // Solid left accent bar (or subtle white bar when selected)
      c.fillStyle = isSelected ? '#FFFFFF' : accent;
      c.fillRect(x, y, Math.min(3.5, w * 0.2), h);

      // Border
      c.strokeStyle = isSelected
        ? COLORS.ink
        : isHovered
          ? accent
          : accent;
      c.lineWidth = isSelected ? 1.8 : isHovered ? 1.4 : 0.9;
      drawRoundedRect(c, x, y, w, h, 2);
      c.stroke();

      // U-Turn subtle corner hatch indicator when enabled
      if (b.isUTurn && state.showStreamChain && progress > 0.75) {
        c.fillStyle = isSelected ? '#FFFFFF' : COLORS.ICU;
        c.beginPath();
        c.moveTo(x + w - 7, y);
        c.lineTo(x + w, y);
        c.lineTo(x + w, y + 7);
        c.closePath();
        c.fill();
      }

      // Labels (clipped cleanly to block interior)
      if (w > 24 && h > 11) {
        c.save();
        c.beginPath();
        c.rect(x + 4, y + 1, w - 6, h - 2);
        c.clip();

        const textColor = isSelected ? '#FFFFFF' : COLORS.ink;
        const subColor = isSelected ? 'rgba(255,255,255,0.85)' : accent;

        c.fillStyle = textColor;
        c.font = `600 ${h >= 28 ? 10 : 8.5}px ${FONT_MONO}`;
        c.textAlign = 'left';
        c.textBaseline = 'middle';

        if (h >= 28) {
          c.fillText(b.label, x + 6, y + h * 0.36);
          c.fillStyle = subColor;
          c.font = `500 8.5px ${FONT_MONO}`;
          const tag = `S${String(b.streamId).padStart(2, '0')} ${b.dir === 'E' ? '→' : '←'}`;
          c.fillText(tag, x + 6, y + h * 0.72);
        } else {
          c.fillText(b.label, x + 6, y + h / 2 + 0.5);
        }
        c.restore();
      }

      c.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // 11. Stream Chaining & U-Turn Connectors Overlay
  // ---------------------------------------------------------------------------
  function drawStreamChains(c, layout, progress) {
    if (!state.showStreamChain || progress < 0.72) return;
    const alpha = clamp01((progress - 0.72) / 0.28);

    c.save();
    c.globalAlpha = alpha;

    for (const link of STREAM_LINKS) {
      const fromRect = state.blockRects.get(link.from);
      const toRect = state.blockRects.get(link.to);
      if (!fromRect || !toRect) continue;

      const isHighlighted =
        (state.selectedBlock &&
          (state.selectedBlock.id === link.from ||
            state.selectedBlock.id === link.to)) ||
        (state.hoveredBlock &&
          (state.hoveredBlock.id === link.from ||
            state.hoveredBlock.id === link.to));

      const color = link.isUTurn ? COLORS.ICU : COLORS.ink;
      const sx = fromRect.x + fromRect.w - 2;
      const sy = fromRect.y + fromRect.h / 2;
      const ex = toRect.x + 2;
      const ey = toRect.y + toRect.h / 2;

      c.strokeStyle = isHighlighted
        ? color
        : link.isUTurn
          ? 'rgba(214, 59, 47, 0.78)'
          : 'rgba(40, 40, 40, 0.42)';
      c.lineWidth = isHighlighted ? 2 : link.isUTurn ? 1.5 : 1.1;
      c.setLineDash(link.isUTurn ? [3, 2] : []);

      c.beginPath();
      if (link.isUTurn) {
        // Explicit hairpin U-turn arc reversing East-to-West
        const loopX = Math.max(sx, ex) + 8;
        c.moveTo(sx, sy);
        c.bezierCurveTo(loopX, sy, loopX, ey, ex, ey);
        c.stroke();
        c.setLineDash([]);
        drawArrowHead(c, ex, ey, Math.PI, 5.5, c.strokeStyle);
      } else {
        // Crisp stepped orthogonal stream register connector
        const midX = sx + (ex - sx) * 0.5;
        c.moveTo(sx, sy);
        c.lineTo(midX, sy);
        c.lineTo(midX, ey);
        c.lineTo(ex, ey);
        c.stroke();
        c.setLineDash([]);
        drawArrowHead(c, ex, ey, 0, 5, c.strokeStyle);
      }

      // Stream register badge on U-turns or highlighted links
      if (link.isUTurn || isHighlighted) {
        const bx = link.isUTurn ? Math.max(sx, ex) + 5 : (sx + ex) / 2;
        const by = (sy + ey) / 2;
        const badgeText = link.isUTurn
          ? `↺ S${String(link.streamId).padStart(2, '0')}`
          : `S${String(link.streamId).padStart(2, '0')}`;
        c.font = `600 8px ${FONT_MONO}`;
        const tw = c.measureText(badgeText).width + 6;
        c.fillStyle = link.isUTurn ? COLORS.ICU : COLORS.ink;
        drawRoundedRect(c, bx - tw / 2, by - 6, tw, 12, 2);
        c.fill();
        c.fillStyle = '#FFFFFF';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(badgeText, bx, by + 0.5);
      }
    }

    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 12. Static Power & Current Envelope Strip (PEP + CPS di/dt)
  // ---------------------------------------------------------------------------
  function drawPowerEnvelope(c, layout, progress) {
    if (!state.showPowerEnvelope || progress < 0.45) return;
    const alpha = clamp01((progress - 0.45) / 0.45);
    const { powerX, powerY, powerW, powerH, cycleW } = layout;
    if (powerH < 40) return;

    c.save();
    c.globalAlpha = alpha;

    // Strip header & legend
    c.fillStyle = COLORS.ink;
    c.font = `600 9.5px ${FONT_MONO}`;
    c.textAlign = 'left';
    c.textBaseline = 'bottom';
    c.fillText(
      'STATIC CURRENT ENVELOPE I(t) · PEP PRE-RAMP & CPS di/dt SMOOTHING',
      powerX,
      powerY - 5
    );

    c.fillStyle = COLORS.inkMuted;
    c.font = `500 9px ${FONT_MONO}`;
    c.textAlign = 'right';
    c.fillText(
      `RAW di/dt ${POWER.peakRawDidt} A/clk → CPS ${POWER.peakShapedDidt} A/clk`,
      powerX + powerW,
      powerY - 5
    );

    // Strip container
    c.fillStyle = COLORS.surface;
    c.fillRect(powerX, powerY, powerW, powerH);
    c.strokeStyle = COLORS.hairline;
    c.lineWidth = 1;
    c.strokeRect(powerX, powerY, powerW, powerH);

    // Horizontal current gridlines & left labels
    const maxA = POWER.maxAmps;
    const yForAmp = (a) =>
      powerY + powerH - 8 - ((a / maxA) * (powerH - 18));

    c.font = `400 8.5px ${FONT_MONO}`;
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    const steps = 3;
    for (let i = 0; i <= steps; i++) {
      const a = Math.round((maxA / steps) * i);
      const yy = yForAmp(a);
      c.strokeStyle = COLORS.hairlineSubtle;
      c.lineWidth = 0.75;
      c.beginPath();
      c.moveTo(powerX, yy);
      c.lineTo(powerX + powerW, yy);
      c.stroke();

      c.fillStyle = COLORS.inkFaint;
      c.fillText(`${a}A`, powerX - 6, yy);
    }

    // Highlight PEP (Preemptive Power) ramp-up lead windows (T=4..8 and T=20..24)
    const pepZones = [
      { t0: 4, t1: 8, label: 'PEP LEAD' },
      { t0: 20, t1: 24, label: 'PEP LEAD' },
    ];
    for (const z of pepZones) {
      const zx = powerX + z.t0 * cycleW;
      const zw = (z.t1 - z.t0) * cycleW;
      c.fillStyle = 'rgba(200, 122, 10, 0.11)';
      c.fillRect(zx, powerY + 1, zw, powerH - 2);
      c.fillStyle = COLORS.VXM;
      c.font = `600 8px ${FONT_MONO}`;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(z.label, zx + zw / 2, powerY + 4);
    }

    // Clip sweep animation from left to right as packing completes
    const sweepW = powerW * clamp01((progress - 0.5) / 0.5);
    c.save();
    c.beginPath();
    c.rect(powerX, powerY, sweepW, powerH);
    c.clip();

    // 1) Raw unshaped di/dt step curve (dashed subtle reference)
    c.strokeStyle = 'rgba(214, 59, 47, 0.48)';
    c.lineWidth = 1.1;
    c.setLineDash([3, 3]);
    c.beginPath();
    for (let t = 0; t <= MAX_CYCLES; t++) {
      const tx = powerX + t * cycleW;
      const ty = yForAmp(POWER.raw[t]);
      if (t === 0) c.moveTo(tx, ty);
      else c.lineTo(tx, ty);
    }
    c.stroke();
    c.setLineDash([]);

    // 2) CPS + PEP smoothed current curve (solid emerald/ink with soft fill)
    c.beginPath();
    c.moveTo(powerX, powerY + powerH - 8);
    for (let t = 0; t <= MAX_CYCLES; t++) {
      c.lineTo(powerX + t * cycleW, yForAmp(POWER.shaped[t]));
    }
    c.lineTo(powerX + powerW, powerY + powerH - 8);
    c.closePath();
    c.fillStyle = 'rgba(15, 138, 95, 0.12)';
    c.fill();

    c.strokeStyle = COLORS.MXM;
    c.lineWidth = 1.8;
    c.beginPath();
    for (let t = 0; t <= MAX_CYCLES; t++) {
      const tx = powerX + t * cycleW;
      const ty = yForAmp(POWER.shaped[t]);
      if (t === 0) c.moveTo(tx, ty);
      else c.lineTo(tx, ty);
    }
    c.stroke();

    // CPS smoothing callout near peak
    const cpsX = powerX + 36 * cycleW;
    const cpsY = yForAmp(POWER.shaped[36]) - 10;
    c.fillStyle = COLORS.MXM;
    c.font = `600 8px ${FONT_MONO}`;
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillText('CPS SMOOTHED', cpsX, Math.max(powerY + 14, cpsY));

    c.restore(); // end sweep clip
    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 13. Live Cycle Playhead (Synced via `groq:cycle-change`)
  // ---------------------------------------------------------------------------
  function drawCyclePlayhead(c, layout, progress) {
    if (progress < 0.6) return;
    const alpha = clamp01((progress - 0.6) / 0.4);
    const cyc = Math.max(0, Math.min(MAX_CYCLES, state.currentCycle));
    const x = layout.gridX + cyc * layout.cycleW;
    const topY = layout.gridY;
    const botY = state.showPowerEnvelope
      ? layout.powerY + layout.powerH
      : layout.gridY + layout.gridH;

    c.save();
    c.globalAlpha = alpha;

    // Crisp vertical playhead line
    c.strokeStyle = COLORS.ICU;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, topY);
    c.lineTo(x, botY);
    c.stroke();

    // Top cycle pill
    const pillText = `T=${String(Math.round(cyc)).padStart(2, '0')}`;
    c.font = `600 9px ${FONT_MONO}`;
    const pw = c.measureText(pillText).width + 10;
    const px = Math.max(
      layout.gridX,
      Math.min(layout.gridX + layout.gridW - pw, x - pw / 2)
    );
    c.fillStyle = COLORS.ICU;
    drawRoundedRect(c, px, topY - 16, pw, 15, 2);
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(pillText, px + pw / 2, topY - 8.5);

    // Live intersection dot on power curve
    if (state.showPowerEnvelope && layout.powerH >= 40) {
      const idx = Math.round(cyc);
      const amps = POWER.shaped[idx];
      const py =
        layout.powerY +
        layout.powerH -
        8 -
        (amps / POWER.maxAmps) * (layout.powerH - 18);
      c.fillStyle = COLORS.ICU;
      c.beginPath();
      c.arc(x, py, 3.5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 1.2;
      c.stroke();
    }

    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 14. Hover Tooltip
  // ---------------------------------------------------------------------------
  function drawHoverTooltip(c, layout) {
    const b = state.hoveredBlock;
    if (!b || state.packProgress < 0.75) return;

    const streamStr = `S${String(b.streamId).padStart(2, '0')}`;
    const lines = [
      `${b.unit} · ${b.op}`,
      `T=${b.tStart}..${b.tEnd} (${b.tEnd - b.tStart} clk) · Slices ${b.sliceStart}–${b.sliceEnd}`,
      `Stream ${streamStr} · ${b.dir === 'E' ? 'Eastbound →' : '← Westbound'}${b.isUTurn ? ' · U-TURN' : ''} · ${b.currentAmps} A`,
    ];

    c.save();
    c.font = `600 10px ${FONT_MONO}`;
    let maxW = 0;
    for (const line of lines) {
      maxW = Math.max(maxW, c.measureText(line).width);
    }
    const padX = 10;
    const padY = 8;
    const lineH = 14;
    const boxW = maxW + padX * 2;
    const boxH = lines.length * lineH + padY * 2;

    let tx = state.mouseX + 14;
    let ty = state.mouseY - boxH - 10;
    if (tx + boxW > layout.W - 8) tx = state.mouseX - boxW - 14;
    if (ty < 8) ty = state.mouseY + 16;

    c.fillStyle = 'rgba(40, 40, 40, 0.94)';
    drawRoundedRect(c, tx, ty, boxW, boxH, 3);
    c.fill();

    // Accent left edge
    c.fillStyle = COLORS[b.unit] || COLORS.ink;
    c.fillRect(tx, ty + 2, 3, boxH - 4);

    c.textAlign = 'left';
    c.textBaseline = 'top';
    for (let i = 0; i < lines.length; i++) {
      c.fillStyle = i === 0 ? '#FFFFFF' : '#D8D8D8';
      c.font = i === 0 ? `600 10px ${FONT_MONO}` : `400 9.5px ${FONT_MONO}`;
      c.fillText(lines[i], tx + padX + 2, ty + padY + i * lineH);
    }

    c.restore();
  }

  // ---------------------------------------------------------------------------
  // 15. Main Render & Animation Loop
  // ---------------------------------------------------------------------------
  let renderQueued = false;

  function requestRender() {
    if (renderQueued || state.rafId) return;
    renderQueued = true;
    window.requestAnimationFrame(() => {
      renderQueued = false;
      render();
    });
  }

  function render() {
    if (!ctx || !canvas || state.width <= 0 || state.height <= 0) return;

    ctx.save();
    ctx.scale(state.dpr, state.dpr);

    // Clear canvas with Dieter Rams warm off-white
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, state.width, state.height);

    const layout = getLayout();
    const p = state.packProgress;

    // Cross-fade DAG out and Grid in smoothly during Stage 2
    const dagAlpha = clamp01(1 - p * 3.2);
    const gridAlpha = clamp01((p - 0.08) * 2.5);

    drawStage1DAG(ctx, layout, dagAlpha);
    drawGridFrame(ctx, layout, gridAlpha);
    drawTetrisBlocks(ctx, layout, p);
    drawStreamChains(ctx, layout, p);
    drawPowerEnvelope(ctx, layout, p);
    drawCyclePlayhead(ctx, layout, p);
    drawHoverTooltip(ctx, layout);

    ctx.restore();
  }

  function stopAnimation() {
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function startPackAnimation() {
    stopAnimation();
    state.stage = 'pack';
    state.packProgress = 0;
    state.animStartTime = performance.now();
    syncStageButtons();

    function step(now) {
      const elapsed = now - state.animStartTime;
      const t = clamp01(elapsed / state.animDurationMs);
      state.packProgress = t;
      render();
      if (t < 1) {
        state.rafId = window.requestAnimationFrame(step);
      } else {
        state.rafId = null;
        state.stage = 'packed';
        state.packProgress = 1;
        syncStageButtons();
        render();
      }
    }

    state.rafId = window.requestAnimationFrame(step);
  }

  function setStage(stage) {
    if (stage === 'dag') {
      stopAnimation();
      state.stage = 'dag';
      state.packProgress = 0;
      state.hoveredBlock = null;
      syncStageButtons();
      requestRender();
    } else if (stage === 'pack') {
      startPackAnimation();
    } else {
      stopAnimation();
      state.stage = 'packed';
      state.packProgress = 1;
      syncStageButtons();
      requestRender();
    }
  }

  function syncStageButtons() {
    const map = [
      [els.btnDag, state.stage === 'dag'],
      [els.btnPack, state.stage === 'pack'],
      [els.btnPacked, state.stage === 'packed'],
    ];
    for (const [btn, active] of map) {
      if (!btn) continue;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  // ---------------------------------------------------------------------------
  // 16. Hit Testing & Pointer Interaction
  // ---------------------------------------------------------------------------
  function hitTestBlock(mx, my) {
    if (state.packProgress < 0.75) return null;
    for (let i = SCHEDULE.length - 1; i >= 0; i--) {
      const b = SCHEDULE[i];
      const r = state.blockRects.get(b.id);
      if (r && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
        return b;
      }
    }
    return null;
  }

  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  // ---------------------------------------------------------------------------
  // 17. Sizing & High-DPI Management
  // ---------------------------------------------------------------------------
  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(300, Math.round(rect.width || canvas.clientWidth || 720));
    const cssH = Math.max(340, Math.round(rect.height || canvas.clientHeight || 460));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    if (
      state.width === cssW &&
      state.height === cssH &&
      state.dpr === dpr
    ) {
      return;
    }

    state.width = cssW;
    state.height = cssH;
    state.dpr = dpr;

    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    requestRender();
  }

  // ---------------------------------------------------------------------------
  // 18. Safe DOM Initialization
  // ---------------------------------------------------------------------------
  function init() {
    canvas = document.getElementById('compiler-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    if (!ctx) return;

    els = {
      btnDag: document.getElementById('btn-stage-dag'),
      btnPack: document.getElementById('btn-stage-pack'),
      btnPacked: document.getElementById('btn-stage-packed'),
      chkStream: document.getElementById('chk-stream-chain'),
      chkPower: document.getElementById('chk-power-envelope'),
      readout: document.getElementById('compiler-selection-readout'),
    };

    if (els.chkStream) {
      state.showStreamChain = Boolean(els.chkStream.checked);
      els.chkStream.addEventListener('change', () => {
        state.showStreamChain = Boolean(els.chkStream.checked);
        requestRender();
      });
    }

    if (els.chkPower) {
      state.showPowerEnvelope = Boolean(els.chkPower.checked);
      els.chkPower.addEventListener('change', () => {
        state.showPowerEnvelope = Boolean(els.chkPower.checked);
        requestRender();
      });
    }

    if (els.btnDag) {
      els.btnDag.addEventListener('click', () => setStage('dag'));
    }
    if (els.btnPack) {
      els.btnPack.addEventListener('click', () => setStage('pack'));
    }
    if (els.btnPacked) {
      els.btnPacked.addEventListener('click', () => setStage('packed'));
    }

    // Pointer hover & click-to-select
    canvas.addEventListener('mousemove', (ev) => {
      const pt = getCanvasCoords(ev);
      state.mouseX = pt.x;
      state.mouseY = pt.y;
      const hit = hitTestBlock(pt.x, pt.y);
      if (hit !== state.hoveredBlock) {
        state.hoveredBlock = hit;
        canvas.style.cursor = hit ? 'pointer' : 'default';
      }
      if (hit || state.hoveredBlock) {
        requestRender();
      }
    });

    canvas.addEventListener('mouseleave', () => {
      if (state.hoveredBlock) {
        state.hoveredBlock = null;
        canvas.style.cursor = 'default';
        requestRender();
      }
    });

    canvas.addEventListener('click', (ev) => {
      const pt = getCanvasCoords(ev);
      const hit = hitTestBlock(pt.x, pt.y);
      if (hit) {
        window.GroqLPU.selectBlock(hit);
      } else if (state.stage === 'dag') {
        // Clicking the DAG canvas starts the packing animation
        setStage('pack');
      }
    });

    // Listen for cycle changes from lpu_sim.js
    window.addEventListener('groq:cycle-change', (ev) => {
      const detail = ev && ev.detail;
      if (detail && typeof detail.cycle === 'number') {
        state.currentCycle = detail.cycle;
        requestRender();
      }
    });

    // Observe container resizes cleanly
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(canvas);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    syncStageButtons();
    updateSelectionReadout(null);
    resizeCanvas();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
