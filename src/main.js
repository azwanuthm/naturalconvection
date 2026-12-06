import { calculateNaturalConvection } from './physics.js';
import { ConvectionSim } from './simulation.js';

const PRESETS = {
  heatsink: { geometry: 'vertical', fluid: 'air', Ts: 80, Tinf: 25, L: 0.30 },
  floor:    { geometry: 'horiz_up', fluid: 'air', Ts: 45, Tinf: 20, L: 1.00 },
  ceiling:  { geometry: 'horiz_down', fluid: 'air', Ts: 65, Tinf: 25, L: 0.80 },
  pipe:     { geometry: 'cylinder', fluid: 'water', Ts: 70, Tinf: 20, L: 0.10 }
};

const GEOM_LABELS = [
  { key: 'vertical',   label: 'Plat Menegak' },
  { key: 'horiz_up',   label: 'Mendatar Atas' },
  { key: 'horiz_down', label: 'Mendatar Bawah' },
  { key: 'cylinder',   label: 'Silinder Mendatar' }
];

const els = {
  geometry: document.getElementById('geometry'),
  fluid: document.getElementById('fluid'),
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
  metricTf: document.getElementById('metricTf'),
  mGr: document.getElementById('mGr'),
  mPr: document.getElementById('mPr'),
  mRa: document.getElementById('mRa'),
  mNu: document.getElementById('mNu'),
  mH: document.getElementById('mH'),
  mQ: document.getElementById('mQ'),
  velMeta: document.getElementById('velMeta'),
  tempMeta: document.getElementById('tempMeta'),
  chartVel: document.getElementById('chartVel'),
  chartTemp: document.getElementById('chartTemp'),
  btnPause: document.getElementById('btnPause'),
  btnCompare: document.getElementById('btnCompare'),
  btnCloseCompare: document.getElementById('btnCloseCompare'),
  comparePanel: document.getElementById('comparePanel'),
  compareBars: document.getElementById('compareBars')
};

let activePreset = 'heatsink';
let isPaused = false;

const sim = new ConvectionSim(document.getElementById('simCanvas'));

function formatSci(num) {
  if (num === 0) return '0';
  if (Math.abs(num) >= 1e4 || Math.abs(num) < 0.01) return num.toExponential(2);
  return num.toFixed(2);
}

// Kemas kini nyalaan biru pada butang pratetap aktif
function syncPresetButtons() {
  document.querySelectorAll('.preset-btn').forEach(btn => {
    const isActive = btn.dataset.preset === activePreset;
    btn.className = isActive
      ? 'preset-btn text-left text-xs p-2 rounded-lg border border-blue-500 bg-blue-50 font-semibold text-blue-800 shadow-xs transition'
      : 'preset-btn text-left text-xs p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-700 transition';
  });
  els.customBadge.classList.toggle('hidden', activePreset !== null);
}

