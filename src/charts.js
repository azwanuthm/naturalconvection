// Enjin Graf Adaptif v5 (Menyokong Plat Menegak, Senget, Mendatar & Silinder)

function initCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width = Math.max(200, canvas.parentElement.clientWidth - 24);
  const H = canvas.height = 128;
  ctx.clearRect(0, 0, W, H);
  return { ctx, W, H, padL: 40, padR: 14, padT: 16, padB: 22 };
}

function drawAxes(ctx, W, H, padL, padR, padT, padB) {
  ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB);
  ctx.stroke();
}

export function renderAdaptiveCharts(els, params, res) {
  const g = params.geometry;

  if (g === 'vertical' || g === 'inclined_up' || g === 'inclined_down') {
    const isInc = g !== 'vertical';
    els.chart1Title.textContent = isInc ? "Halaju Selari Plat u(n) [Keratan A–A']" : "Profil Halaju u(y) [Keratan A–A']";
    els.chart1Meta.textContent = `u_max ≈ ${res.uMax.toFixed(2)} m/s`;
    els.chart1Caption.textContent = isInc
      ? `Dipacu oleh g·cos(${params.tilt}°) = ${res.gEff.toFixed(2)} m/s² selari dengan permukaan.`
      : "u = 0 di dinding (tanpa gelincir) & di luar lapisan sempadan δ.";
    drawVerticalVel(els.chart1, res, isInc ? 'n=0' : 'y=0', isInc ? 'n=δ' : 'y=δ');

    els.chart2Title.textContent = isInc ? "Profil Suhu Normal T(n) [Keratan A–A']" : "Profil Suhu T(y) [Keratan A–A']";
    els.chart2Meta.textContent = `δ_t/δ ≈ ${res.blRatio.toFixed(2)}`;
    els.chart2Caption.textContent = "Garis putus hitam = kecerunan dinding (-dT/dn); lebih curam = h̄ lebih tinggi.";
    drawTempDecay(els.chart2, params, res, isInc ? 'n=0' : 'y=0', isInc ? 'n=δ' : 'y=δ');
  } else if (g === 'horiz_up') {
    els.chart1Title.textContent = "Halaju Kepulan v(x) [Keratan A–A']";
    els.chart1Meta.textContent = res.isTrapped ? `v ≈ ${res.uMax.toFixed(2)} m/s (Lemah)` : `v_puncak ≈ ${res.uMax.toFixed(2)} m/s`;
    els.chart1Caption.textContent = res.isTrapped
      ? "Bendalir sejuk mendap di atas plat; tiada kepulan menaik terbentuk."
      : "Bentuk loceng: aliran bertemu & memecut naik di pusat plat (x = 0).";
    drawPlumeBell(els.chart1, res, 'vel', params);

    els.chart2Title.textContent = "Suhu Merentasi Kepulan T(x) [A–A']";
    els.chart2Meta.textContent = `ΔT = ${res.dT.toFixed(0)}°C`;
    els.chart2Caption.textContent = "Teras kepulan di tengah (x = 0) paling panas/sejuk, menyejuk ke sisi.";
    drawPlumeBell(els.chart2, res, 'temp', params);
  } else if (g === 'horiz_down') {
    els.chart1Title.textContent = "Halaju Mendatar u(x) [Keratan A–A']";
    els.chart1Meta.textContent = res.isTrapped
      ? `±${res.uMax.toFixed(2)} m/s (Merayap)`
      : `±${res.uMax.toFixed(2)} m/s (Bebas)`;
    els.chart1Caption.textContent = res.isTrapped
      ? "Sifar di tengah simetri, merayap perlahan ke hujung kiri (-L/2) & kanan (+L/2)."
      : "Bendalir sejuk menyusur masuk dan jatuh bebas ke bawah plat.";
    drawCreepVelocity(els.chart1, res);

    els.chart2Title.textContent = "Stratifikasi Suhu T(z) [Keratan B–B']";
    els.chart2Meta.textContent = res.isTrapped ? 'Lapisan Haba Tebal' : `δ_t/δ ≈ ${res.blRatio.toFixed(2)}`;
    els.chart2Caption.textContent = res.isTrapped
      ? "Haba terperangkap membentuk lapisan tebal; profil hampir linear (menghampiri konduksi)."
      : "Aliran bebas menipiskan lapisan sempadan → cerun dinding lebih curam.";
    drawTempDecay(els.chart2, params, res, 'z=0 (Plat)', 'z (Bawah)');
  } else {
    els.chart1Title.textContent = "Pekali Olakan Tempatan h(θ) [0°→180°]";
    els.chart1Meta.textContent = `h̄ = ${res.h.toFixed(1)} W/m²K`;
    els.chart1Caption.textContent = res.dT >= 0
      ? "Paling tinggi di bawah paip (θ=0°, lapisan nipis) & terendah di atas (θ=180°)."
      : "Bagi paip sejuk, puncak h(θ) berpindah ke bahagian atas paip (θ=180°).";
    drawCylinderHTheta(els.chart1, res);

    els.chart2Title.textContent = "Profil Suhu Radial T(r) [Keratan A–A']";
    els.chart2Meta.textContent = `θ = 90° (Sisi)`;
    els.chart2Caption.textContent = "Penurunan suhu dari permukaan paip (r = R) keluar ke bendalir ambien.";
    drawTempDecay(els.chart2, params, res, 'r=R', 'r=R+δ');
  }
}

