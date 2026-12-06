const G = 9.81;

export const GEOM_META = {
  vertical:      { name: 'Plat Menegak', short: 'Menegak', dimLabel: 'L' },
  inclined_up:   { name: 'Plat Senget (Hadap Atas)', short: 'Senget Atas', dimLabel: 'L' },
  inclined_down: { name: 'Plat Senget (Hadap Bawah)', short: 'Senget Bawah', dimLabel: 'L' },
  horiz_up:      { name: 'Plat Mendatar (Hadap Atas)', short: 'Mendatar Atas', dimLabel: 'L_c' },
  horiz_down:    { name: 'Plat Mendatar (Hadap Bawah)', short: 'Mendatar Bawah', dimLabel: 'L_c' },
  cylinder:      { name: 'Silinder Mendatar (Paip)', short: 'Silinder', dimLabel: 'D' }
};

function getFluidProps(fluid, Tf_C) {
  const Tf_K = Tf_C + 273.15;
  const t = Math.max(0, Math.min(150, Tf_C));

  if (fluid === 'air') {
    const nu = (13.3 + 0.095 * t) * 1e-6;
    const k = 0.0241 + 0.000075 * t;
    const Pr = 0.715 - 0.0002 * t;
    const beta = 1 / Tf_K;
    return { nu, k, Pr, beta, name: 'Udara', isGas: true };
  }
  if (fluid === 'water') {
    const nu = (1.52 - 0.011 * Math.min(t, 95)) * 1e-6;
    const k = 0.569 + 0.0014 * Math.min(t, 95);
    const Pr = Math.max(1.75, 11.2 - 0.11 * Math.min(t, 95));
    const beta = (0.15 + 0.0065 * Math.min(t, 95)) * 1e-3;
    return { nu: Math.max(0.29e-6, nu), k, Pr, beta, name: 'Air', isGas: false };
  }
  const nu = Math.max(15e-6, (450 - 3.2 * Math.min(t, 120)) * 1e-6);
  const k = 0.145 - 0.0001 * t;
  const Pr = Math.max(150, 4500 - 35 * Math.min(t, 120));
  const beta = 0.70e-3;
  return { nu, k, Pr, beta, name: 'Minyak Enjin', isGas: false };
}