// Graf 1: Profil Halaju Dinamik u(y) ikut rejim & halaju ciri
function drawVelocityChart(canvas, res) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width = canvas.parentElement.clientWidth - 24;
  const H = canvas.height = 125;
  ctx.clearRect(0, 0, W, H);

  const padL = 34, padR = 12, padT = 14, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Paksi
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '9.5px sans-serif';
  ctx.fillText('y=0', padL - 6, H - 7);
  ctx.fillText('y=δ', W - padR - 18, H - 7);

  if (Math.abs(res.dT) < 0.1) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('u(y) = 0 (Tiada Aliran)', padL + 20, padT + plotH / 2);
    return;
  }

  // Skala relatif berdasarkan uMax (0.05 .. 1.0 m/s dipetakan jelas)
  const heightScale = res.isTrapped ? 0.25 : Math.min(1, Math.max(0.28, Math.log10(1 + res.uMax * 12) / 1.1));
  const color = res.isTrapped ? '#d97706' : (res.isTurbulent ? '#e11d48' : '#2563eb');

  // Kawasan teduhan di bawah lengkung
  ctx.beginPath();
  ctx.moveTo(padL, H - padB);
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60;
    let shape = 0;
    if (res.isTurbulent) {
      // Profil turbulen lebih curam di dinding & lebih penuh
      shape = (Math.pow(eta, 1 / 7) * Math.pow(1 - eta, 2.2)) / 0.42;
    } else {
      // Profil laminar piawai: eta * (1 - eta)^2
      shape = (eta * Math.pow(1 - eta, 2)) / 0.148;
    }
    const x = padL + eta * plotW;
    const y = (H - padB) - Math.min(1, shape * heightScale) * plotH;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(padL + plotW, H - padB);
  ctx.closePath();
  ctx.fillStyle = color + '20';
  ctx.fill();

  // Garisan lengkung utama
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60;
    const shape = res.isTurbulent
      ? (Math.pow(eta, 1 / 7) * Math.pow(1 - eta, 2.2)) / 0.42
      : (eta * Math.pow(1 - eta, 2)) / 0.148;
    const x = padL + eta * plotW;
    const y = (H - padB) - Math.min(1, shape * heightScale) * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Label paksi Y & arah
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 9.5px monospace';
  ctx.fillText(res.uMax.toFixed(2), 2, padT + 4);
  ctx.fillText('0', 20, H - padB + 3);
  ctx.fillStyle = color;
  ctx.font = '9.5px sans-serif';
  ctx.fillText(res.dT > 0 ? 'Arah: Naik ↑' : 'Arah: Turun ↓', W - 74, padT + 6);
}

// Graf 2: Profil Suhu Sebenar T(y) + Garisan Tangen Kecerunan Dinding + Penanda δ_t vs δ
function drawTempChart(canvas, params, res) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width = canvas.parentElement.clientWidth - 24;
  const H = canvas.height = 125;
  ctx.clearRect(0, 0, W, H);

  const padL = 34, padR = 12, padT = 14, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB);
  ctx.stroke();

  const minT = Math.min(params.Ts, params.Tinf, 0);
  const maxT = Math.max(params.Ts, params.Tinf, 100);
  const mapY = (T) => (H - padB) - ((T - minT) / Math.max(1, maxT - minT)) * plotH;

  // Penanda kedudukan δ_t relatif kepada δ (kesan Pr)
  const dtX = padL + Math.min(1, res.blRatio) * plotW;
  ctx.strokeStyle = '#f59e0b';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(dtX, padT); ctx.lineTo(dtX, H - padB);
  ctx.stroke();
  ctx.setLineDash([]);

  // Garis suhu ambien T_inf
  const yInf = mapY(params.Tinf);
  ctx.strokeStyle = '#94a3b8';
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, yInf); ctx.lineTo(W - padR, yInf);
  ctx.stroke();
  ctx.setLineDash([]);

  // Lengkung suhu T(y)
  const isHot = res.dT >= 0;
  ctx.strokeStyle = isHot ? '#dc2626' : '#2563eb';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const exp = res.isTurbulent ? 3.5 : 2.0; // Turbulen: cerun lebih curam di dinding
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60; // 0 .. 1 merentasi δ
    const etaT = Math.min(1, eta / Math.max(0.18, res.blRatio));
    const T = params.Tinf + (params.Ts - params.Tinf) * Math.pow(1 - etaT, exp);
    const x = padL + eta * plotW;
    const y = mapY(T);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Garisan tangen kecerunan haba di dinding (-dT/dy|_{y=0})
  if (Math.abs(res.dT) >= 0.1) {
    const yWall = mapY(params.Ts);
    const tangentEndX = padL + (Math.max(0.18, res.blRatio) / exp) * plotW;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(padL, yWall);
    ctx.lineTo(Math.min(W - padR, tangentEndX), yInf);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Label paksi
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 9.5px monospace';
  ctx.fillText(`${Math.round(maxT)}°`, 4, padT + 4);
  ctx.fillText(`${Math.round(minT)}°`, 8, H - padB + 3);
  ctx.fillStyle = '#d97706';
  ctx.font = 'bold 9.5px sans-serif';
  ctx.fillText('δ_t', Math.max(padL + 6, Math.min(W - 28, dtX - 6)), H - 7);
  ctx.fillStyle = '#64748b';
  ctx.font = '9.5px sans-serif';
  ctx.fillText('y=0', padL - 6, H - 7);
}

