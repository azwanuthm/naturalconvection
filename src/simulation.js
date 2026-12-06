export class ConvectionSim {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.params = null;
    this.results = null;
    this.showCallouts = true;
    this.showBL = true;
    this.time = 0;
    this.initParticles(220);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
  }

  spawnParticle(geom) {
    let x = Math.random();
    let y = Math.random();
    if (geom === 'vertical') {
      x = 0.27 + Math.random() * 0.71; // Hanya di sebelah kanan plat
    } else if (geom === 'horiz_up') {
      y = 0.05 + Math.random() * 0.60; // Hanya di atas plat
    } else if (geom === 'horiz_down') {
      y = 0.36 + Math.random() * 0.60; // Hanya di bawah plat
    }
    return { x, y, vx: 0, vy: 0, temp: 0 };
  }

  initParticles(count) {
    this.particles = Array.from({ length: count }, () => this.spawnParticle('vertical'));
  }

  updateState(params, results, options) {
    const geomChanged = !this.params || this.params.geometry !== params.geometry;
    this.params = params;
    this.results = results;
    this.showCallouts = options.showCallouts;
    this.showBL = options.showBL;
    if (geomChanged) {
      this.particles = Array.from({ length: 220 }, () => this.spawnParticle(params.geometry));
    }
  }

  getParticleColor(temp, isHot, isZero) {
    if (isZero) return 'rgba(148, 163, 184, 0.55)';
    const t = Math.max(0, Math.min(1, temp));
    if (isHot) {
      // Biru sejuk (ambien) -> Oren -> Merah terang (panas)
      const r = Math.round(70 + t * 185);
      const g = Math.round(165 - t * 95);
      const b = Math.round(235 - t * 180);
      return `rgba(${r}, ${g}, ${b}, ${0.45 + t * 0.55})`;
    } else {
      // Kelabu hangat (ambien) -> Biru ais pekat (sejuk)
      const r = Math.round(180 - t * 130);
      const g = Math.round(190 - t * 40);
      const b = Math.round(205 + t * 50);
      return `rgba(${r}, ${g}, ${b}, ${0.45 + t * 0.55})`;
    }
  }

  draw() {
    const { ctx, canvas, params, results } = this;
    if (!params || !results) return;
    this.time += 0.025;
    const W = canvas.width;
    const H = canvas.height;

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    // Grid latar belakang halus (gaya kejuruteraan)
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = 1;
    const step = 40;
    ctx.beginPath();
    for (let gx = 0; gx < W; gx += step) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (let gy = 0; gy < H; gy += step) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();

    const isHot = results.dT > 0;
    const isZero = Math.abs(results.dT) < 0.1;
    const speedFactor = isZero ? 0 : Math.min(2.4, Math.max(0.5, Math.log10(Math.max(10, results.Ra)) / 4.2));
    const turb = results.isTurbulent ? 1 : 0;
    const surfColor = isZero ? '#64748b' : (isHot ? '#ef4444' : '#3b82f6');
    const glowColor = isHot ? 'rgba(239,68,68,0.38)' : 'rgba(59,130,246,0.38)';

    // 1. Lukis Geometri & Kontur Haba
    ctx.save();
    if (params.geometry === 'vertical') {
      const px = W * 0.25;
      const py1 = H * 0.14, py2 = H * 0.86;

      // Zon penebat di belakang plat (kiri)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(0, 0, px - 10, H);

      if (!isZero) {
        const grad = ctx.createLinearGradient(px, 0, px + W * 0.22, 0);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px, py1, W * 0.22, py2 - py1);
      }

      if (this.showBL && !isZero) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        const startY = isHot ? py2 : py1;
        const endY = isHot ? py1 : py2;
        ctx.moveTo(px + 4, startY);
        ctx.quadraticCurveTo(px + W * 0.08, (startY + endY) / 2, px + W * 0.18, endY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = surfColor;
      ctx.fillRect(px - 10, py1, 14, py2 - py1);
    } else if (params.geometry === 'cylinder') {
      const cx = W * 0.50, cy = H * 0.56;
      const r = Math.min(W, H) * 0.105;

      if (!isZero) {
        const grad = ctx.createRadialGradient(cx, cy, r, cx, cy, r * 2.6);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = surfColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const isUp = params.geometry === 'horiz_up';
      const py = isUp ? H * 0.68 : H * 0.34;
      const px1 = W * 0.22, px2 = W * 0.78;

      // Zon penebat di bahagian tidak aktif
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      if (isUp) ctx.fillRect(px1, py + 6, px2 - px1, H - py);
      else ctx.fillRect(px1, 0, px2 - px1, py - 6);

      if (!isZero) {
        const dir = isUp ? -1 : 1;
        const grad = ctx.createLinearGradient(0, py, 0, py + dir * H * 0.24);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, 'rgba(2,6,23,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(px1, dir < 0 ? py - H * 0.24 : py, px2 - px1, H * 0.24);
      }
      ctx.fillStyle = surfColor;
      ctx.fillRect(px1, py - 6, px2 - px1, 12);
    }
    ctx.restore();

    // 2. Kemas Kini & Lukis Zarah dengan Ekor Halaju (Velocity Streaks)
    const dirY = isHot ? -1 : 1;
    for (const p of this.particles) {
      let vx = 0, vy = 0;

      if (!isZero) {
        if (params.geometry === 'vertical') {
          const dist = p.x - 0.255; // Jarak dari dinding kanan plat
          const inY = p.y >= 0.14 && p.y <= 0.86;
          // Ketebalan lapisan sempadan menebal mengikut arah aliran
          const progress = isHot ? (0.86 - p.y) / 0.72 : (p.y - 0.14) / 0.72;
          const blWidth = 0.04 + Math.max(0, Math.min(1, progress)) * 0.14;

          if (inY && dist > 0 && dist < blWidth) {
            const eta = dist / blWidth;
            // Profil halaju u(y) ~ eta * (1 - eta)^2
            const uProfile = (eta * Math.pow(1 - eta, 2)) / 0.148;
            vy = dirY * (0.0012 + uProfile * 0.0065 * speedFactor);
            vx = -0.0004 * (1 - eta);
            p.temp += (1 - eta - p.temp) * 0.12;
            if (turb && progress > 0.55) {
              vx += Math.sin(this.time * 4 + p.y * 25) * 0.0022;
            }
          } else {
            // Zon ambien: ditarik masuk perlahan (entrainment)
            vx = inY && dist > 0 ? -0.0005 * speedFactor : 0;
            vy = dirY * 0.0002;
            p.temp *= 0.94;
          }

          // Halangan pepejal plat
          if (p.x < 0.26) p.x = 0.262;
        } else if (params.geometry === 'cylinder') {
          const cx = 0.50, cy = 0.56;
          const aspect = W / H;
          const dx = (p.x - cx) * aspect;
          const dy = p.y - cy;
          const rNorm = 0.105 * Math.min(1, aspect);
          const dist = Math.hypot(dx, dy);

          if (dist < rNorm + 0.09) {
            p.temp += (1 - p.temp) * 0.15;
          } else {
            p.temp *= 0.97;
          }

          // Aliran kepulan (plume) di atas/bawah silinder
          const inPlume = Math.abs(p.x - cx) < 0.11 && (isHot ? p.y < cy : p.y > cy);
          if (inPlume) {
            vy = dirY * (0.002 + p.temp * 0.0055 * speedFactor);
            vx = (cx - p.x) * 0.012 + (turb ? Math.sin(this.time * 5 + p.y * 20) * 0.002 : 0);
          } else {
            // Sedutan ambien perlahan ke arah silinder
            vy = dirY * (0.0006 + p.temp * 0.0025 * speedFactor);
            vx = (cx - p.x) * 0.002;
          }

          // Halangan pepejal: tolak keluar mengikut lengkung silinder
          const minR = rNorm + 0.015;
          if (dist < minR && dist > 0.0001) {
            const nx = dx / dist, ny = dy / dist;
            p.x = cx + (nx * minR) / aspect;
            p.y = cy + ny * minR;
            // Gelongsor tangen mengelilingi silinder
            vx += (dx >= 0 ? 1 : -1) * 0.0025 * speedFactor;
            vy = dirY * 0.002 * speedFactor;
          }
        } else if (params.geometry === 'horiz_up') {
          const py = 0.68;
          const overPlate = p.x >= 0.22 && p.x <= 0.78;
          const distY = py - p.y;

          if (overPlate && distY > 0 && distY < 0.09) {
            p.temp += (1 - p.temp) * 0.14;
          } else {
            p.temp *= 0.97;
          }

          if (!results.isTrapped) {
            // Panas di atas: menyusur ke tengah lalu naik sebagai plume
            if (distY > 0 && distY < 0.14 && overPlate) {
              vx = (0.50 - p.x) * 0.015 * speedFactor;
              vy = -0.0012 - p.temp * 0.003 * speedFactor;
            } else if (Math.abs(p.x - 0.50) < 0.15 && p.y < py) {
              vy = -0.0025 - p.temp * 0.005 * speedFactor;
              vx = (turb ? Math.sin(this.time * 4 + p.y * 22) * 0.002 : 0);
            } else {
              vx = (0.50 - p.x) * 0.002;
              vy = 0.0004;
            }
          } else {
            // Sejuk di atas (terperangkap): merayap perlahan ke tepi
            vy = 0.0003;
            vx = (p.x < 0.50 ? -0.0012 : 0.0012) * (distY < 0.1 ? 1.5 : 0.4);
          }

          // Halangan pepejal plat
          if (overPlate && p.y > py - 0.018) p.y = py - 0.018;
        } else if (params.geometry === 'horiz_down') {
          const py = 0.34;
          const underPlate = p.x >= 0.22 && p.x <= 0.78;
          const distY = p.y - py;

          if (underPlate && distY > 0 && distY < 0.09) {
            p.temp += (1 - p.temp) * 0.14;
          } else {
            p.temp *= 0.97;
          }

          if (results.isTrapped) {
            // Panas di bawah (terperangkap): tersekat, merayap perlahan ke tepi, baru naik di luar hujung plat
            if (underPlate && distY > 0 && distY < 0.14) {
              vy = -0.0003;
              vx = (p.x < 0.50 ? -0.0016 : 0.0016) * speedFactor;
            } else if (!underPlate && p.temp > 0.2) {
              vy = -0.0035 * speedFactor;
              vx = 0;
            } else {
              vy = -0.0002;
              vx = 0;
            }
          } else {
            // Sejuk di bawah (aliran bebas turun)
            vy = 0.0015 + p.temp * 0.0045 * speedFactor;
            vx = (0.50 - p.x) * 0.008;
          }

          // Halangan pepejal plat
          if (underPlate && p.y < py + 0.018) p.y = py + 0.018;
        }
      }

      p.vx = vx;
      p.vy = vy;
      p.x += vx;
      p.y += vy;

      // Kitar semula zarah keluar sempadan
      if (p.y < 0.02 || p.y > 0.98 || p.x < 0.02 || p.x > 0.98) {
        const fresh = this.spawnParticle(params.geometry);
        if (params.geometry === 'vertical') {
          fresh.x = 0.32 + Math.random() * 0.65;
          fresh.y = isHot ? (0.45 + Math.random() * 0.50) : (0.05 + Math.random() * 0.50);
        } else if (params.geometry === 'horiz_up') {
          fresh.x = Math.random() < 0.5 ? (0.06 + Math.random() * 0.20) : (0.74 + Math.random() * 0.20);
          fresh.y = 0.35 + Math.random() * 0.30;
        } else if (params.geometry === 'horiz_down') {
          fresh.x = 0.25 + Math.random() * 0.50;
          fresh.y = 0.45 + Math.random() * 0.48;
        } else if (params.geometry === 'cylinder') {
          fresh.x = 0.20 + Math.random() * 0.60;
          fresh.y = isHot ? (0.75 + Math.random() * 0.20) : (0.05 + Math.random() * 0.20);
        }
        p.x = fresh.x; p.y = fresh.y; p.temp = 0; p.vx = 0; p.vy = 0;
      }

      // Lukis Ekor Halaju (Velocity Streak)
      const px = p.x * W;
      const py = p.y * H;
      const streakScale = 14;
      const tx = px - p.vx * W * streakScale;
      const ty = py - p.vy * H * streakScale;

      ctx.strokeStyle = this.getParticleColor(p.temp, isHot, isZero);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(px, py);
      ctx.stroke();

      // Kepala zarah halus
      ctx.fillStyle = this.getParticleColor(p.temp, isHot, isZero);
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Lukis Floating Cards (Kad Anotasi Terapung dengan Leader Line)
    if (this.showCallouts) {
      this.drawFloatingCards(W, H, params, results, isHot, isZero);
    }
  }

  drawFloatingCards(W, H, params, res, isHot, isZero) {
    const raText = res.Ra === 0 ? '0' : res.Ra.toExponential(1);
    const accent = isZero ? '#94a3b8' : (res.isTrapped ? '#f59e0b' : (res.isTurbulent ? '#f43f5e' : '#38bdf8'));

    if (params.geometry === 'vertical') {
      this.drawCard(
        W * 0.68, H * 0.16,
        W * 0.34, H * 0.28,
        isZero ? 'TIADA ALIRAN' : (res.isTurbulent ? 'ZON PERALIHAN TURBULEN' : 'PUNCAK APUNGAN (LAMINAR)'),
        `Ra = ${raText} | Nū = ${res.Nu.toFixed(1)}`,
        isZero ? 'ΔT = 0°C (Ketumpatan seragam)' : (isHot ? 'Bendalir panas (ρ↓) memecut naik' : 'Bendalir sejuk (ρ↑) memecut turun'),
        accent
      );
      this.drawCard(
        W * 0.68, H * 0.78,
        W * 0.27, H * 0.68,
        'LAPISAN SEMPADAN & DINDING',
        `T_s = ${params.Ts}°C | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'u = 0 di dinding • Ambien disedut masuk',
        '#facc15'
      );
    } else if (params.geometry === 'horiz_up') {
      this.drawCard(
        W * 0.74, H * 0.17,
        W * 0.50, H * 0.30,
        res.isTrapped ? 'STRATIFIKASI TERPERANGKAP' : 'KEPULAN TERMA (THERMAL PLUME)',
        `Ra = ${raText} | h̄ = ${res.h.toFixed(1)} W/m²K`,
        res.isTrapped ? 'Bendalir sejuk mendap & terhalang' : 'Aliran bebas naik di tengah plat',
        accent
      );
      this.drawCard(
        W * 0.24, H * 0.84,
        W * 0.42, H * 0.68,
        'PERMUKAAN MENDATAR ATAS',
        `ΔT = ${res.dT.toFixed(0)}°C | Q̇ = ${res.Q.toFixed(1)} W/m`,
        'Bendalir menyusur masuk dari sisi',
        '#facc15'
      );
    } else if (params.geometry === 'horiz_down') {
      this.drawCard(
        W * 0.72, H * 0.16,
        W * 0.50, H * 0.34,
        res.isTrapped ? 'ZON TERPERANGKAP (HALANGAN)' : 'ALIRAN APUNGAN BEBAS',
        `h̄ = ${res.h.toFixed(1)} W/m²K | Nū = ${res.Nu.toFixed(1)}`,
        res.isTrapped ? 'Haba terperangkap di bawah plat (h̄ rendah)' : 'Bendalir sejuk jatuh bebas ke bawah',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.80,
        W * 0.22, H * 0.38,
        'PINGGIR PLAT (LIMPASAN)',
        `Ra = ${raText} | Q̇ = ${res.Q.toFixed(1)} W/m`,
        res.isTrapped ? 'Bendalir panas merayap keluar di hujung' : 'Zon sedutan bendalir ambien',
        '#facc15'
      );
    } else {
      // Silinder
      this.drawCard(
        W * 0.74, H * 0.17,
        W * 0.50, H * 0.34,
        isZero ? 'TIADA APUNGAN' : 'KEPULAN SILINDER (PLUME)',
        `Ra_D = ${raText} | Nū_D = ${res.Nu.toFixed(1)}`,
        isHot ? 'Aliran bergabung & naik di atas paip' : 'Aliran bergabung & turun di bawah paip',
        accent
      );
      this.drawCard(
        W * 0.25, H * 0.82,
        W * 0.44, H * 0.62,
        'PEMISAHAN ALIRAN LENGKUNG',
        `D = ${params.L.toFixed(2)}m | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'Bendalir membelah mengelilingi paip',
        '#facc15'
      );
    }
  }

  drawCard(cx, cy, tx, ty, title, metric, subtitle, accentColor) {
    const { ctx, canvas } = this;
    const cardW = 215;
    const cardH = 56;
    const x = Math.max(10, Math.min(canvas.width - cardW - 10, cx - cardW / 2));
    const y = Math.max(10, Math.min(canvas.height - cardH - 10, cy - cardH / 2));

    // Garis penunjuk (Leader Line)
    ctx.save();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x + cardW / 2, y + cardH / 2);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Titik sasaran pada simulasi
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Latar belakang kad terapung
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 8);
    ctx.fill();
    ctx.stroke();

    // Jalur aksen di kiri kad
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(x, y, 4, cardH, [8, 0, 0, 8]);
    ctx.fill();

    // Teks di dalam kad
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 9.5px Inter, sans-serif';
    ctx.fillText(title, x + 12, y + 7);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(metric, x + 12, y + 21);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(subtitle, x + 12, y + 38);
    ctx.restore();
  }
}
