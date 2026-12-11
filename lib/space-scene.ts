export interface DriftingStar {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  twinkleSpeed: number;
  vx: number; // px per second
  vy: number; // px per second
  depth: number; // 0.35 (far) to 1.0 (near)
  tint: string;
  hasCross: boolean;
}

export interface ShootingStar {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  tint: string;
  cooldown: number;
}

export interface OrbitalSatellite {
  x: number;
  y: number;
  baseY: number;
  speed: number;
  waveAmp: number;
  waveFreq: number;
  angle: number;
  blinkPhase: number;
  scale: number;
}

export interface AlienUfo {
  x: number;
  y: number;
  baseY: number;
  vx: number;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  beamPhase: number;
  scale: number;
}

export interface FloatingAstronaut {
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  driftRadiusX: number;
  driftRadiusY: number;
  phase: number;
  rotPhase: number;
  scale: number;
}

export interface GreatComet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
}

export interface MiniAsteroid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  rotSpeed: number;
  vertices: number[];
  alpha: number;
}

export interface SpaceSceneState {
  width: number;
  height: number;
  time: number;
  stars: DriftingStar[];
  shootingStars: ShootingStar[];
  satellite: OrbitalSatellite;
  ufo: AlienUfo;
  astronaut: FloatingAstronaut;
  comet: GreatComet;
  asteroids: MiniAsteroid[];
}

export const STAR_TINTS = [
  '248, 250, 252', // crisp starlight white
  '224, 242, 254', // pale ice sky
  '254, 243, 199', // warm moonlight gold
  '199, 210, 254', // soft celestial blue
  '252, 231, 243', // delicate nebula rose
] as const;

const METEOR_TINTS = [
  '224, 242, 254',
  '254, 249, 195',
  '186, 230, 253',
] as const;

