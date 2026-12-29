import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPHICS_LOD_PROFILES,
  GRAPHICS_PRESET_META,
  GRAPHICS_PRESETS,
  getLodProfile,
  sanitizeGraphicsSettings,
  type GraphicsPresetId,
} from './graphicsSettings';

const ORDERED: GraphicsPresetId[] = ['low', 'medium', 'high', 'cinematic'];

test('graphics LOD profiles scale particle, smoke, debris, and cull distances monotonically', () => {
  for (let i = 0; i < ORDERED.length - 1; i++) {
    const cur = getLodProfile(ORDERED[i]);
    const nxt = getLodProfile(ORDERED[i + 1]);
    assert.ok(cur.maxParticles < nxt.maxParticles, `${ORDERED[i]} maxParticles < ${ORDERED[i + 1]}`);
    assert.ok(cur.maxSmoke < nxt.maxSmoke, `${ORDERED[i]} maxSmoke < ${ORDERED[i + 1]}`);
    assert.ok(cur.maxDebris < nxt.maxDebris, `${ORDERED[i]} maxDebris < ${ORDERED[i + 1]}`);
    assert.ok(cur.particleCullDist < nxt.particleCullDist);
    assert.ok(cur.smokeCullDist < nxt.smokeCullDist);
    assert.ok(cur.debrisCullDist < nxt.debrisCullDist);
    assert.ok(cur.shipDetailDist < nxt.shipDetailDist);
    assert.ok(cur.afterburnerDist < nxt.afterburnerDist);
    assert.ok(cur.shieldRippleDist < nxt.shieldRippleDist);
    assert.ok(cur.chargeGlowDist < nxt.chargeGlowDist);
  }
});

test('low preset disables heavy effects and rim lighting; high/cinematic enable full rig', () => {
  const low = GRAPHICS_LOD_PROFILES.low;
  assert.equal(low.damageScorchEnabled, false);
  assert.equal(low.fighterTrailsEnabled, false);
  assert.equal(low.lighting.rimEnabled, false);
  assert.equal(low.lighting.shadowsAllowed, false);
  assert.equal(low.particleStrideFar, 2);

  assert.equal(GRAPHICS_PRESET_META.low.shadowsEnabled, false);
  assert.equal(GRAPHICS_PRESET_META.medium.shadowsEnabled, false);
  assert.equal(GRAPHICS_PRESET_META.high.shadowsEnabled, true);
  assert.equal(GRAPHICS_PRESET_META.cinematic.shadowsEnabled, true);

  assert.equal(GRAPHICS_LOD_PROFILES.high.lighting.rimEnabled, true);
  assert.equal(GRAPHICS_LOD_PROFILES.cinematic.lighting.rimEnabled, true);
  assert.ok(GRAPHICS_PRESET_META.low.resolutionScale < GRAPHICS_PRESET_META.medium.resolutionScale);
  assert.ok(GRAPHICS_PRESET_META.high.resolutionScale < GRAPHICS_PRESET_META.cinematic.resolutionScale);
});

test('sanitizeGraphicsSettings clamps out-of-range values and keeps valid preset', () => {
  const clean = sanitizeGraphicsSettings({
    preset: 'medium',
    bloomStrength: 99,
    exposure: -5,
    scrollSensitivity: 100,
  });
  assert.equal(clean.preset, 'medium');
  assert.equal(clean.bloomStrength, 0.65);
  assert.equal(clean.exposure, 0.75);
  assert.equal(clean.scrollSensitivity, 3.5);
  assert.equal(GRAPHICS_PRESETS.low.bloomEnabled, false);
  assert.equal(GRAPHICS_PRESETS.high.antiAliasing, 'fxaa');
});
