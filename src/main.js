import { calculateNaturalConvection, GEOM_META } from './physics.js';
import { ConvectionSim } from './simulation.js';
import { renderAdaptiveCharts } from './charts.js';

const PRESETS = {
  heatsink: { geometry: 'vertical',      fluid: 'air',   Ts: 80, Tinf: 25, L: 0.30, tilt: 30 },
  solar:    { geometry: 'inclined_up',   fluid: 'air',   Ts: 65, Tinf: 30, L: 1.00, tilt: 30 },
  floor:    { geometry: 'horiz_up',      fluid: 'air',   Ts: 45, Tinf: 20, L: 1.00, tilt: 30 },
  ceiling:  { geometry: 'horiz_down',    fluid: 'air',   Ts: 65, Tinf: 25, L: 0.80, tilt: 30 },
  roof:     { geometry: 'inclined_down', fluid: 'air',   Ts: 55, Tinf: 28, L: 1.20, tilt: 45 },
  pipe:     { geometry: 'cylinder',      fluid: 'water', Ts: 70, Tinf: 20, L: 0.10, tilt: 30 }
};

const els = {
  geometry: document.getElementById('geometry'),
  fluid: document.getElementById('fluid'),
  tiltControlBox: document.getElementById('tiltControlBox'),
  sliderTilt: document.getElementById('sliderTilt'),
  valTilt: document.getElementById('valTilt'),
  sliderTs: document.getElementById('sliderTs'),
  sliderTinf: document.getElementById('sliderTinf'),
  sliderL: document.getElementById('sliderL'),
  valTs: document.getElementById('valTs'),
  valTinf: document.getElementById('valTinf'),
  valL: document.getElementById('valL'),
  toggleCallouts: document.getElementById('toggleCallouts'),
  toggleBL: document.getElementById('toggleBL'),
  customBadge: document.getElementById('customBadge'),
  diagnosisBox: document.getElementById('diagnosisBox'),
  regimeBadge: document.getElementById('regimeBadge'),
  corrLabel: document.getElementById('corrLabel'),
  activeContextPill: document.getElementById('activeContextPill'),
  metricTf: document.getElementById('metricTf'),
  mGr: document.getElementById('mGr'),
  mPr: document.getElementById('mPr'),
  mRa: document.getElementById('mRa'),
  mNu: document.getElementById('mNu'),
  mH: document.getElementById('mH'),
  mQ: document.getElementById('mQ'),
  chart1: document.getElementById('chart1'),
  chart1Title: document.getElementById('chart1Title'),
  chart1Meta: document.getElementById('chart1Meta'),
  chart1Caption: document.getElementById('chart1Caption'),
  chart2: document.getElementById('chart2'),
  chart2Title: document.getElementById('chart2Title'),
  chart2Meta: document.getElementById('chart2Meta'),
  chart2Caption: document.getElementById('chart2Caption'),
  btnPause: document.getElementById('btnPause'),
  btnFlipTemp: document.getElementById('btnFlipTemp'),
  btnFlipTempCompare: document.getElementById('btnFlipTempCompare'),
  calcContent: document.getElementById('calcContent'),
  compareContent: document.getElementById('compareContent')
};

let activePreset = 'heatsink';
let activeTab = 'sim';
let isPaused = false;

const sim = new ConvectionSim(document.getElementById('simCanvas'));

function formatSci(num) {
  if (num === 0) return '0';
  if (Math.abs(num) >= 1e4 || Math.abs(num) < 0.01) return num.toExponential(2);
  return num.toFixed(2);
}

function syncPresetButtons() {
  document.querySelectorAll('.preset-btn').forEach(btn => {
    const isActive = btn.dataset.preset === activePreset;
    btn.className = isActive
      ? 'preset-btn text-left text-xs p-2 rounded-lg border border-blue-500 bg-blue-50 font-semibold text-blue-800 shadow-xs transition'
      : 'preset-btn text-left text-xs p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 transition';
  });
  els.customBadge.classList.toggle('hidden', activePreset !== null);
}

function switchTab(tabName) {
  activeTab = tabName;
  ['sim', 'calc', 'compare'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== tabName);
  });
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const active = btn.dataset.tab === tabName;
    btn.className = active
      ? 'tab-btn px-3.5 py-1.5 text-xs font-bold rounded-lg transition bg-blue-600 text-white shadow-xs'
      : 'tab-btn px-3.5 py-1.5 text-xs font-semibold rounded-lg transition text-slate-600 hover:bg-slate-100';
  });
  if (tabName === 'sim') {
    setTimeout(() => { sim.resize(); update(); }, 20);
  } else {
    update();
  }
}

