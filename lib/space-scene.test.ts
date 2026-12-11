import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeededRng,
  createSpaceScene,
  stepSpaceScene,
  wrapCoord,
} from './space-scene';

test('createSpaceScene builds deterministic stars with non-zero drift velocities', () => {
  const sceneA = createSpaceScene(1440, 900, 4219);
  const sceneB = createSpaceScene(1440, 900, 4219);

  assert.equal(sceneA.stars.length, sceneB.stars.length);
  assert.ok(sceneA.stars.length >= 115);
  assert.deepEqual(sceneA.stars[0], sceneB.stars[0]);

  for (const star of sceneA.stars) {
    assert.ok(star.x >= 0 && star.x <= 1440);
    assert.ok(star.y >= 0 && star.y <= 900);
    assert.ok(Math.hypot(star.vx, star.vy) > 0, 'each star should gently drift');
  }
});

test('stepSpaceScene moves stars, satellite, UFO, astronaut, and comet smoothly', () => {
  const scene = createSpaceScene(1440, 900, 4219);
  const rand = createSeededRng(777);

  const initialStarX = scene.stars[0].x;
  const initialSatX = scene.satellite.x;
  const initialUfoX = scene.ufo.x;
  const initialAstroX = scene.astronaut.x;
  const initialCometX = scene.comet.x;

  for (let i = 0; i < 30; i++) {
    stepSpaceScene(scene, 0.05, rand);
  }

  assert.notEqual(scene.stars[0].x, initialStarX);
  assert.notEqual(scene.satellite.x, initialSatX);
  assert.notEqual(scene.ufo.x, initialUfoX);
  assert.notEqual(scene.astronaut.x, initialAstroX);
  assert.notEqual(scene.comet.x, initialCometX);
  assert.ok(scene.time > 1.4 && scene.time < 1.6);
});

test('wrapCoord wraps out-of-bounds positions seamlessly around edges', () => {
  assert.ok(wrapCoord(1450, 1440, 6) < 20);
  assert.ok(wrapCoord(-10, 1440, 6) > 1420);
  assert.equal(wrapCoord(500, 1440, 6), 500);
});

test('shooting stars complete lifecycle and respawn cleanly', () => {
  const scene = createSpaceScene(1440, 900, 4219);
  const rand = createSeededRng(99);

  assert.equal(scene.shootingStars[0].active, true);

  let sawInactive = false;
  let sawRespawn = false;

  for (let i = 0; i < 260; i++) {
    stepSpaceScene(scene, 0.05, rand);
    if (!scene.shootingStars[0].active) {
      sawInactive = true;
    } else if (sawInactive) {
      sawRespawn = true;
      break;
    }
  }

  assert.equal(sawInactive, true, 'initial shooting star should finish');
  assert.equal(sawRespawn, true, 'shooting star should respawn after cooldown');
});