export function createSeededRng(initialSeed = 4219): () => number {
  let seed = initialSeed % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function wrapCoord(value: number, max: number, margin = 0): number {
  if (max <= 0) return 0;
  const span = max + margin * 2;
  if (value > max + margin) {
    return ((value + margin) % span) - margin;
  }
  if (value < -margin) {
    return max + margin - ((-margin - value) % span);
  }
  return value;
}

export function createSpaceScene(
  width: number,
  height: number,
  seed = 4219
): SpaceSceneState {
  const safeW = Math.max(320, width);
  const safeH = Math.max(320, height);
  const rand = createSeededRng(seed);

  const starCount = Math.min(230, Math.max(115, Math.floor((safeW * safeH) / 6800)));
  const stars: DriftingStar[] = [];

  for (let i = 0; i < starCount; i++) {
    const r = rand();
    const depth = r > 0.88 ? 0.85 + rand() * 0.25 : r > 0.45 ? 0.55 + rand() * 0.3 : 0.25 + rand() * 0.3;
    const isBright = r > 0.87;
    // Gentle celestial drift toward upper-right / right with slight variance per star
    const baseSpeed = 4.5 + depth * 11.5;
    const angle = -0.18 + (rand() - 0.5) * 0.24;

    stars.push({
      x: rand() * safeW,
      y: rand() * safeH,
      radius: isBright ? 1.4 + rand() * 1.05 : 0.5 + rand() * 0.95,
      baseAlpha: isBright ? 0.68 + rand() * 0.3 : 0.22 + rand() * 0.46,
      phase: rand() * Math.PI * 2,
      twinkleSpeed: 0.6 + rand() * 1.8,
      vx: Math.cos(angle) * baseSpeed,
      vy: Math.sin(angle) * baseSpeed,
      depth,
      tint: STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)],
      hasCross: r > 0.945,
    });
  }

  // Two shooting star slots: one spawns very quickly so the sky feels alive right away
  const shootingStars: ShootingStar[] = [
    {
      active: true,
      x: safeW * 0.72,
      y: safeH * 0.36,
      vx: -310,
      vy: 145,
      length: 125,
      life: 0.26,
      maxLife: 1.2,
      tint: METEOR_TINTS[0],
      cooldown: 0,
    },
    {
      active: false,
      x: 0,
      y: 0,
      vx: -280,
      vy: 135,
      length: 110,
      life: 0,
      maxLife: 1.1,
      tint: METEOR_TINTS[1],
      cooldown: 3.2,
    },
  ];

  // Orbital satellite cruising smoothly across the mid-lower open sky
  const satBaseY = safeH * 0.63;
  const satellite: OrbitalSatellite = {
    x: safeW * 0.24,
    y: satBaseY,
    baseY: satBaseY,
    speed: 22, // gentle orbital glide px/sec
    waveAmp: Math.min(26, safeH * 0.032),
    waveFreq: 0.0028,
    angle: -0.18,
    blinkPhase: 0,
    scale: safeW < 640 ? 0.78 : 1,
  };

  // Playful miniature UFO with alien peering out of the glass dome
  const ufoBaseY = safeH * 0.76;
  const ufo: AlienUfo = {
    x: safeW * 0.62,
    y: ufoBaseY,
    baseY: ufoBaseY,
    vx: -17, // drifts gently left across the open lower sky
    bobAmp: 12,
    bobSpeed: 1.45,
    phase: 0.7,
    beamPhase: 0.4,
    scale: safeW < 640 ? 0.8 : 1,
  };

  // Cute tiny astronaut floating weightlessly in the lower-right open space
  const astroAnchorX = safeW * 0.85;
  const astroAnchorY = safeH * 0.79;
  const astronaut: FloatingAstronaut = {
    x: astroAnchorX,
    y: astroAnchorY,
    anchorX: astroAnchorX,
    anchorY: astroAnchorY,
    driftRadiusX: Math.min(28, safeW * 0.024),
    driftRadiusY: Math.min(18, safeH * 0.024),
    phase: 1.1,
    rotPhase: 0.3,
    scale: safeW < 640 ? 0.75 : 1,
  };

  // Slow luminous great comet cruising diagonally through the open mid-sky
  const comet: GreatComet = {
    x: safeW * 0.44,
    y: safeH * 0.56,
    vx: 11.5,
    vy: -3.2,
    scale: safeW < 640 ? 0.82 : 1,
  };

  // Small tumbling asteroids in quiet sky zones
  const asteroidAnchors = [
    { fx: 0.07, fy: 0.48, r: 5.5, vx: 5.2, vy: -1.8 },
    { fx: 0.93, fy: 0.44, r: 4.5, vx: -4.4, vy: 1.6 },
    { fx: 0.34, fy: 0.88, r: 6.2, vx: 6.0, vy: -1.2 },
    { fx: 0.74, fy: 0.91, r: 4.2, vx: -5.1, vy: -1.5 },
  ];

  const asteroids: MiniAsteroid[] = asteroidAnchors.map((cfg) => {
    const verts: number[] = [];
    const sides = 7;
    for (let k = 0; k < sides; k++) {
      verts.push(0.74 + rand() * 0.42);
    }
    return {
      x: safeW * cfg.fx,
      y: safeH * cfg.fy,
      vx: cfg.vx,
      vy: cfg.vy,
      radius: cfg.r,
      rotation: rand() * Math.PI * 2,
      rotSpeed: (rand() > 0.5 ? 1 : -1) * (0.28 + rand() * 0.35),
      vertices: verts,
      alpha: 0.38 + rand() * 0.22,
    };
  });

  return {
    width: safeW,
    height: safeH,
    time: 0,
    stars,
    shootingStars,
    satellite,
    ufo,
    astronaut,
    comet,
    asteroids,
  };
}