function renderCalculationTab(params, res) {
  const gMeta = GEOM_META[params.geometry];
  const d = gMeta.dimLabel;
  const absDT = Math.abs(res.dT);
  const isInclined = params.geometry === 'inclined_up' || params.geometry === 'inclined_down';

  els.calcContent.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">1. Andaian Fizikal Model</h3>
        <ul class="text-xs text-slate-700 space-y-1.5 list-disc pl-4">
          <li>Aliran dalam keadaan <strong>mantap (steady-state)</strong> dengan penghampiran Boussinesq.</li>
          <li>Suhu permukaan <strong>isoterma (T<sub>s</sub> = ${params.Ts}°C)</strong> dan suhu ambien malar (T<sub>∞</sub> = ${params.Tinf}°C).</li>
          <li>Pemindahan haba melalui <strong>sinaran (radiation)</strong> diabaikan bagi memfokuskan olakan.</li>
          ${isInclined ? `<li>Bagi plat senget (θ = ${params.tilt}°), pecutan graviti berkesan ialah <strong>g<sub>eff</sub> = g·cos(${params.tilt}°) = ${res.gEff.toFixed(2)} m/s²</strong> (had sah buku teks: 0° ≤ θ ≤ 60°).</li>` : `<li>Semua sifat termofizikal dinilai pada suhu filem <strong>T<sub>f</sub> = ${res.Tf.toFixed(1)}°C</strong>.</li>`}
        </ul>
      </div>

      <div class="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200">
        <h3 class="text-xs font-bold uppercase tracking-wider text-blue-800 mb-2">2. Sifat ${res.props.name} pada T<sub>f</sub> = ${res.Tf.toFixed(1)}°C</h3>
        <div class="space-y-1.5 text-xs font-mono text-slate-800">
          <div class="flex justify-between"><span>Kelikatan Kinematik (ν)</span><strong>${res.props.nu.toExponential(2)} m²/s</strong></div>
          <div class="flex justify-between"><span>Kekonduksian Terma (k)</span><strong>${res.props.k.toFixed(4)} W/m·K</strong></div>
          <div class="flex justify-between"><span>Nombor Prandtl (Pr)</span><strong>${res.props.Pr.toFixed(2)}</strong></div>
          <div class="flex justify-between"><span>Pekali Pengembangan (β)</span><strong>${res.props.beta.toExponential(2)} K⁻¹</strong></div>
        </div>
        <p class="text-[11px] text-blue-700 mt-2">${res.props.isGas ? 'Untuk gas unggul, β = 1 / T_f(K).' : 'Untuk cecair, β diperoleh daripada jadual sifat termofizikal.'}</p>
      </div>

      <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
        <h3 class="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">3. Semakan Dimensi & Realiti</h3>
        <div class="text-xs text-emerald-950 space-y-1.5">
          <p><strong>Geometri:</strong> ${gMeta.name} (${d} = ${params.L.toFixed(2)} m${isInclined ? `, θ = ${params.tilt}°` : ''})</p>
          <p><strong>Rejim Dikesan:</strong> <span class="font-bold">${res.regime}</span></p>
          <p><strong>Korelasi Aktif:</strong> ${res.correlation}</p>
          <p class="pt-1 text-[11px] text-emerald-800">Julat ralat tipikal korelasi empirikal buku teks berbanding eksperimen sebenar ialah <strong>±10% hingga ±20%</strong>.</p>
        </div>
      </div>
    </div>

    <div class="border border-slate-200 rounded-xl overflow-hidden">
      <div class="bg-slate-900 text-white px-4 py-2 text-xs font-bold uppercase tracking-wider">
        Langkah Pengiraan Berangka (Unit SI)
      </div>
      <div class="divide-y divide-slate-100 text-xs">
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 1: Suhu Filem (T<sub>f</sub>)</div>
          <div class="md:col-span-6 font-mono text-slate-600">T<sub>f</sub> = (T<sub>s</sub> + T<sub>∞</sub>) / 2 = (${params.Ts} + ${params.Tinf}) / 2</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-blue-700">${res.Tf.toFixed(1)} °C (${(res.Tf + 273.15).toFixed(1)} K)</div>
        </div>
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 2: Nombor Grashof (Gr)</div>
          <div class="md:col-span-6 font-mono text-slate-600">Gr = ${isInclined ? `(g·cos ${params.tilt}°)` : 'g'}·β·|T<sub>s</sub>−T<sub>∞</sub>|·${d}³ / ν² = ${res.gEff.toFixed(2)} · ${res.props.beta.toExponential(2)} · ${absDT} · (${params.L.toFixed(2)})³ / (${res.props.nu.toExponential(2)})²</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-slate-900">${formatSci(res.Gr)}</div>
        </div>
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 3: Nombor Rayleigh (Ra)</div>
          <div class="md:col-span-6 font-mono text-slate-600">Ra = Gr · Pr = ${formatSci(res.Gr)} · ${res.props.Pr.toFixed(2)}</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-amber-700">${formatSci(res.Ra)}</div>
        </div>
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-50/70">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 4: Nombor Nusselt (Nū)</div>
          <div class="md:col-span-6 font-mono text-slate-700">${res.formulaText}</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-emerald-700">${res.Nu.toFixed(2)}</div>
        </div>
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 5: Pekali Olakan (h̄)</div>
          <div class="md:col-span-6 font-mono text-slate-600">h̄ = (Nū · k) / ${d} = (${res.Nu.toFixed(2)} · ${res.props.k.toFixed(4)}) / ${params.L.toFixed(2)}</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-cyan-700">${res.h.toFixed(2)} W/m²·K</div>
        </div>
        <div class="p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-rose-50/40">
          <div class="md:col-span-3 font-bold text-slate-800">Langkah 6: Kadar Haba (Q̇ / m)</div>
          <div class="md:col-span-6 font-mono text-slate-600">Q̇/m = h̄ · A' · (T<sub>s</sub> − T<sub>∞</sub>) = ${res.h.toFixed(2)} · ${(res.areaPerMeter || params.L).toFixed(2)} · (${res.dT})</div>
          <div class="md:col-span-3 md:text-right font-mono font-bold text-rose-700">${res.Q.toFixed(1)} W/m</div>
        </div>
      </div>
    </div>
  `;
}

function renderCompareTab(params) {
  const isHot = params.Ts > params.Tinf;
  const isZero = Math.abs(params.Ts - params.Tinf) < 0.1;

  const contexts = {
    vertical: isHot
      ? 'Aliran apungan naik lancar selari dinding (g penuh = 9.81 m/s²). Pilihan seimbang untuk heatsink & dinding bilik.'
      : 'Bendalir sejuk memecut turun di sepanjang dinding (seperti kaca tingkap berhawa dingin).',
    inclined_up: `Plat senget θ=${params.tilt}° (g·cos θ = ${(9.81 * Math.cos(params.tilt * Math.PI / 180)).toFixed(2)} m/s²). ${isHot ? 'Komponen g·sin θ menarik udara panas menjauhi plat (seperti panel solar).' : 'Komponen g·sin θ menekan udara sejuk rapat ke permukaan.'}`,
    inclined_down: `Plat senget θ=${params.tilt}° (g·cos θ = ${(9.81 * Math.cos(params.tilt * Math.PI / 180)).toFixed(2)} m/s²). ${isHot ? 'Komponen g·sin θ menekan udara panas rapat ke dinding (aliran stabil & melekat, cth: bawah bumbung).' : 'Komponen g·sin θ menarik udara sejuk menjauhi permukaan.'}`,
    horiz_up: isHot
      ? 'Sangat cekap! Udara panas naik bebas ke ruang terbuka tanpa halangan (pemanas lantai).'
      : 'TERPERANGKAP! Bendalir sejuk mendap di atas plat dan sukar mengalir keluar → h̄ jatuh mendadak.',
    horiz_down: isHot
      ? 'TERPERANGKAP! Bendalir panas tersekat di bawah plat dan merayap perlahan ke pinggir → h̄ paling lemah.'
      : 'Sangat cekap! Bendalir sejuk jatuh bebas ke bawah tanpa halangan (prinsip penyaman udara).',
    cylinder: 'Aliran membelah mengelilingi lengkung luar paip; h(θ) paling tinggi di titik genangan dan luas permukaan (πD) lebih besar per meter.'
  };

  const items = Object.keys(GEOM_META).map(key => {
    const r = calculateNaturalConvection({ ...params, geometry: key });
    return { key, meta: GEOM_META[key], res: r, context: contexts[key], active: key === params.geometry };
  });

  const maxH = Math.max(0.1, ...items.map(i => i.res.h));
  const minH = Math.max(0.1, ...items.map(i => i.res.h > 0 ? i.res.h : 0.1));
  const best = items.reduce((a, b) => (b.res.h > a.res.h ? b : a));
  const worst = items.reduce((a, b) => (b.res.h < a.res.h ? b : a));

  els.compareContent.innerHTML = `
    <div class="p-3.5 rounded-xl ${isZero ? 'bg-slate-100 border-slate-200' : (isHot ? 'bg-rose-50/70 border-rose-200' : 'bg-blue-50/70 border-blue-200')} border text-xs leading-relaxed">
      <strong class="text-slate-900">Senario Aktif (${isZero ? 'Tiada ΔT' : (isHot ? 'Permukaan Panas: T_s > T_∞' : 'Permukaan Sejuk: T_s < T_∞')}):</strong>
      ${isZero
        ? 'Tetapkan perbezaan suhu (T_s ≠ T_∞) untuk membandingkan kecekapan orientasi.'
        : `Pada bendalir <strong>${best.res.props.name}</strong>, L = <strong>${params.L.toFixed(2)} m</strong>, dan sudut senget θ = <strong>${params.tilt}°</strong>, orientasi paling cekap ialah <strong>${best.meta.name}</strong> (h̄ = ${best.res.h.toFixed(1)} W/m²K) — iaitu <strong>${(best.res.h / minH).toFixed(1)}× lebih tinggi</strong> berbanding <strong>${worst.meta.name}</strong> (h̄ = ${worst.res.h.toFixed(1)} W/m²K).`}
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      ${items.map(item => {
        const pct = Math.round((item.res.h / maxH) * 100);
        const mult = isZero ? '0.0' : (item.res.h / minH).toFixed(1);
        return `
          <div class="p-3.5 rounded-xl border ${item.active ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-200' : 'border-slate-200 bg-white'} flex flex-col justify-between gap-2">
            <div>
              <div class="flex items-center justify-between gap-1.5 mb-1.5">
                <span class="text-xs font-bold text-slate-900">${item.meta.name} ${item.active ? '<span class="text-[9px] bg-blue-600 text-white px-1.5 py-0.5 rounded ml-1">Aktif</span>' : ''}</span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full ${item.res.isTrapped || item.res.outOfRange ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}">${item.res.regime}</span>
              </div>
              <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden mb-2">
                <div class="h-full ${item.res.isTrapped ? 'bg-amber-500' : (item.active ? 'bg-blue-600' : 'bg-sky-500')} rounded-full" style="width:${pct}%"></div>
              </div>
              <div class="grid grid-cols-3 gap-1.5 text-[11px] font-mono bg-slate-50 border border-slate-100 rounded-lg p-2 mb-2">
                <div><span class="block text-[9.5px] text-slate-400">h̄ (W/m²K)</span><strong>${item.res.h.toFixed(1)}</strong></div>
                <div><span class="block text-[9.5px] text-slate-400">Q̇ / m</span><strong>${item.res.Q.toFixed(0)} W</strong></div>
                <div><span class="block text-[9.5px] text-slate-400">Nisbah</span><strong class="text-indigo-700">${mult}×</strong></div>
              </div>
              <p class="text-[11px] text-slate-600 leading-relaxed">${item.context}</p>
            </div>
            <button data-select-geom="${item.key}" class="select-geom-btn self-start text-[11px] font-semibold text-blue-700 hover:underline">
              Uji pada Simulasi →
            </button>
          </div>
        `;
      }).join('')}
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
      <div class="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs leading-relaxed">
        <h3 class="font-bold text-amber-900 mb-1">❌ Salah Faham Lazim Pelajar</h3>
        <p class="text-amber-950">"Formula plat senget g·cos(θ) boleh digunakan sehingga θ = 85°." — <strong>Salah!</strong> Apabila θ > 60°, komponen g·sin(θ) menjadi dominan dan aliran bertukar kepada kelakuan plat mendatar (kepulan 3D atau stratifikasi).</p>
      </div>
      <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs leading-relaxed">
        <h3 class="font-bold text-emerald-900 mb-1">✅ Prinsip Reka Bentuk Jurutera</h3>
        <p class="text-emerald-950">Mencondongkan plat panas dari mendatar bawah ke sudut <strong>30°–45°</strong> sudah cukup untuk memecahkan zon haba terperangkap dan meningkatkan penyejukan semula jadi secara drastik.</p>
      </div>
    </div>
  `;

  document.querySelectorAll('.select-geom-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activePreset = null;
      els.geometry.value = btn.dataset.selectGeom;
      switchTab('sim');
    });
  });
}

function update() {
  const geom = els.geometry.value;
  const isInclined = geom === 'inclined_up' || geom === 'inclined_down';
  els.tiltControlBox.classList.toggle('hidden', !isInclined);

  const params = {
    geometry: geom,
    fluid: els.fluid.value,
    Ts: Number(els.sliderTs.value),
    Tinf: Number(els.sliderTinf.value),
    L: Number(els.sliderL.value),
    tilt: Number(els.sliderTilt.value)
  };

  els.valTs.textContent = `${params.Ts} °C`;
  els.valTinf.textContent = `${params.Tinf} °C`;
  els.valL.textContent = `${params.L.toFixed(2)} m`;
  els.valTilt.textContent = `${params.tilt}°`;

  const res = calculateNaturalConvection(params);

  els.activeContextPill.textContent = `${GEOM_META[params.geometry].short}${isInclined ? ` (${params.tilt}°)` : ''} | ${res.props.name} | Ts=${params.Ts}°C, T∞=${params.Tinf}°C, L=${params.L.toFixed(2)}m`;
  els.metricTf.textContent = `T_f = ${res.Tf.toFixed(1)} °C`;
  els.mGr.textContent = formatSci(res.Gr);
  els.mPr.textContent = res.props.Pr.toFixed(2);
  els.mRa.textContent = formatSci(res.Ra);
  els.mNu.textContent = res.Nu.toFixed(1);
  els.mH.textContent = `${res.h.toFixed(2)} W/m²·K`;
  els.mQ.textContent = `${res.Q.toFixed(1)} W/m`;
  els.corrLabel.textContent = res.correlation;

  els.regimeBadge.textContent = res.regime;
  const badgeStyles = {
    good: 'bg-emerald-100 text-emerald-800',
    warn: 'bg-amber-100 text-amber-800',
    turbulent: 'bg-rose-100 text-rose-800',
    neutral: 'bg-slate-200 text-slate-700'
  };
  els.regimeBadge.className = `text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badgeStyles[res.diagnosis.level]}`;

  const diagStyles = {
    good: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    warn: 'bg-amber-50 border-amber-200 text-amber-900',
    turbulent: 'bg-rose-50 border-rose-200 text-rose-900',
    neutral: 'bg-slate-100 border-slate-200 text-slate-700'
  };
  els.diagnosisBox.className = `mt-auto p-3 rounded-lg border text-xs leading-relaxed ${diagStyles[res.diagnosis.level]}`;
  els.diagnosisBox.innerHTML = `<strong class="block mb-0.5">Diagnosis Fizikal:</strong>${res.diagnosis.text}`;

  syncPresetButtons();
  if (activeTab === 'sim') {
    renderAdaptiveCharts(els, params, res);
  } else if (activeTab === 'calc') {
    renderCalculationTab(params, res);
  } else if (activeTab === 'compare') {
    renderCompareTab(params);
  }

  sim.updateState(params, res, {
    showCallouts: els.toggleCallouts.checked,
    showBL: els.toggleBL.checked,
    isPaused
  });
}

function flipTemperatures() {
  const oldTs = els.sliderTs.value;
  els.sliderTs.value = els.sliderTinf.value;
  els.sliderTinf.value = oldTs;
  activePreset = null;
  update();
}

['geometry', 'fluid', 'sliderTs', 'sliderTinf', 'sliderL', 'sliderTilt'].forEach(id => {
  els[id].addEventListener('input', () => {
    activePreset = null;
    update();
  });
});

['toggleCallouts', 'toggleBL'].forEach(id => {
  els[id].addEventListener('input', update);
});

document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    activePreset = btn.dataset.preset;
    const p = PRESETS[activePreset];
    els.geometry.value = p.geometry;
    els.fluid.value = p.fluid;
    els.sliderTs.value = p.Ts;
    els.sliderTinf.value = p.Tinf;
    els.sliderL.value = p.L;
    els.sliderTilt.value = p.tilt;
    update();
  });
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('.goto-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.goto));
});

els.btnFlipTemp.addEventListener('click', flipTemperatures);
els.btnFlipTempCompare.addEventListener('click', flipTemperatures);

els.btnPause.addEventListener('click', () => {
  isPaused = !isPaused;
  els.btnPause.textContent = isPaused ? '▶ Main' : '⏸ Jeda';
  els.btnPause.className = isPaused
    ? 'text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg hover:bg-emerald-200 transition'
    : 'text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-1.5 rounded-lg hover:bg-amber-200 transition';
  update();
});

document.getElementById('btnFullscreen').addEventListener('click', () => {
  window.open(window.location.href, '_blank');
});

function loop() {
  if (activeTab === 'sim') sim.draw();
  requestAnimationFrame(loop);
}

update();
loop();