function drawVerticalVel(canvas, res, labelLeft, labelRight) {
  const { ctx, W, H, padL, padR, padT, padB } = initCanvas(canvas);
  const plotW = W - padL - padR, plotH = H - padT - padB;
  drawAxes(ctx, W, H, padL, padR, padT, padB);

  ctx.fillStyle = '#64748b'; ctx.font = '9.5px sans-serif';
  ctx.fillText(labelLeft, padL - 6, H - 7);
  ctx.fillText(labelRight, W - padR - 18, H - 7);

  if (Math.abs(res.dT) < 0.1) {
    ctx.fillStyle = '#94a3b8'; ctx.fillText('u = 0 (Tiada Aliran)', padL + 20, padT + plotH / 2);
    return;
  }

  const heightScale = Math.min(1, Math.max(0.28, Math.log10(1 + res.uMax * 12) / 1.1));
  const color = res.isTurbulent ? '#e11d48' : '#2563eb';

  ctx.beginPath(); ctx.moveTo(padL, H - padB);
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60;
    const shape = res.isTurbulent
      ? (Math.pow(eta, 1 / 7) * Math.pow(1 - eta, 2.2)) / 0.42
      : (eta * Math.pow(1 - eta, 2)) / 0.148;
    ctx.lineTo(padL + eta * plotW, (H - padB) - Math.min(1, shape * heightScale) * plotH);
  }
  ctx.lineTo(padL + plotW, H - padB); ctx.closePath();
  ctx.fillStyle = color + '20'; ctx.fill();

  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60;
    const shape = res.isTurbulent
      ? (Math.pow(eta, 1 / 7) * Math.pow(1 - eta, 2.2)) / 0.42
      : (eta * Math.pow(1 - eta, 2)) / 0.148;
    const x = padL + eta * plotW, y = (H - padB) - Math.min(1, shape * heightScale) * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#334155'; ctx.font = 'bold 9.5px monospace';
  ctx.fillText(res.uMax.toFixed(2), 4, padT + 4);
  ctx.fillText('0', 26, H - padB + 3);
  ctx.fillStyle = color; ctx.font = '9.5px sans-serif';
  ctx.fillText(res.dT > 0 ? 'Naik ↑' : 'Turun ↓', W - 52, padT + 6);
}

