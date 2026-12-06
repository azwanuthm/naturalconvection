export class ConvectionSim {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.state = null;
    this.showCallouts = true;
    this.showBL = true;
    this.initParticles(140);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
  }

  initParticles(count) {
    this.particles = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      age: Math.random() * 100
    }));
  }

  updateState(params, results, options) {
    this.params = params;
    this.results = results;
    this.showCallouts = options.showCallouts;
    this.showBL = options.showBL;
  }

  draw() {
    const { ctx, canvas, params, results } = this;
    if (!params || !results) return;
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    const isHot = results.dT > 0;
    const isZero = Math.abs(results.dT) < 0.1;
    const speedFactor = isZero ? 0 : Math.min(2.8, Math.max(0.4, Math.log10(Math.max(10, results.Ra)) / 4));
    const turbAmp = results.isTurbulent ? 0.004 : 0.0005;

    // Lukis permukaan objek mengikut geometri
    const surfColor = isZero ? '#64748b' : (isHot ? '#ef4444' : '#3b82f6');
    ctx.save();

    if (params.geometry === 'vertical') {
      const px = W * 0.28;
      const py1 = H * 0.16, py2 = H * 0.84;

      // Kontur haba berhampiran plat
      if (!isZero) {
        const grad = ctx.createLinearGradient(px, 0, px + W * 0.25, 0);
        grad.addColorStop(0, isHot ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px, py1, W * 0.25, py2 - py1);
      }

      // Garisan Lapisan Sempadan
      if (this.showBL && !isZero) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const startY = isHot ? py2 : py1;
        const endY = isHot ? py1 : py2;
        ctx.moveTo(px + 6, startY);
        ctx.quadraticCurveTo(px + W * 0.09, (startY + endY) / 2, px + W * 0.20, endY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Plat Menegak
      ctx.fillStyle = surfColor;
      ctx.fillRect(px - 10, py1, 14, py2 - py1);
    } else if (params.geometry === 'cylinder') {
      const cx = W * 0.5, cy = H * 0.52, r = Math.min(W, H) * 0.11;
      if (!isZero) {
        const grad = ctx.createRadialGradient(cx, cy, r, cx, cy, r * 2.8);
        grad.addColorStop(0, isHot ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = surfColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Plat Mendatar
      const py = params.geometry === 'horiz_up' ? H * 0.65 : H * 0.35;
      const px1 = W * 0.22, px2 = W * 0.78;
      if (!isZero) {
        const dir = params.geometry === 'horiz_up' ? -1 : 1;
        const grad = ctx.createLinearGradient(0, py, 0, py + dir * H * 0.28);
        grad.addColorStop(0, isHot ? 'rgba(239,68,68,0.45)' : 'rgba(59,130,246,0.45)');
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px1, dir < 0 ? py - H * 0.28 : py, px2 - px1, H * 0.28);
      }
      ctx.fillStyle = surfColor;
      ctx.fillRect(px1, py - 6, px2 - px1, 12);
    }
    ctx.restore();

    // Kemas kini & lukis zarah bendalir
    for (const p of this.particles) {
      let vx = 0, vy = 0;
      if (!isZero) {
        const dirY = isHot ? -1 : 1; // Panas naik (-y), sejuk turun (+y)
        if (params.geometry === 'vertical') {
          const dist = Math.abs(p.x - 0.30);
          const inBL = p.x > 0.28 && dist < 0.22;
          vy = inBL ? dirY * 0.0045 * speedFactor * (1 - dist / 0.25) : dirY * 0.0005;
          vx = (Math.random() - 0.5) * turbAmp;
        } else if (params.geometry === 'cylinder') {
          const dx = p.x - 0.5, dy = p.y - 0.52;
          const dist = Math.hypot(dx, dy);
          vy = dist < 0.28 ? dirY * 0.004 * speedFactor : dirY * 0.0008;
          vx = (Math.random() - 0.5) * turbAmp;
        } else {
          const trapped = results.isTrapped;
          vy = trapped ? dirY * 0.0004 : dirY * 0.0038 * speedFactor;
          vx = trapped ? (p.x < 0.5 ? -0.0015 : 0.0015) : (Math.random() - 0.5) * turbAmp;
        }
      }

      p.x += vx;
      p.y += vy;
      if (p.y < 0.02) { p.y = 0.98; p.x = Math.random(); }
      if (p.y > 0.98) { p.y = 0.02; p.x = Math.random(); }
      if (p.x < 0.02 || p.x > 0.98) p.x = Math.random();

      // Warna zarah berdasarkan kedekatan dengan sumber haba
      const prox = params.geometry === 'vertical' ? Math.max(0, 1 - Math.abs(p.x - 0.3) * 4) : 0.6;
      ctx.fillStyle = isZero ? '#94a3b8' : (isHot
        ? `rgba(248, 113, 113, ${0.35 + prox * 0.65})`
        : `rgba(96, 165, 250, ${0.35 + prox * 0.65})`);
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * H, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Label Anotasi Terapung (Callouts)
    if (this.showCallouts) {
      this.drawCallout(W * 0.62, H * 0.14, isZero ? 'TIADA DAYA APUNGAN' : (isHot ? 'ALIRAN APUNGAN NAIK (ρ↓)' : 'ALIRAN APUNGAN TURUN (ρ↑)'));
      if (this.showBL && params.geometry === 'vertical' && !isZero) {
        this.drawCallout(W * 0.56, H * 0.78, 'LAPISAN SEMPADAN (δ)');
      }
    }
  }

  drawCallout(x, y, text) {
    const { ctx } = this;
    ctx.font = 'bold 11px Inter, sans-serif';
    const padX = 10, w = ctx.measureText(text).width + padX * 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 13, w, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}