export function calculateNaturalConvection({ geometry, fluid, Ts, Tinf, L, tilt = 30 }) {
  const dT = Ts - Tinf;
  const absDT = Math.abs(dT);
  const Tf = (Ts + Tinf) / 2;
  const props = getFluidProps(fluid, Tf);
  const blRatio = Math.max(0.18, Math.min(1.12, Math.pow(props.Pr, -1 / 3)));

  const isInclined = geometry === 'inclined_up' || geometry === 'inclined_down';
  const tiltRad = (tilt * Math.PI) / 180;
  const gEff = isInclined ? G * Math.cos(tiltRad) : G;

  if (absDT < 0.1) {
    return {
      Tf, props, dT: 0, Gr: 0, Ra: 0, Nu: 0, h: 0, Q: 0, uMax: 0, blRatio, gEff, tilt,
      regime: 'Tiada Aliran',
      correlation: 'ΔT = 0 (Tiada Apungan)',
      formulaText: 'Nu = 0 (Tiada perbezaan suhu)',
      isTurbulent: false,
      isTrapped: false,
      isSeparating: false,
      outOfRange: false,
      diagnosis: {
        level: 'neutral',
        text: 'Tiada perbezaan suhu (T_s = T_∞). Daya apungan adalah sifar, maka tiada aliran olakan semula jadi terhasil.'
      }
    };
  }

  const Gr = (gEff * props.beta * absDT * Math.pow(L, 3)) / Math.pow(props.nu, 2);
  const Ra = Gr * props.Pr;

  let Nu = 0;
  let correlation = '';
  let formulaText = '';
  let isTurbulent = false;
  let isTrapped = false;
  let isSeparating = false;
  let outOfRange = false;

  if (geometry === 'vertical' || isInclined) {
    const term = Math.pow(1 + Math.pow(0.492 / props.Pr, 9 / 16), 8 / 27);
    Nu = Math.pow(0.825 + (0.387 * Math.pow(Ra, 1 / 6)) / term, 2);
    isTurbulent = Ra >= 1e9;

    if (geometry === 'vertical') {
      correlation = 'Churchill & Chu (Plat Menegak)';
      formulaText = 'Nū_L = [ 0.825 + 0.387 · Ra_L^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27) ]²';
    } else {
      correlation = `Churchill & Chu (Plat Senget: g·cos ${tilt}°)`;
      formulaText = `Nū_L = [ 0.825 + 0.387 · Ra_L^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27) ]²  dengan g_eff = g·cos(${tilt}°)`;
      // Kes pemisahan lapisan sempadan: panas menghadap atas ATAU sejuk menghadap bawah
      const pullsAway = (geometry === 'inclined_up' && dT > 0) || (geometry === 'inclined_down' && dT < 0);
      isSeparating = pullsAway && tilt >= 40;
      outOfRange = tilt > 60;
    }
  } else if (geometry === 'cylinder') {
    const term = Math.pow(1 + Math.pow(0.559 / props.Pr, 9 / 16), 8 / 27);
    Nu = Math.pow(0.60 + (0.387 * Math.pow(Ra, 1 / 6)) / term, 2);
    correlation = 'Churchill & Chu (Silinder)';
    formulaText = 'Nū_D = [ 0.60 + 0.387 · Ra_D^(1/6) / (1 + (0.559/Pr)^(9/16))^(8/27) ]²';
    isTurbulent = Ra >= 1e9;
  } else {
    const isFreeFlow = (geometry === 'horiz_up' && dT > 0) || (geometry === 'horiz_down' && dT < 0);
    if (isFreeFlow) {
      if (Ra < 1e7) {
        Nu = 0.54 * Math.pow(Ra, 0.25);
        correlation = 'McAdams: 0.54 Ra^(1/4)';
        formulaText = 'Nū_L = 0.54 · Ra_L^(1/4)  (Aliran Bebas Laminar, Ra < 10⁷)';
      } else {
        Nu = 0.15 * Math.pow(Ra, 1 / 3);
        correlation = 'McAdams: 0.15 Ra^(1/3)';
        formulaText = 'Nū_L = 0.15 · Ra_L^(1/3)  (Aliran Bebas Turbulen, Ra ≥ 10⁷)';
        isTurbulent = true;
      }
    } else {
      Nu = 0.27 * Math.pow(Ra, 0.25);
      correlation = 'McAdams (Terperangkap): 0.27 Ra^(1/4)';
      formulaText = 'Nū_L = 0.27 · Ra_L^(1/4)  (Aliran Terhalang / Stratifikasi)';
      isTrapped = true;
    }
  }

  const h = (Nu * props.k) / L;
  const areaPerMeter = geometry === 'cylinder' ? Math.PI * L : L;
  const Q = h * areaPerMeter * dT;

  const uChar = Math.sqrt(gEff * props.beta * absDT * L);
  const regimeFactor = isTrapped ? 0.08 : (isTurbulent ? 0.34 : 0.26);
  const uMax = (uChar * regimeFactor) / (0.65 + 0.35 * Math.pow(props.Pr, 0.25));

  let regime = isTurbulent ? 'Turbulen' : 'Laminar';
  if (isTrapped) regime = 'Stratifikasi (Lemah)';
  if (outOfRange) regime = 'Melebihi Had θ > 60°';

  let diagnosis = { level: 'good', text: '' };
  if (outOfRange) {
    diagnosis = {
      level: 'warn',
      text: `Amaran Had Sah (θ = ${tilt}° > 60°)! Korelasi g·cos(θ) hanya sah bagi 0° ≤ θ ≤ 60°. Pada sudut terlalu landai, aliran menghampiri kelakuan plat mendatar (${isSeparating ? 'kepulan 3D / pemisahan aliran' : 'stratifikasi'}).`
    };
  } else if (isInclined) {
    const pullsAway = (geometry === 'inclined_up' && dT > 0) || (geometry === 'inclined_down' && dT < 0);
    diagnosis = {
      level: isSeparating ? 'warn' : (isTurbulent ? 'turbulent' : 'good'),
      text: pullsAway
        ? `Komponen g·cos(${tilt}°) = ${gEff.toFixed(2)} m/s² memacu aliran selari plat, manakala g·sin(${tilt}°) menarik bendalir menjauhi plat${isSeparating ? ' (mula mencetuskan pemisahan lapisan sempadan)' : ''}.`
        : `Komponen g·cos(${tilt}°) = ${gEff.toFixed(2)} m/s² memacu aliran selari plat, manakala g·sin(${tilt}°) menekan bendalir rapat ke dinding — lapisan sempadan kekal stabil dan melekat!`
    };
  } else if (isTrapped) {
    diagnosis = {
      level: 'warn',
      text: `Aliran terhalang! Bendalir ${dT > 0 ? 'panas terperangkap di bawah' : 'sejuk terperangkap di atas'} plat, menyebabkan pemindahan haba (h̄ = ${h.toFixed(1)} W/m²K) sangat rendah.`
    };
  } else if (isTurbulent) {
    diagnosis = {
      level: 'turbulent',
      text: `Rejim Turbulen (Ra tinggi). Pusaran rawak meningkatkan pencampuran bendalir dan melonjakkan kadar pemindahan haba secara ketara.`
    };
  } else {
    diagnosis = {
      level: 'good',
      text: `Rejim Laminar stabil. Bendalir ${dT > 0 ? 'panas naik' : 'sejuk turun'} secara teratur membentuk lapisan sempadan yang jelas di sepanjang permukaan.`
    };
  }

  return {
    Tf, props, dT, Gr, Ra, Nu, h, Q, uMax, blRatio, areaPerMeter, gEff, tilt,
    regime, correlation, formulaText, isTurbulent, isTrapped, isSeparating, outOfRange, diagnosis
  };
}