function drawPlumeBell(canvas, res, mode, params) {
  const { ctx, W, H, padL, padR, padT, padB } = initCanvas(canvas);
  const plotW = W - padL - padR, plotH = H - padT - padB;
  drawAxes(ctx, W, H, padL, padR, padT, padB);

  const midX = padL + plotW / 2;
  ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(midX, padT); ctx.lineTo(midX, H - padB); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#64748b'; ctx.font = '9px sans-serif';
  ctx.fillText('-L/2', padL, H - 7);
  ctx.fillText('x=0 (Tengah)', midX - 24, H - 7);
  ctx.fillText('+L/2', W - padR - 22, H - 7);

  if (Math.abs(res.dT) < 0.1) return;

  const isVel = mode === 'vel';
  const color = isVel ? (res.isTrapped ? '#d97706' : '#2563eb') : (res.dT > 0 ? '#dc2626' : '#2563eb');
  const amp = isVel ? (res.isTrapped ? 0.12 : 0.88) : 0.85;
  const spread = res.isTurbulent ? 4.5 : 7.0;

  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const xn = (i / 60) * 2 - 1;
    const val = Math.exp(-spread * xn * xn) * amp;
    const x = padL + (i / 60) * plotW, y = (H - padB) - val * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#334155'; ctx.font = 'bold 9.5px monospace';
  if (isVel) {
    ctx.fillText(res.uMax.toFixed(2), 4, padT + 4);
    ctx.fillText('0', 26, H - padB + 3);
  } else {
    ctx.fillText(`${Math.round(params.Ts)}°`, 8, padT + 4);
    ctx.fillText(`${Math.round(params.Tinf)}°`, 8, H - padB + 3);
  }
}