export function spawnShootingStar(
  meteor: ShootingStar,
  width: number,
  height: number,
  rand: () => number
): void {
  const fromRight = rand() > 0.25;
  const startX = fromRight
    ? width * (0.35 + rand() * 0.62)
    : width * (0.08 + rand() * 0.45);
  const startY = height * (0.04 + rand() * 0.45);
  const speed = 290 + rand() * 190;
  const angle = fromRight
    ? Math.PI - (0.32 + rand() * 0.38)
    : 0.32 + rand() * 0.38;

  meteor.active = true;
  meteor.x = startX;
  meteor.y = startY;
  meteor.vx = Math.cos(angle) * speed;
  meteor.vy = Math.sin(angle) * speed;
  meteor.length = 95 + rand() * 85;
  meteor.life = 0;
  meteor.maxLife = 0.85 + rand() * 0.65;
  meteor.tint = METEOR_TINTS[Math.floor(rand() * METEOR_TINTS.length)];
  meteor.cooldown = 0;
}

export function stepSpaceScene(
  scene: SpaceSceneState,
  dtSeconds: number,
  rand: () => number = Math.random
): void {
  const dt = Math.min(Math.max(dtSeconds, 0), 0.1);
  if (dt <= 0) return;

  scene.time += dt;
  const { width, height } = scene;

  // 1. Gently drift and wrap every star
  for (let i = 0; i < scene.stars.length; i++) {
    const s = scene.stars[i];
    s.x = wrapCoord(s.x + s.vx * dt, width, 6);
    s.y = wrapCoord(s.y + s.vy * dt, height, 6);
  }

  // 2. Step shooting stars (meteors)
  for (let i = 0; i < scene.shootingStars.length; i++) {
    const m = scene.shootingStars[i];
    if (m.active) {
      m.life += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (
        m.life >= m.maxLife ||
        m.x < -160 ||
        m.x > width + 160 ||
        m.y > height + 160
      ) {
        m.active = false;
        m.cooldown = 2.8 + rand() * 4.5;
      }
    } else {
      m.cooldown -= dt;
      if (m.cooldown <= 0) {
        spawnShootingStar(m, width, height, rand);
      }
    }
  }

  // 3. Step orbital satellite along gentle sinusoidal orbit
  const sat = scene.satellite;
  sat.x = wrapCoord(sat.x + sat.speed * dt, width, 70);
  sat.y = sat.baseY + Math.sin(sat.x * sat.waveFreq + 0.6) * sat.waveAmp;
  sat.angle = -0.18 + Math.cos(sat.x * sat.waveFreq + 0.6) * 0.08;
  sat.blinkPhase += dt * 3.2;

  // 4. Step alien UFO along floating sine flight path
  const ufo = scene.ufo;
  ufo.phase += dt * ufo.bobSpeed;
  ufo.beamPhase += dt * 0.85;
  ufo.x = wrapCoord(ufo.x + ufo.vx * dt, width, 80);
  ufo.y = ufo.baseY + Math.sin(ufo.phase) * ufo.bobAmp;

  // 5. Step floating astronaut in weightless Lissajous drift
  const astro = scene.astronaut;
  astro.phase += dt * 0.42;
  astro.rotPhase += dt * 0.34;
  astro.x = astro.anchorX + Math.cos(astro.phase) * astro.driftRadiusX;
  astro.y = astro.anchorY + Math.sin(astro.phase * 1.35) * astro.driftRadiusY;

  // 6. Step slow great comet across sky
  const comet = scene.comet;
  comet.x = wrapCoord(comet.x + comet.vx * dt, width, 140);
  comet.y = wrapCoord(comet.y + comet.vy * dt, height, 100);

  // 7. Step mini tumbling asteroids
  for (let i = 0; i < scene.asteroids.length; i++) {
    const a = scene.asteroids[i];
    a.x = wrapCoord(a.x + a.vx * dt, width, 24);
    a.y = wrapCoord(a.y + a.vy * dt, height, 24);
    a.rotation += a.rotSpeed * dt;
  }
}
