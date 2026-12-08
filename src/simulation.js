export function tempToRGB(tempC) {
  const t = Math.max(5, Math.min(150, tempC));
  const stops = [
    { temp: 5,   r: 37,  g: 99,  b: 235 },
    { temp: 25,  r: 100, g: 116, b: 139 },
    { temp: 55,  r: 234, g: 179, b: 8   },
    { temp: 95,  r: 249, g: 115, b: 22  },
    { temp: 150, r: 220, g: 38,  b: 38  }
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

function ambientBgColor(Tinf) {
  const t = Math.max(5, Math.min(150, Tinf));
  const stops = [
    { temp: 5,   r: 224, g: 242, b: 254 },
    { temp: 25,  r: 248, g: 250, b: 252 },
    { temp: 65,  r: 254, g: 249, b: 231 },
    { temp: 110, r: 254, g: 235, b: 220 },
    { temp: 150, r: 254, g: 226, b: 226 }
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

// Fungsi ketebalan lapisan sempadan buku teks:
// Laminar: delta(x) ~ x^(1/4)
// Turbulen (Ra_L >= 1e9): transisi pada x_cr = (1e9 / Ra_L)^(1/3), kemudian mengembang lebih cepat
function getBLThicknessFrac(progress, Ra, maxFrac) {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0) return 0;

  if (Ra >= 1e9) {
    const xCr = Math.max(0.18, Math.min(0.85, Math.cbrt(1e9 / Ra)));
    const lamScale = maxFrac * 0.56;
    if (p <= xCr) {
      return lamScale * Math.pow(p / xCr, 0.25) * Math.pow(xCr, 0.25);
    }
    const baseAtCr = lamScale * Math.pow(xCr, 0.25);
    const turbExtra = (maxFrac - baseAtCr) * Math.pow((p - xCr) / (1 - xCr), 0.78);
    return baseAtCr + turbExtra;
  }

  return maxFrac * Math.pow(p, 0.25);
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
    this.pointer = { active: false, x: 0, y: 0 };

    this.initParticles(260);
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.active = true;
      this.pointer.x = e.clientX - rect.left;
      this.pointer.y = e.clientY - rect.top;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.pointer.active = false;
    });
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.canvas.width = rect.width;
      this.canvas.height = rect.height;
    }
  }

  getInclinedFrame(W, H, tiltDeg, isUp) {
    const cx = W * 0.48;
    const cy = H * 0.54;
    const halfLen = Math.min(W, H) * 0.34;
    const rad = (tiltDeg * Math.PI) / 180;
    const tx = Math.sin(rad);
    const ty = -Math.cos(rad);
    const nx = isUp ? -Math.cos(rad) : Math.cos(rad);
    const ny = isUp ? -Math.sin(rad) : Math.sin(rad);
    return { cx, cy, halfLen, tx, ty, nx, ny, rad };
  }

  spawnParticle(geom, isHot = true) {
    let x = Math.random();
    let y = Math.random();
    if (geom === 'vertical') {
      if (Math.random() < 0.45) {
        // Bekalkan aliran berterusan berhampiran pinggir depan & zon lapisan sempadan
        x = 0.265 + Math.random() * 0.16;
        y = isHot ? (0.62 + Math.random() * 0.28) : (0.10 + Math.random() * 0.28);
      } else {
        // Zon ambien kanan untuk sedutan masuk (entrainment)
        x = 0.30 + Math.random() * 0.60;
        y = 0.14 + Math.random() * 0.72;
      }
    } else if (geom === 'horiz_up') {
      y = 0.05 + Math.random() * 0.60;
    } else if (geom === 'horiz_down') {
      y = 0.36 + Math.random() * 0.60;
    } else if (geom === 'inclined_up' || geom === 'inclined_down') {
      x = 0.12 + Math.random() * 0.74;
      y = 0.12 + Math.random() * 0.76;
    }
    return { x, y, vx: 0, vy: 0, tempFrac: 0 };
  }

  initParticles(count) {
    this.particles = Array.from({ length: count }, () => this.spawnParticle('vertical', true));
  }

  updateState(params, results, options) {
    const geomChanged = !this.params || this.params.geometry !== params.geometry;
    const signChanged = this.results && (this.results.dT * results.dT < 0);
    this.params = params;
    this.results = results;
    this.showCallouts = options.showCallouts;
    this.showBL = options.showBL;
    this.isPaused = options.isPaused;
    if (geomChanged || signChanged) {
      const isHot = results.dT >= 0;
      this.particles = Array.from({ length: 260 }, () => this.spawnParticle(params.geometry, isHot));
    }
  }

  sampleField(mx, my, W, H) {
    const { params, results } = this;
    const nx = mx / W, ny = my / H;
    const isHot = results.dT > 0;
    const isZero = Math.abs(results.dT) < 0.1;

    let tempFrac = 0, velFrac = 0;
    let zone = 'Bendalir Ambien (Pegun)';

    if (params.geometry === 'inclined_up' || params.geometry === 'inclined_down') {
      const isUp = params.geometry === 'inclined_up';
      const f = this.getInclinedFrame(W, H, params.tilt, isUp);
      const dx = mx - f.cx, dy = my - f.cy;
      const s = dx * f.tx + dy * f.ty;
      const n = dx * f.nx + dy * f.ny;

      if (Math.abs(s) <= f.halfLen && Math.abs(n) <= 8) {
        return { temp: params.Ts, vel: 0, zone: 'Permukaan Plat Senget (u = 0)' };
      }
      if (Math.abs(s) <= f.halfLen && n < -8) {
        return { temp: params.Tinf, vel: 0, zone: 'Bahagian Belakang Plat (Penebat)' };
      }
      const progress = isHot ? (s + f.halfLen) / (2 * f.halfLen) : (f.halfLen - s) / (2 * f.halfLen);
      const blPx = 6 + getBLThicknessFrac(progress, results.Ra, W * 0.17);
      if (Math.abs(s) <= f.halfLen && n > 6 && n < blPx && !isZero) {
        const eta = (n - 6) / Math.max(1, blPx - 6);
        const etaT = Math.min(1, eta / Math.max(0.18, results.blRatio));
        tempFrac = Math.pow(1 - etaT, results.isTurbulent ? 3 : 2);
        velFrac = (eta * Math.pow(1 - eta, 2)) / 0.148;
        zone = results.isSeparating && progress > 0.55 ? 'Zon Pemisahan Lapisan Sempadan' : 'Lapisan Sempadan Selari Plat';
      }
    } else if (params.geometry === 'vertical') {
      const px = 0.25;
      if (nx < px - 0.015) return { temp: params.Tinf, vel: 0, zone: 'Zon Penebat (Belakang Plat)' };
      if (nx >= px - 0.015 && nx <= px + 0.008 && ny >= 0.14 && ny <= 0.86) return { temp: params.Ts, vel: 0, zone: 'Permukaan Pepejal (u = 0)' };
      const dist = nx - 0.255;
      const inY = ny >= 0.14 && ny <= 0.86;
      const inWake = (isHot ? ny < 0.14 : ny > 0.86) && dist > 0 && dist < 0.24;
      if (inY && dist > 0 && !isZero) {
        const progress = isHot ? (0.86 - ny) / 0.72 : (ny - 0.14) / 0.72;
        const blWidth = getBLThicknessFrac(progress, results.Ra, 0.20);
        if (dist < blWidth) {
          const eta = dist / Math.max(0.005, blWidth);
          const etaT = Math.min(1, eta / Math.max(0.18, results.blRatio));
          tempFrac = Math.pow(1 - etaT, results.isTurbulent ? 3 : 2);
          velFrac = (eta * Math.pow(1 - eta, 2)) / 0.148;
          zone = eta < 0.2 ? 'Berhampiran Dinding (Geseran)' : 'Lapisan Sempadan Apungan';
        } else {
          velFrac = 0.08;
          zone = 'Zon Sedutan Ambien (Entrainment)';
        }
      } else if (inWake && !isZero) {
        const eta = dist / 0.24;
        tempFrac = Math.pow(1 - eta, 2) * 0.65;
        velFrac = Math.sin(eta * Math.PI) * 0.85;
        zone = isHot ? 'Kepulan Terma Menaik (Plume)' : 'Kepulan Sejuk Menurun (Plume)';
      }
    } else if (params.geometry === 'cylinder') {
      const cx = 0.48, cy = 0.56;
      const aspect = W / H;
      const dx = (nx - cx) * aspect, dy = ny - cy;
      const rNorm = 0.105 * Math.min(1, aspect);
      const dist = Math.hypot(dx, dy);
      if (dist <= rNorm) return { temp: params.Ts, vel: 0, zone: 'Pepejal Silinder (T_s)' };
      const dr = dist - rNorm;
      const inPlume = Math.abs(nx - cx) < 0.12 && (isHot ? ny < cy : ny > cy);
      if (dr < 0.12 && !isZero) {
        tempFrac = Math.pow(1 - dr / 0.12, 2);
        velFrac = Math.sin((dr / 0.12) * Math.PI) * 0.85;
        zone = 'Lapisan Sempadan Silinder';
      } else if (inPlume && !isZero) {
        const xSpread = Math.abs(nx - cx) / 0.12;
        tempFrac = Math.exp(-3 * xSpread * xSpread) * 0.65;
        velFrac = Math.exp(-2.5 * xSpread * xSpread) * 0.95;
        zone = 'Kepulan Terma Silinder (Plume)';
      }
    } else if (params.geometry === 'horiz_up') {
      const py = 0.68;
      const overPlate = nx >= 0.20 && nx <= 0.76;
      if (overPlate && Math.abs(ny - py) < 0.015) return { temp: params.Ts, vel: 0, zone: 'Permukaan Plat Mendatar' };
      if (overPlate && ny > py + 0.015) return { temp: params.Tinf, vel: 0, zone: 'Zon Penebat Bawah Plat' };
      if (ny < py && !isZero) {
        const distY = py - ny;
        if (results.isTrapped) {
          if (overPlate && distY < 0.16) {
            tempFrac = Math.pow(1 - distY / 0.16, 1.8);
            velFrac = 0.15 * Math.abs(nx - 0.48) / 0.28;
            zone = 'Lapisan Stratifikasi (Terperangkap)';
          }
        } else {
          const xNorm = Math.abs(nx - 0.48) / 0.18;
          if (xNorm < 1.2) {
            tempFrac = Math.exp(-2.2 * xNorm * xNorm) * Math.max(0.25, 1 - distY * 1.1);
            velFrac = Math.exp(-2.0 * xNorm * xNorm) * 0.95;
            zone = distY < 0.10 ? 'Zon Pertemuan Aliran' : 'Kepulan Terma (Plume)';
          } else if (overPlate && distY < 0.10) {
            tempFrac = (1 - distY / 0.10) * 0.55;
            velFrac = 0.45;
            zone = 'Aliran Masuk Sisi (Entrainment)';
          }
        }
      }
    } else if (params.geometry === 'horiz_down') {
      const py = 0.34;
      const underPlate = nx >= 0.20 && nx <= 0.76;
      if (underPlate && Math.abs(ny - py) < 0.015) return { temp: params.Ts, vel: 0, zone: 'Permukaan Plat Mendatar' };
      if (underPlate && ny < py - 0.015) return { temp: params.Tinf, vel: 0, zone: 'Zon Penebat Atas Plat' };
      if (ny > py && !isZero) {
        const distY = ny - py;
        if (results.isTrapped) {
          if (underPlate && distY < 0.18) {
            tempFrac = Math.pow(1 - distY / 0.18, 1.5);
            velFrac = 0.18 * (Math.abs(nx - 0.48) / 0.28);
            zone = 'Zon Terperangkap (Aliran Merayap)';
          }
        } else {
          const xNorm = Math.abs(nx - 0.48) / 0.18;
          if (xNorm < 1.2) {
            tempFrac = Math.exp(-2.2 * xNorm * xNorm) * Math.max(0.25, 1 - distY * 1.1);
            velFrac = Math.exp(-2.0 * xNorm * xNorm) * 0.95;
            zone = 'Kepulan Sejuk Menurun';
          }
        }
      }
    }

    const temp = params.Tinf + tempFrac * (params.Ts - params.Tinf);
    const vel = velFrac * results.uMax;
    return { temp, vel, zone };
  }

  draw() {
    const { ctx, canvas, params, results } = this;
    if (!params || !results || canvas.width === 0) return;
    if (!this.isPaused) this.time += 0.025;

    const W = canvas.width;
    const H = canvas.height;
    const isInclined = params.geometry === 'inclined_up' || params.geometry === 'inclined_down';

    ctx.fillStyle = ambientBgColor(params.Tinf);
    ctx.fillRect(0, 0, W, H);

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

    const surfRGB = tempToRGB(params.Ts);
    const surfColor = `rgb(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b})`;
    const glowColor = `rgba(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b}, ${isZero ? 0 : 0.30})`;
    const glowZero = `rgba(${surfRGB.r}, ${surfRGB.g}, ${surfRGB.b}, 0)`;

    // 2. Lukis Geometri, Kontur Haba & Lengkung Lapisan Sempadan Buku Teks (x^1/4)
    ctx.save();
    if (isInclined) {
      const isUp = params.geometry === 'inclined_up';
      const f = this.getInclinedFrame(W, H, params.tilt, isUp);

      ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(f.cx, f.cy - f.halfLen * 0.85);
      ctx.lineTo(f.cx, f.cy + f.halfLen * 0.85);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#4f46e5'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(f.cx, f.cy, 38, -Math.PI / 2, -Math.PI / 2 + f.rad); ctx.stroke();
      ctx.fillStyle = '#4f46e5'; ctx.font = 'bold 10px monospace';
      ctx.fillText(`θ=${params.tilt}°`, f.cx + 12, f.cy - 44);

      ctx.save();
      ctx.translate(f.cx, f.cy);
      ctx.rotate(f.rad);

      const nSign = isUp ? -1 : 1;
      const maxBL = W * 0.17;
      const startY = isHot ? f.halfLen : -f.halfLen;
      const endY = isHot ? -f.halfLen : f.halfLen;

      if (!isZero) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(nSign * 6, startY);
        for (let i = 0; i <= 50; i++) {
          const p = i / 50;
          const y = startY + p * (endY - startY);
          const x = nSign * (6 + getBLThicknessFrac(p, results.Ra, maxBL) * 1.15);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(nSign * 6, endY);
        ctx.closePath();
        const grad = ctx.createLinearGradient(nSign * 6, 0, nSign * (6 + maxBL * 1.15), 0);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, glowZero);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      if (this.showBL && !isZero) {
        ctx.strokeStyle = '#d97706';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const p = i / 60;
          const y = startY + p * (endY - startY);
          const x = nSign * (6 + getBLThicknessFrac(p, results.Ra, maxBL));
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.fillRect(nSign > 0 ? -12 : 6, -f.halfLen, 6, f.halfLen * 2);
      ctx.fillStyle = surfColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'; ctx.lineWidth = 1.5;
      ctx.fillRect(-6, -f.halfLen, 12, f.halfLen * 2);
      ctx.strokeRect(-6, -f.halfLen, 12, f.halfLen * 2);
      ctx.restore();

      if (this.showBL) {
        const midBL = isZero ? W * 0.14 : getBLThicknessFrac(0.5, results.Ra, maxBL);
        const ax = f.cx + f.nx * 6, ay = f.cy + f.ny * 6;
        const bx = f.cx + f.nx * (6 + midBL), by = f.cy + f.ny * (6 + midBL);
        this.drawSectionLine(ax, ay, bx, by, 'A', "A'");
      }
    } else if (params.geometry === 'vertical') {
      const px = W * 0.25;
      const py1 = H * 0.14, py2 = H * 0.86;
      const maxBL = W * 0.20;
      const startY = isHot ? py2 : py1;
      const endY = isHot ? py1 : py2;

      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.fillRect(0, 0, px - 10, H);

      if (!isZero) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(px + 4, startY);
        for (let i = 0; i <= 50; i++) {
          const p = i / 50;
          const y = startY + p * (endY - startY);
          const x = px + 4 + getBLThicknessFrac(p, results.Ra, maxBL) * 1.15;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(px + 4, endY);
        ctx.closePath();
        const grad = ctx.createLinearGradient(px + 4, 0, px + 4 + maxBL * 1.15, 0);
        grad.addColorStop(0, glowColor);
        grad.addColorStop(1, glowZero);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      if (this.showBL) {
        if (!isZero) {
          ctx.strokeStyle = '#d97706';
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) {
            const p = i / 60;
            const y = startY + p * (endY - startY);
            const x = px + 4 + getBLThicknessFrac(p, results.Ra, maxBL);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          if (results.Ra >= 1e9) {
            const xCr = Math.max(0.18, Math.min(0.85, Math.cbrt(1e9 / results.Ra)));
            const yCr = startY + xCr * (endY - startY);
            const bxCr = px + 4 + getBLThicknessFrac(xCr, results.Ra, maxBL);
            ctx.fillStyle = '#e11d48';
            ctx.beginPath(); ctx.arc(bxCr, yCr, 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 9.5px Inter, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('Peralihan (Ra≈10⁹)', bxCr + 7, yCr + 3);
          }
        }
        const midBL = isZero ? W * 0.16 : getBLThicknessFrac(0.5, results.Ra, maxBL);
        this.drawSectionLine(px + 4, H * 0.50, px + 4 + midBL, H * 0.50, 'A', "A'");
      }

      ctx.fillStyle = surfColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'; ctx.lineWidth = 1.5;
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
        ctx.beginPath(); ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2); ctx.fill();
      }
      if (this.showBL) {
        ctx.fillStyle = '#4f46e5'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
        ctx.fillText('θ = 180° (Atas)', cx, cy - r - 10);
        ctx.fillText('θ = 0° (Bawah)', cx, cy + r + 16);
        this.drawSectionLine(cx + r, cy, cx + r + W * 0.15, cy, 'A (90°)', "A'");
      }
      ctx.fillStyle = surfColor;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'; ctx.lineWidth = 2; ctx.stroke();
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
      if (this.showBL) {
        if (isUp) this.drawSectionLine(px1, py - H * 0.18, px2, py - H * 0.18, 'A (-L/2)', "A' (+L/2)");
        else {
          this.drawSectionLine(px1, py + H * 0.10, px2, py + H * 0.10, 'A', "A'");
          this.drawSectionLine(W * 0.48, py + 6, W * 0.48, py + H * 0.28, 'B', "B'");
        }
      }
      ctx.fillStyle = surfColor;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)'; ctx.lineWidth = 1.5;
      ctx.fillRect(px1, py - 6, px2 - px1, 12);
      ctx.strokeRect(px1, py - 6, px2 - px1, 12);
    }
    ctx.restore();

    // 3. Kemas Kini & Lukis Zarah (Dengan Kepulan Berterusan & Sedutan Masuk Lancar)
    const dirY = isHot ? -1 : 1;
    const incFrame = isInclined ? this.getInclinedFrame(W, H, params.tilt, params.geometry === 'inclined_up') : null;

    for (const p of this.particles) {
      if (!this.isPaused) {
        let vx = 0, vy = 0;

        if (!isZero) {
          if (isInclined) {
            const f = incFrame;
            const px = p.x * W, py = p.y * H;
            const dx = px - f.cx, dy = py - f.cy;
            const s = dx * f.tx + dy * f.ty;
            const n = dx * f.nx + dy * f.ny;
            const inPlate = Math.abs(s) <= f.halfLen;
            const pastTrailingEdge = isHot ? (s > f.halfLen) : (s < -f.halfLen);
            const progress = isHot ? (s + f.halfLen) / (2 * f.halfLen) : (f.halfLen - s) / (2 * f.halfLen);
            const blPx = 6 + getBLThicknessFrac(progress, results.Ra, W * 0.17);

            if (inPlate && n > 4 && n < blPx) {
              const eta = Math.max(0.05, (n - 4) / Math.max(1, blPx - 4));
              const uProfile = (eta * Math.pow(1 - eta, 2)) / 0.148;
              const speedPx = (1.1 + uProfile * 3.0 * speedFactor) * (isHot ? 1 : -1);
              let vpx = f.tx * speedPx - f.nx * (0.28 * eta);
              let vpy = f.ty * speedPx - f.ny * (0.28 * eta);
              if (results.isSeparating && progress > 0.45) {
                vpy += dirY * 1.0 * progress;
              }
              if (turb && progress > 0.55) {
                vpx += f.nx * Math.sin(this.time * 4 + s * 0.08) * 1.1;
              }
              vx = vpx / W;
              vy = vpy / H;
              p.tempFrac += (1 - eta * 0.85 - p.tempFrac) * 0.15;
            } else if (pastTrailingEdge && n > -20 && n < W * 0.24) {
              // Kepulan berterusan melepasi hujung plat senget — tiada tompokan!
              const plumeSpeed = (1.8 + p.tempFrac * 2.2) * speedFactor;
              vx = (f.tx * plumeSpeed * 0.35 * (isHot ? 1 : -1)) / W;
              vy = (dirY * plumeSpeed) / H;
              p.tempFrac *= 0.988;
            } else {
              // Sedutan masuk (entrainment) ke arah permukaan aktif
              const pull = (n > 0) ? -0.65 * speedFactor : 0;
              vx = (f.nx * pull) / W;
              vy = (f.ny * pull + dirY * 0.18) / H;
              p.tempFrac *= 0.95;
            }

            // Halangan pepejal plat senget
            if (inPlate && Math.abs(n) < 9) {
              const pushN = n >= 0 ? 10 : -10;
              p.x = (f.cx + f.tx * s + f.nx * pushN) / W;
              p.y = (f.cy + f.ty * s + f.ny * pushN) / H;
            }
          } else if (params.geometry === 'vertical') {
            const dist = p.x - 0.255;
            const inY = p.y >= 0.14 && p.y <= 0.86;
            const pastTrailing = isHot ? (p.y < 0.14) : (p.y > 0.86);
            const beforeLeading = isHot ? (p.y > 0.86) : (p.y < 0.14);

            if (inY && dist > 0) {
              const progress = isHot ? (0.86 - p.y) / 0.72 : (p.y - 0.14) / 0.72;
              const blWidth = getBLThicknessFrac(progress, results.Ra, 0.20);
              if (dist < blWidth) {
                // Di dalam lapisan sempadan: pecut mengikut profil u(y) + sedikit sedutan masuk di luar
                const eta = Math.max(0.06, dist / Math.max(0.01, blWidth));
                const uProfile = (eta * Math.pow(1 - eta, 2)) / 0.148;
                vy = dirY * (0.0018 + uProfile * 0.0050 * speedFactor);
                vx = -0.00055 * speedFactor * eta;
                p.tempFrac += (1 - eta * 0.85 - p.tempFrac) * 0.16;
                if (turb && progress > 0.55) vx += Math.sin(this.time * 4 + p.y * 25) * 0.0018;
              } else {
                // Zon ambien kanan: sedutan masuk (entrainment) melengkung secara lancar ke arah plat
                const pullStrength = Math.max(0.35, 1 - (dist - blWidth) * 1.1);
                vx = -0.0014 * speedFactor * pullStrength;
                vy = dirY * 0.00045 * speedFactor * pullStrength;
                p.tempFrac *= 0.94;
              }
            } else if (pastTrailing && dist > -0.02 && dist < 0.26) {
              // KEPULAN BERTERUSAN (Plume): terus naik (panas) atau turun (sejuk) melepasi hujung plat!
              const spread = Math.max(0, 1 - Math.abs(dist - 0.09) / 0.18);
              vy = dirY * (0.0032 + spread * 0.0030) * speedFactor;
              vx = (Math.random() - 0.5) * 0.0008 + (turb ? Math.sin(this.time * 5 + p.y * 22) * 0.0015 : 0);
              p.tempFrac *= 0.985; // Kekalkan warna suhu secara beransur-ansur
            } else if (beforeLeading && dist > 0 && dist < 0.45) {
              // Udara ambien di pinggir depan ditarik masuk ke pangkal plat
              vx = -0.0011 * speedFactor;
              vy = dirY * 0.0012 * speedFactor;
              p.tempFrac *= 0.94;
            } else {
              vx = -0.0007 * speedFactor;
              vy = dirY * 0.0003 * speedFactor;
              p.tempFrac *= 0.94;
            }

            if (p.x < 0.26 && inY) p.x = 0.264;
          } else if (params.geometry === 'cylinder') {
            const cx = 0.48, cy = 0.56;
            const aspect = W / H;
            const dx = (p.x - cx) * aspect, dy = p.y - cy;
            const rNorm = 0.105 * Math.min(1, aspect);
            const dist = Math.hypot(dx, dy);
            if (dist < rNorm + 0.09) p.tempFrac += (1 - p.tempFrac) * 0.15;
            else p.tempFrac *= 0.975;
            const inPlume = Math.abs(p.x - cx) < 0.11 && (isHot ? p.y < cy : p.y > cy);
            if (inPlume) {
              vy = dirY * (0.0022 + p.tempFrac * 0.0045 * speedFactor);
              vx = (cx - p.x) * 0.010 + (turb ? Math.sin(this.time * 5 + p.y * 20) * 0.0018 : 0);
            } else {
              vy = dirY * (0.0008 + p.tempFrac * 0.002 * speedFactor);
              vx = (cx - p.x) * 0.0022;
            }
            const minR = rNorm + 0.016;
            if (dist < minR && dist > 0.0001) {
              const nx = dx / dist, ny = dy / dist;
              p.x = cx + (nx * minR) / aspect;
              p.y = cy + ny * minR;
              vx = (dx >= 0 ? 1 : -1) * 0.0024 * speedFactor;
              vy = dirY * 0.0020 * speedFactor;
            }
          } else if (params.geometry === 'horiz_up') {
            const py = 0.68;
            const overPlate = p.x >= 0.20 && p.x <= 0.76;
            const distY = py - p.y;
            if (overPlate && distY > 0 && distY < 0.09) p.tempFrac += (1 - p.tempFrac) * 0.14;
            else p.tempFrac *= 0.975;
            if (!results.isTrapped) {
              if (distY > 0 && distY < 0.13 && overPlate) {
                vx = (0.48 - p.x) * 0.013 * speedFactor;
                vy = -0.0012 - p.tempFrac * 0.0028 * speedFactor;
              } else if (Math.abs(p.x - 0.48) < 0.15 && p.y < py) {
                vy = -0.0026 - p.tempFrac * 0.0045 * speedFactor;
                vx = (turb ? Math.sin(this.time * 4 + p.y * 22) * 0.0018 : 0);
              } else {
                vx = (0.48 - p.x) * 0.0022;
                vy = 0.0004;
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
            else p.tempFrac *= 0.975;
            if (results.isTrapped) {
              if (underPlate && distY > 0 && distY < 0.14) {
                vy = -0.00025;
                vx = (p.x < 0.48 ? -0.0015 : 0.0015) * speedFactor;
              } else if (!underPlate && p.tempFrac > 0.2) {
                vy = -0.0034 * speedFactor;
                vx = 0;
              } else {
                vy = -0.00018;
                vx = 0;
              }
            } else {
              vy = 0.0016 + p.tempFrac * 0.0042 * speedFactor;
              vx = (0.48 - p.x) * 0.007;
            }
            if (underPlate && p.y < py + 0.018) p.y = py + 0.018;
          }
        }

        p.vx = vx; p.vy = vy;
        p.x += vx; p.y += vy;

        // Kitar semula zarah yang keluar kanvas atau melepasi belakang plat menegak
        const outOfBounds = p.y < 0.01 || p.y > 0.99 || p.x < 0.02 || p.x > 0.93 || (params.geometry === 'vertical' && p.x < 0.25);
        if (outOfBounds) {
          const fresh = this.spawnParticle(params.geometry, isHot);
          if (isInclined) {
            const f = incFrame;
            if (Math.random() < 0.5) {
              // Spawn berhampiran pinggir depan plat senget pada sisi aktif
              const leadS = isHot ? (-f.halfLen * (0.4 + Math.random() * 0.6)) : (f.halfLen * (0.4 + Math.random() * 0.6));
              const leadN = 14 + Math.random() * (W * 0.12);
              fresh.x = (f.cx + f.tx * leadS + f.nx * leadN) / W;
              fresh.y = (f.cy + f.ty * leadS + f.ny * leadN) / H;
            } else {
              const randS = (Math.random() * 2 - 1) * f.halfLen;
              const randN = 30 + Math.random() * (W * 0.22);
              fresh.x = (f.cx + f.tx * randS + f.nx * randN) / W;
              fresh.y = (f.cy + f.ty * randS + f.ny * randN) / H;
            }
            fresh.x = Math.max(0.05, Math.min(0.90, fresh.x));
            fresh.y = Math.max(0.05, Math.min(0.95, fresh.y));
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

      const localT = params.Tinf + p.tempFrac * (params.Ts - params.Tinf);
      const pRGB = tempToRGB(localT);
      const pColor = `rgba(${pRGB.r}, ${pRGB.g}, ${pRGB.b}, ${0.45 + p.tempFrac * 0.55})`;
      const px = p.x * W, py = p.y * H;

      let dxPx = p.vx * W * 10, dyPx = p.vy * H * 10;
      const len = Math.hypot(dxPx, dyPx);
      if (len > 18) { dxPx = (dxPx / len) * 18; dyPx = (dyPx / len) * 18; }

      ctx.strokeStyle = pColor; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px - dxPx, py - dyPx); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = pColor;
      ctx.beginPath(); ctx.arc(px, py, 2.0, 0, Math.PI * 2); ctx.fill();
    }

    this.drawColorBar(W, H, params);
    this.drawForceVectors(W, H, isHot, isZero, isInclined, params.tilt, results.gEff);
    if (this.showCallouts) this.drawFloatingCards(W, H, params, results, isHot, isZero);
    if (this.pointer.active) this.drawProbe(this.pointer.x, this.pointer.y, W, H);
  }

  drawSectionLine(x1, y1, x2, y2, labelA, labelB) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = '#4f46e5'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#4f46e5'; ctx.font = 'bold 10px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(labelA, x1, y1 - 6);
    ctx.fillText(labelB, x2, y2 - 6);
    ctx.restore();
  }

  drawProbe(mx, my, W, H) {
    const { ctx } = this;
    const sample = this.sampleField(mx, my, W, H);
    ctx.save();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.moveTo(mx - 10, my); ctx.lineTo(mx + 10, my);
    ctx.moveTo(mx, my - 10); ctx.lineTo(mx, my + 10);
    ctx.stroke();

    const boxW = 172, boxH = 52;
    const bx = mx + 14 + boxW > W - 40 ? mx - boxW - 14 : mx + 14;
    const by = my - boxH - 10 < 8 ? my + 14 : my - boxH - 10;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.beginPath(); ctx.roundRect(bx, by, boxW, boxH, 7); ctx.fill(); ctx.stroke();

    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#38bdf8'; ctx.font = 'bold 9.5px Inter, sans-serif';
    ctx.fillText('PROB PENGUKUR MAYA', bx + 9, by + 6);
    ctx.fillStyle = '#f8fafc'; ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText(`T = ${sample.temp.toFixed(1)}°C | V ≈ ${sample.vel.toFixed(2)} m/s`, bx + 9, by + 20);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '9.5px Inter, sans-serif';
    ctx.fillText(sample.zone, bx + 9, by + 36);
    ctx.restore();
  }

  drawColorBar(W, H, params) {
    const { ctx } = this;
    const barW = 10, barH = 140;
    const x = W - 26, y = H / 2 - barH / 2;
    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    grad.addColorStop(0.0, 'rgb(220, 38, 38)');
    grad.addColorStop(0.38, 'rgb(249, 115, 22)');
    grad.addColorStop(0.65, 'rgb(234, 179, 8)');
    grad.addColorStop(0.86, 'rgb(100, 116, 139)');
    grad.addColorStop(1.0, 'rgb(37, 99, 235)');

    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = 'rgba(148,163,184,0.4)';
    ctx.beginPath(); ctx.roundRect(x - 16, y - 20, 38, barH + 40, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = grad; ctx.fillRect(x, y, barW, barH);
    ctx.strokeStyle = 'rgba(15,23,42,0.25)'; ctx.strokeRect(x, y, barW, barH);

    ctx.fillStyle = '#334155'; ctx.font = 'bold 9px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('150°C', x + 3, y - 7);
    ctx.fillText('5°C', x + 3, y + barH + 13);

    const markY = (temp) => y + barH * (1 - (Math.max(5, Math.min(150, temp)) - 5) / 145);
    ctx.fillStyle = '#dc2626'; ctx.fillRect(x - 4, markY(params.Ts) - 1.5, barW + 8, 3);
    ctx.fillStyle = '#2563eb'; ctx.fillRect(x - 4, markY(params.Tinf) - 1.5, barW + 8, 3);
    ctx.restore();
  }

  drawForceVectors(W, H, isHot, isZero, isInclined, tilt, gEff) {
    const { ctx } = this;
    const bx = 12, by = 12;
    const bw = isInclined ? 148 : 112;
    const bh = isInclined ? 68 : 54;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill(); ctx.stroke();

    ctx.font = 'bold 9px Inter, sans-serif'; ctx.fillStyle = '#475569'; ctx.textAlign = 'left';
    ctx.fillText(isInclined ? 'VEKTOR GRAVITI & APUNGAN' : 'VEKTOR DAYA', bx + 8, by + 13);

    this.drawMiniArrow(bx + 18, by + 20, bx + 18, by + 44, '#475569');
    ctx.fillStyle = '#334155'; ctx.font = 'bold 10px monospace';
    ctx.fillText('g', bx + 25, by + 36);

    if (isZero) {
      ctx.fillStyle = '#94a3b8'; ctx.fillText('Fb = 0', bx + 52, by + 36);
    } else if (isHot) {
      this.drawMiniArrow(bx + 58, by + 44, bx + 58, by + 20, '#dc2626');
      ctx.fillStyle = '#dc2626'; ctx.fillText('Fb ↑', bx + 66, by + 36);
    } else {
      this.drawMiniArrow(bx + 58, by + 20, bx + 58, by + 44, '#2563eb');
      ctx.fillStyle = '#2563eb'; ctx.fillText('Fb ↓', bx + 66, by + 36);
    }

    if (isInclined) {
      ctx.fillStyle = '#4f46e5'; ctx.font = 'bold 9.5px monospace';
      ctx.fillText(`g·cos(${tilt}°) = ${gEff.toFixed(2)} m/s²`, bx + 8, by + 58);
    }
    ctx.restore();
  }

  drawMiniArrow(x1, y1, x2, y2, color) {
    const { ctx } = this;
    const head = 5, angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath(); ctx.fill();
  }

  drawFloatingCards(W, H, params, res, isHot, isZero) {
    const raText = res.Ra === 0 ? '0' : res.Ra.toExponential(1);
    const accent = isZero ? '#64748b' : (res.outOfRange || res.isTrapped || res.isSeparating ? '#d97706' : (res.isTurbulent ? '#e11d48' : '#0284c7'));

    if (params.geometry === 'inclined_up' || params.geometry === 'inclined_down') {
      const isUp = params.geometry === 'inclined_up';
      this.drawCard(
        W * 0.72, H * 0.16, W * 0.55, H * 0.34,
        res.outOfRange ? 'AMARAN HAD SAH (θ > 60°)' : (res.isSeparating ? 'PEMISAHAN LAPISAN SEMPADAN' : 'ALIRAN SELARI PLAT SENGET'),
        `g_eff = ${res.gEff.toFixed(2)} | Ra = ${raText}`,
        isUp ? `Hadap Atas (θ=${params.tilt}°) • Nū = ${res.Nu.toFixed(1)}` : `Hadap Bawah (θ=${params.tilt}°) • Nū = ${res.Nu.toFixed(1)}`,
        accent
      );
      this.drawCard(
        W * 0.25, H * 0.85, W * 0.45, H * 0.62,
        'KADAR PEMINDAHAN HABA',
        `h̄ = ${res.h.toFixed(1)} W/m²K | Q̇ = ${res.Q.toFixed(1)} W/m`,
        isHot ? 'Bendalir panas memecut naik selari plat' : 'Bendalir sejuk memecut turun selari plat',
        '#d97706'
      );
    } else if (params.geometry === 'vertical') {
      this.drawCard(
        W * 0.66, H * 0.16, W * 0.38, H * 0.26,
        isZero ? 'TIADA ALIRAN' : (res.isTurbulent ? 'ZON PERALIHAN TURBULEN' : 'PUNCAK APUNGAN (LAMINAR)'),
        `Ra = ${raText} | Nū = ${res.Nu.toFixed(1)}`,
        isZero ? 'ΔT = 0°C (Ketumpatan seragam)' : (isHot ? 'Bendalir panas (ρ↓) memecut naik' : 'Bendalir sejuk (ρ↑) memecut turun'),
        accent
      );
      this.drawCard(
        W * 0.66, H * 0.82, W * 0.32, H * 0.70,
        'LAPISAN SEMPADAN δ(x) ∝ x¹/⁴',
        `T_s = ${params.Ts}°C | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'Tebal cepat di awal, melandai ke hujung',
        '#d97706'
      );
    } else if (params.geometry === 'horiz_up') {
      this.drawCard(
        W * 0.70, H * 0.15, W * 0.48, H * 0.30,
        res.isTrapped ? 'STRATIFIKASI TERPERANGKAP' : 'KEPULAN TERMA (THERMAL PLUME)',
        `Ra = ${raText} | h̄ = ${res.h.toFixed(1)} W/m²K`,
        res.isTrapped ? 'Bendalir sejuk mendap & terhalang' : 'Aliran bebas naik di tengah plat',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.86, W * 0.40, H * 0.68,
        'PERMUKAAN MENDATAR ATAS',
        `ΔT = ${res.dT.toFixed(0)}°C | Q̇ = ${res.Q.toFixed(1)} W/m`,
        'Bendalir menyusur masuk dari sisi',
        '#d97706'
      );
    } else if (params.geometry === 'horiz_down') {
      this.drawCard(
        W * 0.68, H * 0.14, W * 0.48, H * 0.34,
        res.isTrapped ? 'ZON TERPERANGKAP (HALANGAN)' : 'ALIRAN APUNGAN BEBAS',
        `h̄ = ${res.h.toFixed(1)} W/m²K | Nū = ${res.Nu.toFixed(1)}`,
        res.isTrapped ? 'Haba terperangkap di bawah plat' : 'Bendalir sejuk jatuh bebas ke bawah',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.84, W * 0.20, H * 0.38,
        'PINGGIR PLAT (LIMPASAN)',
        `Ra = ${raText} | Q̇ = ${res.Q.toFixed(1)} W/m`,
        res.isTrapped ? 'Bendalir panas merayap keluar di hujung' : 'Zon sedutan bendalir ambien',
        '#d97706'
      );
    } else {
      this.drawCard(
        W * 0.70, H * 0.15, W * 0.48, H * 0.34,
        isZero ? 'TIADA APUNGAN' : 'KEPULAN SILINDER (PLUME)',
        `Ra_D = ${raText} | Nū_D = ${res.Nu.toFixed(1)}`,
        isHot ? 'Aliran bergabung & naik di atas paip' : 'Aliran bergabung & turun di bawah paip',
        accent
      );
      this.drawCard(
        W * 0.26, H * 0.85, W * 0.42, H * 0.62,
        'PEMISAHAN ALIRAN LENGKUNG',
        `D = ${params.L.toFixed(2)}m | h̄ = ${res.h.toFixed(1)} W/m²K`,
        'h(θ) tertinggi di bawah, terendah di atas',
        '#d97706'
      );
    }
  }

  drawCard(cx, cy, tx, ty, title, metric, subtitle, accentColor) {
    const { ctx, canvas } = this;
    const cardW = 216, cardH = 56;
    const x = Math.max(12, Math.min(canvas.width - cardW - 46, cx - cardW / 2));
    const y = Math.max(12, Math.min(canvas.height - cardH - 12, cy - cardH / 2));

    ctx.save();
    ctx.strokeStyle = accentColor; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(x + cardW / 2, y + cardH / 2); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = accentColor; ctx.beginPath(); ctx.arc(tx, ty, 3.8, 0, Math.PI * 2); ctx.fill();

    ctx.shadowColor = 'rgba(15, 23, 42, 0.12)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 8); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.beginPath(); ctx.roundRect(x, y, 4, cardH, [8, 0, 0, 8]); ctx.fill();

    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = accentColor; ctx.font = 'bold 9.5px Inter, sans-serif';
    ctx.fillText(title, x + 12, y + 7);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(metric, x + 12, y + 21);
    ctx.fillStyle = '#475569'; ctx.font = '10px Inter, sans-serif';
    ctx.fillText(subtitle, x + 12, y + 38);
    ctx.restore();
  }
}
