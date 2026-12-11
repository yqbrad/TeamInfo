'use client';

import { useEffect, useRef } from 'react';
import {
  createSeededRng,
  createSpaceScene,
  stepSpaceScene,
  type AlienUfo,
  type FloatingAstronaut,
  type GreatComet,
  type MiniAsteroid,
  type OrbitalSatellite,
  type ShootingStar,
  type SpaceSceneState,
} from '@/lib/space-scene';

function drawMoon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  const isCompact = width < 640;
  const r = isCompact ? 26 : 38;
  const mx = width * (isCompact ? 0.84 : 0.885);
  const my = height * (isCompact ? 0.56 : 0.43) + Math.sin(t * 0.35) * 3.5;

  ctx.save();
  ctx.translate(mx, my);

  // Outer atmospheric silver-gold halo
  const halo = ctx.createRadialGradient(0, 0, r * 0.75, 0, 0, r * 3.1);
  halo.addColorStop(0, 'rgba(226, 238, 255, 0.22)');
  halo.addColorStop(0.35, 'rgba(186, 214, 255, 0.09)');
  halo.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 3.1, 0, Math.PI * 2);
  ctx.fill();

  // Clip to lunar disc for crisp craters & terminator shadow
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // Illuminated lunar surface gradient
  const surf = ctx.createRadialGradient(-r * 0.32, -r * 0.28, r * 0.1, 0, 0, r * 1.15);
  surf.addColorStop(0, '#f8fafc');
  surf.addColorStop(0.55, '#dbe4f0');
  surf.addColorStop(0.85, '#94a3b8');
  surf.addColorStop(1, '#475569');
  ctx.fillStyle = surf;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Lunar maria (soft dark volcanic seas)
  const maria = [
    { x: -0.22, y: -0.18, rx: 0.32, ry: 0.22, rot: -0.35, a: 0.18 },
    { x: 0.12, y: 0.14, rx: 0.28, ry: 0.2, rot: 0.4, a: 0.16 },
    { x: -0.34, y: 0.26, rx: 0.22, ry: 0.16, rot: 0.2, a: 0.14 },
  ];
  for (const m of maria) {
    ctx.save();
    ctx.translate(m.x * r, m.y * r);
    ctx.rotate(m.rot);
    ctx.fillStyle = `rgba(71, 85, 105, ${m.a})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, m.rx * r, m.ry * r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp small lunar craters with subtle rim highlights
  const craters = [
    { x: -0.38, y: -0.05, cr: 0.12 },
    { x: -0.1, y: -0.44, cr: 0.09 },
    { x: 0.06, y: -0.14, cr: 0.075 },
    { x: -0.24, y: 0.38, cr: 0.085 },
    { x: -0.46, y: -0.35, cr: 0.065 },
    { x: 0.22, y: -0.38, cr: 0.06 },
  ];
  for (const c of craters) {
    const cx = c.x * r;
    const cy = c.y * r;
    const cr = c.cr * r;
    ctx.fillStyle = 'rgba(71, 85, 105, 0.26)';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx - cr * 0.12, cy - cr * 0.12, cr * 0.92, Math.PI * 0.75, Math.PI * 1.75);
    ctx.stroke();
  }

  // Waxing gibbous / crescent night-side shadow along lower-right limb
  const shadow = ctx.createRadialGradient(r * 0.72, r * 0.24, r * 0.15, r * 0.56, r * 0.16, r * 1.15);
  shadow.addColorStop(0, 'rgba(3, 7, 18, 0.82)');
  shadow.addColorStop(0.58, 'rgba(3, 7, 18, 0.38)');
  shadow.addColorStop(1, 'rgba(3, 7, 18, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.restore();

  // Delicate sunlit rim on upper-left edge
  ctx.save();
  ctx.translate(mx, my);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.78, Math.PI * 1.62);
  ctx.stroke();
  ctx.restore();
}

function drawRingedPlanet(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  const isCompact = width < 640;
  const px = width * (isCompact ? 0.16 : 0.115);
  const py = height * 0.73 + Math.sin(t * 0.28 + 1.4) * 3;
  const r = isCompact ? 19 : 27;
  const tilt = -0.34;

  ctx.save();
  ctx.translate(px, py);

  // Subtle ambient warm-amber halo
  const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.5);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0.12)');
  glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.05)');
  glow.addColorStop(1, 'rgba(2, 4, 12, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Back half of planetary rings (drawn behind sphere)
  ctx.save();
  ctx.rotate(tilt);
  const rings = [
    { rx: r * 2.25, ry: r * 0.56, color: 'rgba(253, 230, 138, 0.34)', lw: isCompact ? 3.2 : 4.6 },
    { rx: r * 1.92, ry: r * 0.47, color: 'rgba(186, 230, 253, 0.28)', lw: isCompact ? 2.2 : 3.1 },
    { rx: r * 1.62, ry: r * 0.39, color: 'rgba(248, 250, 252, 0.18)', lw: 1.4 },
  ];
  for (const ring of rings) {
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.lw;
    ctx.beginPath();
    ctx.ellipse(0, 0, ring.rx, ring.ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Planet body clipped to circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const bodyGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.32, r * 0.08, 0, 0, r * 1.25);
  bodyGrad.addColorStop(0, '#fde68a');
  bodyGrad.addColorStop(0.45, '#d97706');
  bodyGrad.addColorStop(0.78, '#78350f');
  bodyGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Atmospheric bands tilted with planet
  ctx.rotate(tilt);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.16)';
  ctx.fillRect(-r * 1.2, -r * 0.44, r * 2.4, r * 0.2);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.28)';
  ctx.fillRect(-r * 1.2, -r * 0.1, r * 2.4, r * 0.22);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
  ctx.fillRect(-r * 1.2, r * 0.26, r * 2.4, r * 0.18);

  // Night terminator shadow
  ctx.rotate(-tilt);
  const night = ctx.createLinearGradient(-r, -r * 0.4, r, r * 0.65);
  night.addColorStop(0, 'rgba(2, 6, 23, 0)');
  night.addColorStop(0.55, 'rgba(2, 6, 23, 0.18)');
  night.addColorStop(1, 'rgba(2, 6, 23, 0.72)');
  ctx.fillStyle = night;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Front half of planetary rings (drawn in front of sphere)
  ctx.save();
  ctx.rotate(tilt);
  for (const ring of rings) {
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.lw;
    ctx.beginPath();
    ctx.ellipse(0, 0, ring.rx, ring.ry, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();

  // Tiny moon orbiting the ringed planet
  const orbitAngle = t * 0.42 + 0.8;
  const moonX = Math.cos(orbitAngle) * r * 2.75;
  const moonY = Math.sin(orbitAngle) * r * 0.85;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.beginPath();
  ctx.arc(moonX, moonY, isCompact ? 2.1 : 2.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawDistantPlanet(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  const px = width * 0.28;
  const py = height * 0.42 + Math.cos(t * 0.24) * 2.5;
  const r = width < 640 ? 8 : 11;

  ctx.save();
  ctx.translate(px, py);

  const aura = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.3);
  aura.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
  aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  body.addColorStop(0, '#bae6fd');
  body.addColorStop(0.55, '#0284c7');
  body.addColorStop(1, '#0f172a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGreatComet(
  ctx: CanvasRenderingContext2D,
  comet: GreatComet,
  t: number
) {
  const angle = Math.atan2(comet.vy, comet.vx);
  const s = comet.scale;

  ctx.save();
  ctx.translate(comet.x, comet.y);
  ctx.rotate(angle);
  ctx.scale(s, s);

  // Straight pale-cyan ion tail extending behind motion vector (-X)
  const ionLen = 96 + Math.sin(t * 1.4) * 6;
  const ionGrad = ctx.createLinearGradient(0, 0, -ionLen, -6);
  ionGrad.addColorStop(0, 'rgba(186, 230, 253, 0.55)');
  ionGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.2)');
  ionGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = ionGrad;
  ctx.beginPath();
  ctx.moveTo(0, -2.5);
  ctx.lineTo(-ionLen, -11);
  ctx.lineTo(-ionLen * 0.92, 1);
  ctx.lineTo(0, 2.5);
  ctx.closePath();
  ctx.fill();

  // Slightly curved warm dust tail
  const dustLen = 78;
  const dustGrad = ctx.createLinearGradient(0, 0, -dustLen, 14);
  dustGrad.addColorStop(0, 'rgba(254, 243, 199, 0.42)');
  dustGrad.addColorStop(0.55, 'rgba(253, 224, 71, 0.12)');
  dustGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = dustGrad;
  ctx.beginPath();
  ctx.moveTo(0, -1.8);
  ctx.quadraticCurveTo(-dustLen * 0.45, 2, -dustLen, 16);
  ctx.lineTo(-dustLen * 0.85, 24);
  ctx.quadraticCurveTo(-dustLen * 0.4, 9, 0, 2.8);
  ctx.closePath();
  ctx.fill();

  // Glowing icy coma
  const coma = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 12);
  coma.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  coma.addColorStop(0.35, 'rgba(186, 230, 253, 0.65)');
  coma.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = coma;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawShootingStar(ctx: CanvasRenderingContext2D, m: ShootingStar) {
  if (!m.active) return;
  const progress = Math.min(1, Math.max(0, m.life / m.maxLife));
  // Smooth fade-in then graceful fade-out
  const alpha = Math.sin(progress * Math.PI);
  if (alpha <= 0.02) return;

  const speed = Math.hypot(m.vx, m.vy) || 1;
  const dx = m.vx / speed;
  const dy = m.vy / speed;
  const tailX = m.x - dx * m.length;
  const tailY = m.y - dy * m.length;

  ctx.save();
  const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
  grad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`);
  grad.addColorStop(0.22, `rgba(${m.tint}, ${(0.72 * alpha).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${m.tint}, 0)`);

  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(m.x, m.y);
  ctx.lineTo(tailX, tailY);
  ctx.stroke();

  // Bright starlight head flash
  const headGlow = ctx.createRadialGradient(m.x, m.y, 0.4, m.x, m.y, 7);
  headGlow.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`);
  headGlow.addColorStop(0.45, `rgba(${m.tint}, ${(0.45 * alpha).toFixed(3)})`);
  headGlow.addColorStop(1, `rgba(${m.tint}, 0)`);
  ctx.fillStyle = headGlow;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSatellite(ctx: CanvasRenderingContext2D, sat: OrbitalSatellite) {
  ctx.save();
  ctx.translate(sat.x, sat.y);
  ctx.rotate(sat.angle);
  ctx.scale(sat.scale, sat.scale);

  // Subtle solar-panel truss bar
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();

  // Left & Right solar panel wings with photovoltaic grid
  const wings = [-27, 9];
  for (const wx of wings) {
    const panelGrad = ctx.createLinearGradient(wx, -6, wx + 18, 6);
    panelGrad.addColorStop(0, 'rgba(30, 64, 175, 0.88)');
    panelGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.72)');
    panelGrad.addColorStop(1, 'rgba(29, 78, 216, 0.88)');
    ctx.fillStyle = panelGrad;
    ctx.fillRect(wx, -6.5, 18, 13);

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(wx, -6.5, 18, 13);

    // Cell grid lines
    ctx.beginPath();
    ctx.moveTo(wx + 6, -6.5);
    ctx.lineTo(wx + 6, 6.5);
    ctx.moveTo(wx + 12, -6.5);
    ctx.lineTo(wx + 12, 6.5);
    ctx.moveTo(wx, 0);
    ctx.lineTo(wx + 18, 0);
    ctx.stroke();
  }

  // Central gold thermal-foil satellite bus
  const bodyGrad = ctx.createLinearGradient(-6, -5, 6, 5);
  bodyGrad.addColorStop(0, '#fde68a');
  bodyGrad.addColorStop(0.5, '#d97706');
  bodyGrad.addColorStop(1, '#92400e');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-6, -5, 12, 10, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Parabolic communication dish on bottom
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.lineTo(0, 8.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 11.5, 4.5, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Top telemetry antenna + softly blinking beacon
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -10.5);
  ctx.stroke();

  const blink = 0.35 + 0.65 * Math.max(0, Math.sin(sat.blinkPhase));
  const beaconGlow = ctx.createRadialGradient(0, -11, 0.4, 0, -11, 6);
  beaconGlow.addColorStop(0, `rgba(52, 211, 153, ${blink.toFixed(3)})`);
  beaconGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = beaconGlow;
  ctx.beginPath();
  ctx.arc(0, -11, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(167, 243, 208, ${Math.min(1, blink + 0.25).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, -11, 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAlienUfo(ctx: CanvasRenderingContext2D, ufo: AlienUfo, t: number) {
  ctx.save();
  ctx.translate(ufo.x, ufo.y);
  // Subtle playful tilt while cruising
  ctx.rotate(Math.sin(ufo.phase * 0.7) * 0.08);
  ctx.scale(ufo.scale, ufo.scale);

  // Subtle pulsing translucent tractor beam underneath
  const beamStrength = Math.max(0, Math.sin(ufo.beamPhase)) * 0.24;
  if (beamStrength > 0.02) {
    const beamGrad = ctx.createLinearGradient(0, 5, 0, 56);
    beamGrad.addColorStop(0, `rgba(56, 189, 248, ${beamStrength.toFixed(3)})`);
    beamGrad.addColorStop(0.6, `rgba(52, 211, 153, ${(beamStrength * 0.45).toFixed(3)})`);
    beamGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.lineTo(7, 5);
    ctx.lineTo(22, 56);
    ctx.lineTo(-22, 56);
    ctx.closePath();
    ctx.fill();
  }

  // Soft under-glow beneath saucer
  const underGlow = ctx.createRadialGradient(0, 6, 2, 0, 6, 22);
  underGlow.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
  underGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = underGlow;
  ctx.beginPath();
  ctx.arc(0, 6, 22, 0, Math.PI * 2);
  ctx.fill();

  // Glass cockpit dome back
  const domeGrad = ctx.createRadialGradient(-3, -10, 1, 0, -6, 13);
  domeGrad.addColorStop(0, 'rgba(186, 230, 253, 0.55)');
  domeGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.24)');
  domeGrad.addColorStop(1, 'rgba(14, 116, 144, 0.35)');
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.arc(0, -3.5, 11.5, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  // Cute little green alien inside the dome!
  // Little alien antennae
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-2.5, -11);
  ctx.lineTo(-4.5, -14.5);
  ctx.moveTo(2.5, -11);
  ctx.lineTo(4.5, -14.5);
  ctx.stroke();
  ctx.fillStyle = '#a7f3d0';
  ctx.beginPath();
  ctx.arc(-4.6, -14.7, 1.1, 0, Math.PI * 2);
  ctx.arc(4.6, -14.7, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Alien head & shoulders
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.ellipse(0, -8.2, 4.4, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.ellipse(0, -3.5, 5.2, 2.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Big cute dark alien eyes with tiny starlight glint
  ctx.fillStyle = '#020617';
  ctx.beginPath();
  ctx.ellipse(-1.8, -8.2, 1.35, 1.8, -0.22, 0, Math.PI * 2);
  ctx.ellipse(1.8, -8.2, 1.35, 1.8, 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-2.1, -8.8, 0.45, 0, Math.PI * 2);
  ctx.arc(1.5, -8.8, 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Glass dome specular highlight over alien
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -3.5, 11.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-1, -4, 8.8, Math.PI * 1.15, Math.PI * 1.48);
  ctx.stroke();

  // Sleek metallic saucer hull
  const hullGrad = ctx.createLinearGradient(0, -4, 0, 7);
  hullGrad.addColorStop(0, '#cbd5e1');
  hullGrad.addColorStop(0.45, '#64748b');
  hullGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0.8, 22, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Bottom saucer keel
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(0, 4.4, 11, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated cycling rim porthole lights
  const lightXs = [-15, -7.5, 0, 7.5, 15];
  const lightColors = ['#38bdf8', '#34d399', '#fbbf24', '#38bdf8', '#34d399'];
  for (let i = 0; i < lightXs.length; i++) {
    const pulse = 0.45 + 0.55 * Math.sin(t * 4.2 + i * 1.15);
    ctx.fillStyle = lightColors[i];
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.arc(lightXs[i], 1.2, 1.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

function drawFloatingAstronaut(
  ctx: CanvasRenderingContext2D,
  astro: FloatingAstronaut,
  t: number
) {
  ctx.save();
  ctx.translate(astro.x, astro.y);
  ctx.rotate(Math.sin(astro.rotPhase) * 0.22 - 0.14);
  ctx.scale(astro.scale, astro.scale);

  // Subtle wavy tether cord trailing behind backpack
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.bezierCurveTo(
    -18,
    6 + Math.sin(t * 1.3) * 4,
    -24,
    -5 + Math.cos(t * 1.1) * 4,
    -35,
    4 + Math.sin(t * 0.9) * 5
  );
  ctx.stroke();

  // Life-support backpack
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.roundRect(-9.5, -5.5, 5.5, 12, 2);
  ctx.fill();

  // Floating legs
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2.5, 6.5);
  ctx.lineTo(-4.5, 13.5);
  ctx.moveTo(2.5, 6.5);
  ctx.lineTo(5.5, 12.5);
  ctx.stroke();

  // Torso spacesuit
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.roundRect(-5.2, -4.5, 10.4, 12, 3.5);
  ctx.fill();

  // Chest control module accent
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-2.5, -1.2, 5, 2.5);

  // Waving arms
  const armWave = Math.sin(t * 1.9) * 2.2;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  ctx.moveTo(-4.5, -2.5);
  ctx.lineTo(-10, -6.5 + armWave * 0.4);
  ctx.moveTo(4.5, -2.5);
  ctx.lineTo(10.5, -7.5 - armWave);
  ctx.stroke();

  // Helmet shell
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(0.5, -9.5, 5.8, 0, Math.PI * 2);
  ctx.fill();

  // Gold reflective helmet visor
  const visorGrad = ctx.createLinearGradient(-2, -12, 5, -7);
  visorGrad.addColorStop(0, '#fef08a');
  visorGrad.addColorStop(0.5, '#f59e0b');
  visorGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.ellipse(1.6, -9.5, 3.9, 3.2, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Visor glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(0.4, -10.8, 1.3, 0.65, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAsteroid(ctx: CanvasRenderingContext2D, a: MiniAsteroid) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rotation);

  ctx.fillStyle = `rgba(100, 116, 139, ${a.alpha.toFixed(3)})`;
  ctx.strokeStyle = `rgba(148, 163, 184, ${(a.alpha * 0.75).toFixed(3)})`;
  ctx.lineWidth = 0.8;

  ctx.beginPath();
  const n = a.vertices.length;
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2;
    const rad = a.radius * a.vertices[i];
    const vx = Math.cos(theta) * rad;
    const vy = Math.sin(theta) * rad;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawConstellation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  // Subtle Cassiopeia-inspired constellation in the lower-mid open sky
  const pts = [
    { x: width * 0.42, y: height * 0.84 },
    { x: width * 0.46, y: height * 0.88 },
    { x: width * 0.50, y: height * 0.83 },
    { x: width * 0.545, y: height * 0.875 },
    { x: width * 0.585, y: height * 0.82 },
  ];

  const shimmer = 0.14 + 0.06 * Math.sin(t * 0.7);
  ctx.save();
  ctx.strokeStyle = `rgba(148, 163, 184, ${shimmer.toFixed(3)})`;
  ctx.lineWidth = 0.75;
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const glow = 0.55 + 0.35 * Math.sin(t * 1.2 + i * 0.9);
    ctx.fillStyle = `rgba(224, 242, 254, ${glow.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function createNebulaLayer(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  const ow = 360;
  const oh = Math.max(200, Math.round((height / Math.max(1, width)) * ow));
  off.width = ow;
  off.height = oh;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const clouds = [
    {
      cx: ow * 0.22,
      cy: oh * 0.66,
      r: Math.max(ow, oh) * 0.4,
      c0: 'rgba(30, 58, 138, 0.16)',
      c1: 'rgba(15, 23, 62, 0.06)',
    },
    {
      cx: ow * 0.78,
      cy: oh * 0.56,
      r: Math.max(ow, oh) * 0.36,
      c0: 'rgba(14, 116, 144, 0.12)',
      c1: 'rgba(30, 41, 82, 0.05)',
    },
    {
      cx: ow * 0.52,
      cy: oh * 0.82,
      r: Math.max(ow, oh) * 0.32,
      c0: 'rgba(91, 33, 182, 0.09)',
      c1: 'rgba(49, 46, 129, 0.035)',
    },
  ];

  for (const c of clouds) {
    const g = octx.createRadialGradient(c.cx, c.cy, 4, c.cx, c.cy, c.r);
    g.addColorStop(0, c.c0);
    g.addColorStop(0.55, c.c1);
    g.addColorStop(1, 'rgba(2, 4, 12, 0)');
    octx.fillStyle = g;
    octx.fillRect(0, 0, ow, oh);
  }
  return off;
}

function renderSpaceScene(
  ctx: CanvasRenderingContext2D,
  scene: SpaceSceneState,
  prefersReduced: boolean,
  nebulaLayer: HTMLCanvasElement | null
) {
  const { width, height, time: t } = scene;
  ctx.clearRect(0, 0, width, height);

  // 1. Soft breathing cosmic nebula clouds (blitted from lightweight offscreen cache)
  if (nebulaLayer) {
    const driftX = Math.sin(t * 0.08) * 18;
    const driftY = Math.cos(t * 0.06) * 10;
    ctx.drawImage(nebulaLayer, driftX - 20, driftY - 12, width + 40, height + 24);
  }

  // 2. Faint background constellation
  drawConstellation(ctx, width, height, t);

  // 3. Drifting & twinkling multi-layer stars
  for (let i = 0; i < scene.stars.length; i++) {
    const s = scene.stars[i];
    const twinkle = prefersReduced
      ? 0.9
      : 0.45 + 0.55 * Math.sin(t * s.twinkleSpeed + s.phase);
    const alpha = Math.min(1, Math.max(0.08, s.baseAlpha * twinkle));

    if (s.radius > 1.75 && alpha > 0.55) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 2.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${s.tint}, ${(alpha * 0.16).toFixed(3)})`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${s.tint}, ${alpha.toFixed(3)})`;
    ctx.fill();

    if (s.hasCross && alpha > 0.5) {
      const arm = s.radius * 3.2;
      ctx.strokeStyle = `rgba(${s.tint}, ${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(s.x - arm, s.y);
      ctx.lineTo(s.x + arm, s.y);
      ctx.moveTo(s.x, s.y - arm);
      ctx.lineTo(s.x, s.y + arm);
      ctx.stroke();
    }
  }

  // 4. Distant celestial bodies: distant ice planet, ringed planet, cratered moon
  drawDistantPlanet(ctx, width, height, t);
  drawRingedPlanet(ctx, width, height, t);
  drawMoon(ctx, width, height, t);

  // 5. Slow great comet + fast periodic shooting stars
  drawGreatComet(ctx, scene.comet, t);
  for (let i = 0; i < scene.shootingStars.length; i++) {
    drawShootingStar(ctx, scene.shootingStars[i]);
  }

  // 6. Tumbling mini asteroids
  for (let i = 0; i < scene.asteroids.length; i++) {
    drawAsteroid(ctx, scene.asteroids[i]);
  }

  // 7. Orbital satellite, playful alien UFO, and floating astronaut
  drawSatellite(ctx, scene.satellite);
  drawAlienUfo(ctx, scene.ufo, t);
  drawFloatingAstronaut(ctx, scene.astronaut, t);
}

export default function StarryNightCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rng = createSeededRng(8421);
    let scene: SpaceSceneState = createSpaceScene(
      window.innerWidth,
      window.innerHeight
    );
    let nebulaLayer: HTMLCanvasElement | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = createSpaceScene(width, height);
      nebulaLayer = createNebulaLayer(width, height);
      if (prefersReduced) {
        renderSpaceScene(ctx, scene, true, nebulaLayer);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastFrameTime = 0;

    const animate = (timestamp: number) => {
      rafId = window.requestAnimationFrame(animate);
      if (document.hidden) {
        lastFrameTime = timestamp;
        return;
      }
      if (lastFrameTime === 0) {
        lastFrameTime = timestamp;
        renderSpaceScene(ctx, scene, false, nebulaLayer);
        return;
      }

      const elapsedMs = timestamp - lastFrameTime;
      // Smooth ~30 FPS cap for fluid motion with minimal CPU load
      if (elapsedMs < 33) return;

      lastFrameTime = timestamp;
      const dtSeconds = Math.min(elapsedMs * 0.001, 0.06);
      stepSpaceScene(scene, dtSeconds, rng);
      renderSpaceScene(ctx, scene, false, nebulaLayer);
    };

    if (prefersReduced) {
      renderSpaceScene(ctx, scene, true, nebulaLayer);
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Deep obsidian midnight atmospheric gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 50% at 18% 0%, rgba(15, 28, 68, 0.26) 0%, transparent 62%), radial-gradient(ellipse 60% 42% at 86% 12%, rgba(8, 51, 68, 0.16) 0%, transparent 58%), linear-gradient(180deg, #010206 0%, #03050d 52%, #050814 100%)',
        }}
      />
      <canvas
        ref={canvasRef}
        data-testid="starry-night-canvas"
        className="absolute inset-0 block"
      />
    </div>
  );
}
