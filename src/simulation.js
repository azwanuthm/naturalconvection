// Fungsi peta warna terma berterusan (5°C biru sejuk -> 25°C neutral -> 80°C oren -> 150°C merah pekat)
export function tempToRGB(tempC) {
  const t = Math.max(5, Math.min(150, tempC));
  const stops = [
    { temp: 5,   r: 37,  g: 99,  b: 235 }, // Biru sejuk
    { temp: 25,  r: 100, g: 116, b: 139 }, // Kelabu neutral
    { temp: 55,  r: 234, g: 179, b: 8   }, // Kuning hangat
    { temp: 95,  r: 249, g: 115, b: 22  }, // Jingga panas
    { temp: 150, r: 220, g: 38,  b: 38  }  // Merah pekat
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (t >= a.temp && t <= b.temp) {
      const f = (t - a.temp) / (b.temp - a.temp);
      return {
        r: Math.round(a.r + f * (b.r - a.r)),
        g: Math.round(a.g + f * (b.g - a.g)),
        b: Math.round(a.b + f * (b.b - a.b))
      };
    }
  }
  return { r: 220, g: 38, b: 38 };
}

// Latar belakang ambien cerah yang berubah tona lembut ikut T_inf (5°C .. 100°C)
function ambientBgColor(Tinf) {
  const t = Math.max(5, Math.min(100, Tinf));
  const stops = [
    { temp: 5,   r: 224, g: 242, b: 254 }, // Biru ais sangat cair
    { temp: 25,  r: 248, g: 250, b: 252 }, // Putih salji neutral
    { temp: 60,  r: 254, g: 249, b: 231 }, // Krim hangat lembut
    { temp: 100, r: 254, g: 235, b: 220 }  // Pic lembut panas
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (t >= a.temp && t <= b.temp) {
      const f = (t - a.temp) / (b.temp - a.temp);
      return `rgb(${Math.round(a.r + f * (b.r - a.r))}, ${Math.round(a.g + f * (b.g - a.g))}, ${Math.round(a.b + f * (b.b - a.b))})`;
    }
  }
  return 'rgb(248, 250, 252)';
}

