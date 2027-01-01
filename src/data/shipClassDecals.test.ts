import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS } from './units';
import { TACTICAL_DECALS, resolveUnitTacticalDecal, type TacticalDecalId } from './shipClassDecals';

test('all 16 tactical decals have valid non-empty vector shapes and distinct 2-3 char codes', () => {
  const ids = Object.keys(TACTICAL_DECALS) as TacticalDecalId[];
  assert.equal(ids.length, 16);
  const codes = new Set<string>();
  for (const id of ids) {
    const spec = TACTICAL_DECALS[id];
    assert.ok(spec.shapes.length >= 1, `${id} should define vector shapes`);
    assert.ok(spec.code.length >= 2 && spec.code.length <= 3, `${id} code invalid`);
    assert.ok(!codes.has(spec.code), `duplicate decal code ${spec.code}`);
    codes.add(spec.code);
  }
});

test('every ship in UNITS resolves cleanly to one of the 16 tactical decals', () => {
  for (const unit of Object.values(UNITS)) {
    const decal = resolveUnitTacticalDecal(unit);
    assert.ok(TACTICAL_DECALS[decal], `Unit ${unit.id} resolved to unknown decal ${decal}`);
  }
});

test('signature ship hulls map to expected tactical class decals', () => {
  assert.equal(resolveUnitTacticalDecal(UNITS.thanaric_command_ship), 'cmd');
  assert.equal(resolveUnitTacticalDecal(UNITS.vanati_command_ship), 'cmd');
  assert.equal(resolveUnitTacticalDecal(UNITS.voran), 'flg');
  assert.equal(resolveUnitTacticalDecal(UNITS.meridian), 'flg');
  assert.equal(resolveUnitTacticalDecal(UNITS.aurelius), 'cv');
  assert.equal(resolveUnitTacticalDecal(UNITS.imperator), 'dn');
  assert.equal(resolveUnitTacticalDecal(UNITS.zanshin), 'bb');
  assert.equal(resolveUnitTacticalDecal(UNITS.zanshin_carrier), 'cv');
  assert.equal(resolveUnitTacticalDecal(UNITS.xeraphen), 'bcr');
  assert.equal(resolveUnitTacticalDecal(UNITS.victrix), 'dst');
  assert.equal(resolveUnitTacticalDecal(UNITS.legatus), 'crs');
  assert.equal(resolveUnitTacticalDecal(UNITS.vindicator), 'frg');
  assert.equal(resolveUnitTacticalDecal(UNITS.sentinel), 'crv');
  assert.equal(resolveUnitTacticalDecal(UNITS.piercer), 'ftr');
  assert.equal(resolveUnitTacticalDecal(UNITS.aquilus), 'bmb');
  assert.equal(resolveUnitTacticalDecal(UNITS.ghost), 'rcn');
  assert.equal(resolveUnitTacticalDecal(UNITS.monolith_siege), 'mon');
  assert.equal(resolveUnitTacticalDecal(UNITS.thanaric_base), 'bst');
  assert.equal(resolveUnitTacticalDecal(UNITS.defense_station_dronos), 'bst');
});