// Panel Bandingkan Orientasi (4 geometri serentak)
function updateComparePanel(params) {
  if (els.comparePanel.classList.contains('hidden')) return;
  const items = GEOM_LABELS.map(g => {
    const r = calculateNaturalConvection({ ...params, geometry: g.key });
    return { ...g, h: r.h, Q: r.Q, regime: r.regime, active: g.key === params.geometry };
  });
  const maxH = Math.max(0.1, ...items.map(i => i.h));

  els.compareBars.innerHTML = items.map(item => {
    const pct = Math.round((item.h / maxH) * 100);
    return `
      <div class="p-2.5 rounded-lg border ${item.active ? 'border-indigo-500 bg-indigo-50/70' : 'border-slate-200 bg-slate-50'}">
        <div class="flex justify-between items-center text-xs mb-1">
          <span class="font-bold ${item.active ? 'text-indigo-800' : 'text-slate-700'}">${item.label}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">${item.regime}</span>
        </div>
        <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden mb-1.5">
          <div class="h-full ${item.active ? 'bg-indigo-600' : 'bg-blue-400'} rounded-full" style="width:${pct}%"></div>
        </div>
        <div class="flex justify-between text-[11px] font-mono text-slate-700">
          <span>h̄ = <strong>${item.h.toFixed(1)}</strong> W/m²K</span>
          <span>Q̇ = <strong>${item.Q.toFixed(0)}</strong> W/m</span>
        </div>
      </div>
    `;
  }).join('');
}

function update() {
  const params = {
    geometry: els.geometry.value,
    fluid: els.fluid.value,
    Ts: Number(els.sliderTs.value),
    Tinf: Number(els.sliderTinf.value),
    L: Number(els.sliderL.value)
  };

  els.valTs.textContent = `${params.Ts} °C`;
  els.valTinf.textContent = `${params.Tinf} °C`;
  els.valL.textContent = `${params.L.toFixed(2)} m`;

  const res = calculateNaturalConvection(params);

  els.metricTf.textContent = `T_f = ${res.Tf.toFixed(1)} °C`;
  els.mGr.textContent = formatSci(res.Gr);
  els.mPr.textContent = res.props.Pr.toFixed(2);
  els.mRa.textContent = formatSci(res.Ra);
  els.mNu.textContent = res.Nu.toFixed(1);
  els.mH.textContent = `${res.h.toFixed(2)} W/m²·K`;
  els.mQ.textContent = `${res.Q.toFixed(1)} W/m`;
  els.corrLabel.textContent = res.correlation;

  els.velMeta.textContent = `u_max ≈ ${res.uMax.toFixed(2)} m/s`;
  els.tempMeta.textContent = `δ_t/δ ≈ ${res.blRatio.toFixed(2)}`;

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
  drawVelocityChart(els.chartVel, res);
  drawTempChart(els.chartTemp, params, res);
  updateComparePanel(params);

  sim.updateState(params, res, {
    showCallouts: els.toggleCallouts.checked,
    showBL: els.toggleBL.checked,
    isPaused
  });
}

// Perubahan manual menukar status kepada Tersuai (nyalaan pratetap padam)
['geometry', 'fluid', 'sliderTs', 'sliderTinf', 'sliderL'].forEach(id => {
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
    update();
  });
});

els.btnPause.addEventListener('click', () => {
  isPaused = !isPaused;
  els.btnPause.textContent = isPaused ? '▶ Main' : '⏸ Jeda';
  els.btnPause.className = isPaused
    ? 'text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-1.5 rounded-lg hover:bg-emerald-200 transition'
    : 'text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-1.5 rounded-lg hover:bg-amber-200 transition';
  update();
});

els.btnCompare.addEventListener('click', () => {
  els.comparePanel.classList.toggle('hidden');
  update();
});

els.btnCloseCompare.addEventListener('click', () => {
  els.comparePanel.classList.add('hidden');
});

document.getElementById('btnFullscreen').addEventListener('click', () => {
  window.open(window.location.href, '_blank');
});

function loop() {
  sim.draw();
  requestAnimationFrame(loop);
}

update();
loop();