function drawCreepVelocity(canvas, res) {
  const { ctx, W, H, padL, padR, padT, padB } = initCanvas(canvas);
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const midY = padT + plotH / 2, midX = padL + plotW / 2;

  drawAxes(ctx, W, H, padL, padR, padT, padB);
  ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(padL, midY); ctx.lineTo(W - padR, midY); ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = '#e2e8f0'; ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(midX, padT); ctx.lineTo(midX, H - padB); ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#64748b'; ctx.font = '9px sans-serif';
  ctx.fillText('-L/2', padL, H - 7);
  ctx.fillText('x=0', midX - 8, H - 7);
  ctx.fillText('+L/2', W - padR - 22, H - 7);

  if (Math.abs(res.dT) < 0.1) {
    ctx.fillStyle = '#94a3b8'; ctx.fillText('u(x) = 0 (Tiada Aliran)', padL + 20, midY - 6);
    return;
  }

  const uStr = res.uMax.toFixed(2);
  ctx.fillStyle = '#334155'; ctx.font = 'bold 9px monospace';
  ctx.fillText(`+${uStr}`, 2, padT + 6);
  ctx.fillText('0', 26, midY + 3);
  ctx.fillText(`-${uStr}`, 2, H - padB - 1);

  const color = res.isTrapped ? '#d97706' : '#2563eb';
  const sign = res.isTrapped ? 1 : -1;
  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const xn = (i / 60) * 2 - 1;
    const val = sign * Math.sin(xn * Math.PI * 0.5) * (res.isTrapped ? 0.72 : 0.85);
    const x = padL + (i / 60) * plotW, y = midY - val * (plotH * 0.45);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(midX, midY, 3, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText(res.isTrapped ? '← Kiri | Kanan → (m/s)' : '→ Masuk ke tengah ← (m/s)', padL + 8, padT + 4);
}

function drawCylinderHTheta(canvas, res) {
  const { ctx, W, H, padL, padR, padT, padB } = initCanvas(canvas);
  const plotW = W - padL - padR, plotH = H - padT - padB;
  drawAxes(ctx, W, H, padL, padR, padT, padB);

  ctx.fillStyle = '#64748b'; ctx.font = '9px sans-serif';
  ctx.fillText('0° (Bawah)', padL - 4, H - 7);
  ctx.fillText('90°', padL + plotW / 2 - 8, H - 7);
  ctx.fillText('180° (Atas)', W - padR - 46, H - 7);

  if (Math.abs(res.dT) < 0.1) return;

  const isHot = res.dT > 0, hMax = res.h * 1.45, color = '#0284c7';
  const yAvg = (H - padB) - (res.h / hMax) * plotH;
  ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(padL, yAvg); ctx.lineTo(W - padR, yAvg); ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const f = i / 60, eff = isHot ? f : (1 - f);
    const ratio = 1.38 - 0.35 * Math.pow(eff, 1.5) - 0.72 * Math.pow(eff, 4);
    const hVal = Math.max(0.15 * res.h, res.h * ratio);
    const x = padL + f * plotW, y = (H - padB) - Math.min(1, hVal / hMax) * plotH;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#334155'; ctx.font = 'bold 9px monospace';
  ctx.fillText(hMax.toFixed(0), 6, padT + 4);
  ctx.fillText('h̄', 26, yAvg + 3);
}

function drawTempDecay(canvas, params, res, labelLeft, labelRight) {
  const { ctx, W, H, padL, padR, padT, padB } = initCanvas(canvas);
  const plotW = W - padL - padR, plotH = H - padT - padB;
  drawAxes(ctx, W, H, padL, padR, padT, padB);

  const minT = Math.min(params.Ts, params.Tinf, 0);
  const maxT = Math.max(params.Ts, params.Tinf, 100);
  const mapY = (T) => (H - padB) - ((T - minT) / Math.max(1, maxT - minT)) * plotH;

  const dtX = padL + Math.min(1, res.blRatio) * plotW;
  ctx.strokeStyle = '#f59e0b'; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(dtX, padT); ctx.lineTo(dtX, H - padB); ctx.stroke();
  ctx.setLineDash([]);

  const yInf = mapY(params.Tinf);
  ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([2, 3]);
  ctx.beginPath(); ctx.moveTo(padL, yInf); ctx.lineTo(W - padR, yInf); ctx.stroke();
  ctx.setLineDash([]);

  const isHot = res.dT >= 0;
  const curveColor = isHot ? '#dc2626' : '#2563eb';
  ctx.strokeStyle = curveColor; ctx.lineWidth = 2.4; ctx.beginPath();
  const exp = res.isTrapped ? 1.25 : (res.isTurbulent ? 3.5 : 2.0);
  for (let i = 0; i <= 60; i++) {
    const eta = i / 60;
    const etaT = Math.min(1, eta / Math.max(0.18, res.blRatio));
    const T = params.Tinf + (params.Ts - params.Tinf) * Math.pow(1 - etaT, exp);
    const x = padL + eta * plotW, y = mapY(T);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const yWall = mapY(params.Ts);
  if (Math.abs(res.dT) >= 0.1) {
    if (!res.isTrapped) {
      const tangentEndX = padL + (Math.max(0.18, res.blRatio) / exp) * plotW;
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 2]);
      ctx.beginPath(); ctx.moveTo(padL, yWall); ctx.lineTo(Math.min(W - padR, tangentEndX), yInf); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#b45309'; ctx.font = 'bold 9px sans-serif';
      ctx.fillText('Hampir linear (≈ konduksi)', padL + plotW * 0.28, padT + 4);
    }
  }

  ctx.fillStyle = curveColor; ctx.beginPath(); ctx.arc(padL, yWall, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.font = 'bold 9.5px monospace';
  ctx.fillText(`${params.Ts}°C`, padL + 6, yWall + (isHot ? -6 : 11));

  ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(W - padR, yInf, 3.0, 0, Math.PI * 2); ctx.fill();
  ctx.fillText(`${params.Tinf}°C`, W - padR - 32, yInf + (isHot ? -6 : 11));

  ctx.fillStyle = '#64748b'; ctx.font = '9px monospace';
  ctx.fillText(`${Math.round(maxT)}°`, 6, padT + 4);
  ctx.fillText(`${Math.round(minT)}°`, 10, H - padB + 3);
  ctx.font = '9px sans-serif';
  ctx.fillText(labelLeft, padL - 4, H - 7);
  ctx.fillText(labelRight, W - padR - 36, H - 7);
}