export class ConvectionSim {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.params = null;
    this.results = null;
    this.showCallouts = true;
    this.showBL = true;
    this.isPaused = false;
    this.time = 0;
    this.initParticles(210);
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
      x = 0.27 + Math.random() * 0.67;
    } else if (geom === 'horiz_up') {
      y = 0.05 + Math.random() * 0.60;
    } else if (geom === 'horiz_down') {
      y = 0.36 + Math.random() * 0.60;
    }
    return { x, y, vx: 0, vy: 0, tempFrac: 0 };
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
    this.isPaused = options.isPaused;
    if (geomChanged) {
      this.particles = Array.from({ length: 210 }, () => this.spawnParticle(params.geometry));
    }
  }

  draw() {
    const { ctx, canvas, params, results } = this;
    if (!params || !results) return;
    if (!this.isPaused) this.time += 0.025;

    const W = canvas.width;
    const H = canvas.height;

    // 1. Latar Belakang Cerah Dinamik mengikut Suhu Ambien T_inf
    ctx.fillStyle = ambientBgColor(params.Tinf);
    ctx.fillRect(0, 0, W, H);

    // Grid halus gaya buku teks / CAD cerah
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    const step = 36;
    ctx.beginPath();
    for (let gx = 0; gx < W; gx += step) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (let gy = 0; gy < H; gy += step) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();

    const isHot = results.dT > 0;
    const isZero = Math.abs(results.dT) < 0.1;
    const speedFactor = isZero ? 0 : Math.min(2.2, Math.max(0.45, Math.log10(Math.max(10, results.Ra)) / 4.4));
    const turb = results.isTurbulent ? 1 : 0;

    // Warna objek beransur mengikut Ts
    const surfRGB = tempToRGB(params.Ts);
    const surfColor = `rgb(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b})`;
    const glowColor = `rgba(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b}, ${isZero ? 0 : 0.26})`;
    const glowZero = `rgba(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b}, 0)`;

    // 2. Lukis Geometri & Kontur Haba
    ctx.save();
    if (params.geometry === 'vertical') {
      const px = W * 0.25;
      const py1 = H * 0.14, py2 = H * 0.86;

      // Zon penebat di belakang plat (kiri)
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.fillRect(0, 0, px - 10, H);

      if (!isZero) {
        const grad = ctx.createLinearGradient(px, 0, px + W * 0.20, 0);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, glowZero);
        ctx.fillStyle = grad;
        ctx.fillRect(px, py1, W * 0.20, py2 - py1);
      }

      if (this.showBL && !isZero) {
        ctx.strokeStyle = '#d97706';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        const startY = isHot ? py2 : py1;
        const endY = isHot ? py1 : py2;
        ctx.moveTo(px + 4, startY);
        ctx.quadraticCurveTo(px + W * 0.08, (startY + endY) / 2, px + W * 0.18, endY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = surfColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(px - 10, py1, 14, py2 - py1);
      ctx.strokeRect(px - 10, py1, 14, py2 - py1);
    } else if (params.geometry === 'cylinder') {
      const cx = W * 0.48, cy = H * 0.56;
      const r = Math.min(W, H) * 0.105;

      if (!isZero) {
        const grad = ctx.createRadialGradient(cx, cy, r, cx, cy, r * 2.5);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, glowZero);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = surfColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const isUp = params.geometry === 'horiz_up';
      const py = isUp ? H * 0.68 : H * 0.34;
      const px1 = W * 0.20, px2 = W * 0.76;

      ctx.fillStyle = 'rgba(203, 213, 225, 0.40)';
      if (isUp) ctx.fillRect(px1, py + 6, px2 - px1, H - py);
      else ctx.fillRect(px1, 0, px2 - px1, py - 6);

      if (!isZero) {
        const dir = isUp ? -1 : 1;
        const grad = ctx.createLinearGradient(0, py, 0, py + dir * H * 0.22);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, glowZero);
        ctx.fillStyle = grad;
        ctx.fillRect(px1, dir < 0 ? py - H * 0.22 : py, px2 - px1, H * 0.22);
      }
      ctx.fillStyle = surfColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(px1, py - 6, px2 - px1, 12);
      ctx.strokeRect(px1, py - 6, px2 - px1, 12);
    }
    ctx.restore();

    // 3. Kemas Kini & Lukis Zarah dengan Ekor Halaju Terhad (Clamped Streaks)
    const dirY = isHot ? -1 : 1;
    for (const p of this.particles) {
      if (!this.isPaused) {
        let vx = 0, vy = 0;

        if (!isZero) {
          if (params.geometry === 'vertical') {
            const dist = p.x - 0.255;
            const inY = p.y >= 0.14 && p.y <= 0.86;
            const progress = isHot ? (0.86 - p.y) / 0.72 : (p.y - 0.14) / 0.72;
            const blWidth = 0.04 + Math.max(0, Math.min(1, progress)) * 0.14;

            if (inY && dist > 0 && dist < blWidth) {
              const eta = dist / blWidth;
              const uProfile = (eta * Math.pow(1 - eta, 2)) / 0.148;
              vy = dirY * (0.001 + uProfile * 0.0055 * speedFactor);
              vx = -0.0003 * (1 - eta);
              p.tempFrac += (1 - eta - p.tempFrac) * 0.12;
              if (turb && progress > 0.55) {
                vx += Math.sin(this.time * 4 + p.y * 25) * 0.0018;
              }
            } else {
              vx = inY && dist > 0 ? -0.00045 * speedFactor : 0;
              vy = dirY * 0.00018;
              p.tempFrac *= 0.94;
            }
            if (p.x < 0.26) p.x = 0.262;
          } else if (params.geometry === 'cylinder') {
            const cx = 0.48, cy = 0.56;
            const aspect = W / H;
            const dx = (p.x - cx) * aspect;
            const dy = p.y - cy;
            const rNorm = 0.105 * Math.min(1, aspect);
            const dist = Math.hypot(dx, dy);

            if (dist < rNorm + 0.09) p.tempFrac += (1 - p.tempFrac) * 0.15;
            else p.tempFrac *= 0.96;

            const inPlume = Math.abs(p.x - cx) < 0.10 && (isHot ? p.y < cy : p.y > cy);
            if (inPlume) {
              vy = dirY * (0.0018 + p.tempFrac * 0.0045 * speedFactor);
              vx = (cx - p.x) * 0.010 + (turb ? Math.sin(this.time * 5 + p.y * 20) * 0.0018 : 0);
            } else {
              vy = dirY * (0.0005 + p.tempFrac * 0.002 * speedFactor);
              vx = (cx - p.x) * 0.0018;
            }

            const minR = rNorm + 0.016;
            if (dist < minR && dist > 0.0001) {
              const nx = dx / dist, ny = dy / dist;
              p.x = cx + (nx * minR) / aspect;
              p.y = cy + ny * minR;
              vx = (dx >= 0 ? 1 : -1) * 0.0022 * speedFactor;
              vy = dirY * 0.0018 * speedFactor;
            }
          } else if (params.geometry === 'horiz_up') {
            const py = 0.68;
            const overPlate = p.x >= 0.20 && p.x <= 0.76;
            const distY = py - p.y;

            if (overPlate && distY > 0 && distY < 0.09) p.tempFrac += (1 - p.tempFrac) * 0.14;
            else p.tempFrac *= 0.96;

            if (!results.isTrapped) {
              if (distY > 0 && distY < 0.13 && overPlate) {
                vx = (0.48 - p.x) * 0.013 * speedFactor;
                vy = -0.001 - p.tempFrac * 0.0028 * speedFactor;
              } else if (Math.abs(p.x - 0.48) < 0.14 && p.y < py) {
                vy = -0.0022 - p.tempFrac * 0.0045 * speedFactor;
                vx = (turb ? Math.sin(this.time * 4 + p.y * 22) * 0.0018 : 0);
              } else {
                vx = (0.48 - p.x) * 0.0018;
                vy = 0.00035;
              }
            } else {
              vy = 0.00025;
              vx = (p.x < 0.48 ? -0.0011 : 0.0011) * (distY < 0.1 ? 1.4 : 0.4);
            }
            if (overPlate && p.y > py - 0.018) p.y = py - 0.018;
          } else if (params.geometry === 'horiz_down') {
            const py = 0.34;
            const underPlate = p.x >= 0.20 && p.x <= 0.76;
            const distY = p.y - py;

            if (underPlate && distY > 0 && distY < 0.09) p.tempFrac += (1 - p.tempFrac) * 0.14;
            else p.tempFrac *= 0.96;

            if (results.isTrapped) {
              if (underPlate && distY > 0 && distY < 0.14) {
                vy = -0.00025;
                vx = (p.x < 0.48 ? -0.0015 : 0.0015) * speedFactor;
              } else if (!underPlate && p.tempFrac > 0.2) {
                vy = -0.0032 * speedFactor;
                vx = 0;
              } else {
                vy = -0.00018;
                vx = 0;
              }
            } else {
              vy = 0.0014 + p.tempFrac * 0.004 * speedFactor;
              vx = (0.48 - p.x) * 0.007;
            }
            if (underPlate && p.y < py + 0.018) p.y = py + 0.018;
          }
        }

        p.vx = vx;
        p.vy = vy;
        p.x += vx;
        p.y += vy;

        // Kitar semula zarah keluar sempadan
        if (p.y < 0.02 || p.y > 0.98 || p.x < 0.02 || p.x > 0.93) {
          const fresh = this.spawnParticle(params.geometry);
          if (params.geometry === 'vertical') {
            fresh.x = 0.32 + Math.random() * 0.58;
            fresh.y = isHot ? (0.45 + Math.random() * 0.50) : (0.05 + Math.random() * 0.50);
          } else if (params.geometry === 'horiz_up') {
            fresh.x = Math.random() < 0.5 ? (0.06 + Math.random() * 0.18) : (0.72 + Math.random() * 0.18);
            fresh.y = 0.35 + Math.random() * 0.30;
          } else if (params.geometry === 'horiz_down') {
            fresh.x = 0.22 + Math.random() * 0.52;
            fresh.y = 0.45 + Math.random() * 0.48;
          } else if (params.geometry === 'cylinder') {
            fresh.x = 0.18 + Math.random() * 0.60;
            fresh.y = isHot ? (0.76 + Math.random() * 0.20) : (0.05 + Math.random() * 0.20);
          }
          p.x = fresh.x; p.y = fresh.y; p.tempFrac = 0; p.vx = 0; p.vy = 0;
        }
      }

      // Warna zarah berdasarkan suhu tempatan sebenar (T_inf -> T_s)
      const localT = params.Tinf + p.tempFrac * (params.Ts - params.Tinf);
      const pRGB = tempToRGB(localT);
      const alpha = 0.45 + p.tempFrac * 0.55;
      const pColor = `rgba(${pRGB.r}, ${pRGB.g}, ${pRGB.b}, ${alpha})`;

      const px = p.x * W;
      const py = p.y * H;

      // Hadkan panjang maksimum ekor halaju kepada 18px supaya sentiasa kemas
      let dxPx = p.vx * W * 10;
      let dyPx = p.vy * H * 10;
      const len = Math.hypot(dxPx, dyPx);
      const maxLen = 18;
      if (len > maxLen) {
        dxPx = (dxPx / len) * maxLen;
        dyPx = (dyPx / len) * maxLen;
      }

      ctx.strokeStyle = pColor;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px - dxPx, py - dyPx);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.arc(px, py, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Bar Skala Suhu (Color Bar) di sisi kanan kanvas
    this.drawColorBar(W, H, params);

    // 5. Penunjuk Vektor Graviti (g) vs Daya Apungan (Fb) di penjuru atas kiri
    this.drawForceVectors(W, H, isHot, isZero);

    // 6. Floating Cards (Gaya Kaca Cerah)
    if (this.showCallouts) {
      this.drawFloatingCards(W, H, params, results, isHot, isZero);
    }
  }

  drawColorBar(W, H, params) {
    const { ctx } = this;
    const barW = 10, barH = 140;
    const x = W - 26, y = H / 2 - barH / 2;

    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    grad.addColorStop(0.0, 'rgb(220, 38, 38)');   // 150°C
    grad.addColorStop(0.38, 'rgb(249, 115, 22)'); // 95°C
    grad.addColorStop(0.65, 'rgb(234, 179, 8)');  // 55°C
    grad.addColorStop(0.86, 'rgb(100, 116, 139)');// 25°C
    grad.addColorStop(1.0, 'rgb(37, 99, 235)');   // 5°C

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.strokeStyle = 'rgba(148,163,184,0.4)';
    ctx.beginPath();
    ctx.roundRect(x - 16, y - 20, 38, barH + 40, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, barW, barH);
    ctx.strokeStyle = 'rgba(15,23,42,0.25)';
    ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('150°C', x + 3, y - 7);
    ctx.fillText('5°C', x + 3, y + barH + 13);

    // Penanda Ts & Tinf pada bar
    const markY = (temp) => y + barH * (1 - (Math.max(5, Math.min(150, temp)) - 5) / 145);
    const yTs = markY(params.Ts);
    const yTinf = markY(params.Tinf);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 4, yTs - 1.5, barW + 8, 3);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(x - 4, yTinf - 1.5, barW + 8, 3);
    ctx.restore();
  }

  drawForceVectors(W, H, isHot, isZero) {
    const { ctx } = this;
    const bx = 12, by = 12, bw = 112, bh = 54;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'left';
    ctx.fillText('VEKTOR DAYA', bx + 8, by + 13);

    // Anak panah Graviti g (sentiasa bawah)
    this.drawMiniArrow(bx + 20, by + 20, bx + 20, by + 44, '#475569');
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('g', bx + 27, by + 36);

    // Anak panah Daya Apungan Fb
    if (isZero) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Fb = 0', bx + 54, by + 36);
    } else if (isHot) {
      this.drawMiniArrow(bx + 62, by + 44, bx + 62, by + 20, '#dc2626');
      ctx.fillStyle = '#dc2626';
      ctx.fillText('Fb ↑', bx + 70, by + 36);
    } else {
      this.drawMiniArrow(bx + 62, by + 20, bx + 62, by + 44, '#2563eb');
      ctx.fillStyle = '#2563eb';
      ctx.fillText('Fb ↓', bx + 70, by + 36);
    }
    ctx.restore();
  }

  drawMiniArrow(x1, y1, x2, y2, color) {
    const { ctx } = this;
    const head = 5;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  drawFloatingCards(W, H, params, res, isHot, isZero) {
    const raText = res.Ra === 0 ? '0' : res.Ra.toExponential(1);
    const accent = isZero ? '#64748b' : (res.isTrapped ? '#d97706' : (res.isTurbulent ? '#e11d48' : '#0284c7'));

    if (params.geometry === 'vertical') {
      this.drawCard(
        W * 0.64, H * 0.16,
        W * 0.34, H * 0.28,
        isZero ? 'TIADA ALIRAN' : (res.isTurbulent ? 'ZON PERALIHAN TURBULEN' : 'PUNCAK APUNGAN (LAMINAR)'),
        `Ra = ${raText} | Nū = ${res.Nu.toFixed(1)}`,
        isZero ? 'ΔT = 0°C (Ketumpatan seragam)' : (isHot ? 'Bendalir panas (ρ↓) memecut naik' : 'Bendalir sejuk (ρ↑) memecut turun'),
        accent
      );
      this.drawCard(
        W * 0.64, H * 0.80,
        W * 0.27, H * 0.68,
        'LAPISAN SEMPADAN & DINDING',
        `T_s = ${params.Ts}°C | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'u = 0 di dinding • Ambien disedut masuk',
        '#d97706'
      );
    } else if (params.geometry === 'horiz_up') {
      this.drawCard(
        W * 0.70, H * 0.16,
        W * 0.48, H * 0.30,
        res.isTrapped ? 'STRATIFIKASI TERPERANGKAP' : 'KEPULAN TERMA (THERMAL PLUME)',
        `Ra = ${raText} | h̄ = ${res.h.toFixed(1)} W/m²K`,
        res.isTrapped ? 'Bendalir sejuk mendap & terhalang' : 'Aliran bebas naik di tengah plat',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.85,
        W * 0.40, H * 0.68,
        'PERMUKAAN MENDATAR ATAS',
        `ΔT = ${res.dT.toFixed(0)}°C | Q̇ = ${res.Q.toFixed(1)} W/m`,
        'Bendalir menyusur masuk dari sisi',
        '#d97706'
      );
    } else if (params.geometry === 'horiz_down') {
      this.drawCard(
        W * 0.68, H * 0.15,
        W * 0.48, H * 0.34,
        res.isTrapped ? 'ZON TERPERANGKAP (HALANGAN)' : 'ALIRAN APUNGAN BEBAS',
        `h̄ = ${res.h.toFixed(1)} W/m²K | Nū = ${res.Nu.toFixed(1)}`,
        res.isTrapped ? 'Haba terperangkap di bawah plat' : 'Bendalir sejuk jatuh bebas ke bawah',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.82,
        W * 0.20, H * 0.38,
        'PINGGIR PLAT (LIMPASAN)',
        `Ra = ${raText} | Q̇ = ${res.Q.toFixed(1)} W/m`,
        res.isTrapped ? 'Bendalir panas merayap keluar di hujung' : 'Zon sedutan bendalir ambien',
        '#d97706'
      );
    } else {
      this.drawCard(
        W * 0.70, H * 0.16,
        W * 0.48, H * 0.34,
        isZero ? 'TIADA APUNGAN' : 'KEPULAN SILINDER (PLUME)',
        `Ra_D = ${raText} | Nū_D = ${res.Nu.toFixed(1)}`,
        isHot ? 'Aliran bergabung & naik di atas paip' : 'Aliran bergabung & turun di bawah paip',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.83,
        W * 0.42, H * 0.62,
        'PEMISAHAN ALIRAN LENGKUNG',
        `D = ${params.L.toFixed(2)}m | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'Bendalir membelah mengelilingi paip',
        '#d97706'
      );
    }
  }

  drawCard(cx, cy, tx, ty, title, metric, subtitle, accentColor) {
    const { ctx, canvas } = this;
    const cardW = 212;
    const cardH = 56;
    const x = Math.max(12, Math.min(canvas.width - cardW - 46, cx - cardW / 2));
    const y = Math.max(12, Math.min(canvas.height - cardH - 12, cy - cardH / 2));

    ctx.save();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x + cardW / 2, y + cardH / 2);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(tx, ty, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Gaya kad kaca cerah (frosted light)
    ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(x, y, 4, cardH, [8, 0, 0, 8]);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 9.5px Inter, sans-serif';
    ctx.fillText(title, x + 12, y + 7);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(metric, x + 12, y + 21);

    ctx.fillStyle = '#475569';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(subtitle, x + 12, y + 38);
    ctx.restore();
  }
}
