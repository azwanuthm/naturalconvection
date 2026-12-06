import { calculateNaturalConvection } from './physics.js';
import { ConvectionSim } from './simulation.js';

const PRESETS = {
  heatsink: { geometry: 'vertical', fluid: 'air', Ts: 80, Tinf: 25, L: 0.30 },
  floor:    { geometry: 'horiz_up', fluid: 'air', Ts: 45, Tinf: 20, L: 1.00 },
  ceiling:  { geometry: 'horiz_down', fluid: 'air', Ts: 65, Tinf: 25, L: 0.80 },
  pipe:     { geometry: 'cylinder', fluid: 'water', Ts: 70, Tinf: 20, L: 0.10 }
};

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
  chartVel: document.getElementById('chartVel'),
  chartTemp: document.getElementById('chartTemp')
};

const sim = new ConvectionSim(document.getElementById('simCanvas'));

function formatSci(num) {
  if (num === 0) return '0';
  if (Math.abs(num) >= 1e4 || Math.abs(num) < 0.01) return num.toExponential(2);
  return num.toFixed(2);
}

function drawProfileChart(canvas, type, res) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width = canvas.parentElement.clientWidth - 24;
  const H = canvas.height = 115;
  ctx.clearRect(0, 0, W, H);

  // Paksi
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, 10); ctx.lineTo(28, H - 18); ctx.lineTo(W - 10, H - 18);
  ctx.stroke();

  if (Math.abs(res.dT) < 0.1) return;

  ctx.strokeStyle = type === 'vel' ? '#2563eb' : '#ef4444';
  ctx.lineWidth = 2.5;
  ctx.beginPath();

  const plotW = W - 44, plotH = H - 32;
  for (let i = 0; i <= 50; i++) {
    const eta = i / 50; // 0 di dinding, 1 di pinggir lapisan sempadan
    let val = 0;
    if (type === 'vel') {
      // Profil halaju olakan semula jadi: u ~ eta * (1 - eta)^2
      val = (eta * Math.pow(1 - eta, 2)) / 0.148;
    } else {
      // Profil suhu: theta ~ (1 - eta)^2
      val = Math.pow(1 - eta, 2);
    }
    const x = 28 + eta * plotW;
    const y = (H - 18) - val * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '10px sans-serif';
  ctx.fillText('y = 0 (Dinding)', 26, H - 4);
  ctx.fillText('y = δ', W - 34, H - 4);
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

  // Kemas kini Metrik
  els.metricTf.textContent = `T_f = ${res.Tf.toFixed(1)} °C`;
  els.mGr.textContent = formatSci(res.Gr);
  els.mPr.textContent = res.props.Pr.toFixed(2);
  els.mRa.textContent = formatSci(res.Ra);
  els.mNu.textContent = res.Nu.toFixed(1);
  els.mH.textContent = `${res.h.toFixed(2)} W/m²·K`;
  els.mQ.textContent = `${res.Q.toFixed(1)} W/m`;
  els.corrLabel.textContent = res.correlation;

  // Kemas kini Lencana Rejim & Kotak Diagnosis
  els.regimeBadge.textContent = res.regime;
  const diagStyles = {
    good: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    warn: 'bg-amber-50 border-amber-200 text-amber-900',
    turbulent: 'bg-rose-50 border-rose-200 text-rose-900',
    neutral: 'bg-slate-100 border-slate-200 text-slate-700'
  };
  els.diagnosisBox.className = `mt-auto p-3 rounded-lg border text-xs leading-relaxed ${diagStyles[res.diagnosis.level]}`;
  els.diagnosisBox.innerHTML = `<strong class="block mb-0.5">Diagnosis Fizikal:</strong>${res.diagnosis.text}`;

  // Lukis 2 Graf Berasingan
  drawProfileChart(els.chartVel, 'vel', res);
  drawProfileChart(els.chartTemp, 'temp', res);

  // Hantar ke enjin animasi
  sim.updateState(params, res, {
    showCallouts: els.toggleCallouts.checked,
    showBL: els.toggleBL.checked
  });
}

// Pendengar Acara
['geometry', 'fluid', 'sliderTs', 'sliderTinf', 'sliderL', 'toggleCallouts', 'toggleBL'].forEach(id => {
  els[id].addEventListener('input', update);
});

document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const p = PRESETS[btn.dataset.preset];
    els.geometry.value = p.geometry;
    els.fluid.value = p.fluid;
    els.sliderTs.value = p.Ts;
    els.sliderTinf.value = p.Tinf;
    els.sliderL.value = p.L;
    update();
  });
});

document.getElementById('btnFullscreen').addEventListener('click', () => {
  window.open(window.location.href, '_blank');
});

// Gelung Animasi 60 FPS
function loop() {
  sim.draw();
  requestAnimationFrame(loop);
}

update();
loop();
