import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYABLE_UNIT_IDS, UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';
import { FACTIONS } from '../data/factions';
import { FACTION_BALANCE, getFactionWeaponDamageMult } from '../data/factionBalance';
import { getUnitEffectiveCost, getUnitFleetSupply, getUnitUpkeep } from '../data/economyConfig';
import { computeSkirmishFleetTotals, getDefaultSkirmishFleet } from '../data/skirmishPresets';
import type { FactionId, ShipClass } from '../data/types';

function avgClassMetrics(faction: FactionId, shipClass: ShipClass) {
  const ships = PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).filter(
    (u) => u.faction === faction && u.shipClass === shipClass && u.cost > 0 && !u.isCommandShip,
  );
  assert.ok(ships.length > 0, `Expected ${faction} to have ${shipClass} ships`);
  const n = ships.length;
  let cost = 0;
  let supply = 0;
  let speed = 0;
  let ehp = 0;
  let effDps = 0;
  let fighters = 0;
  let length = 0;

  for (const u of ships) {
    cost += u.cost;
    supply += getUnitFleetSupply(u);
    speed += u.speed;
    ehp += u.maxShield + u.maxArmor + u.maxHull;
    length += u.length;
    fighters += u.hangars.reduce((sum, h) => sum + h.squadronSize * h.squadronCount, 0);
    const dmgMult = getFactionWeaponDamageMult(u.faction, u.isStarfighter);
    for (const hp of u.hardpoints) {
      const w = WEAPONS[hp.weaponId];
      if (!w) continue;
      effDps += (w.damage * dmgMult * (w.burstCount ?? 1)) / Math.max(0.05, w.cooldown);
    }
  }

  return {
    count: n,
    cost: cost / n,
    supply: supply / n,
    speed: speed / n,
    ehp: ehp / n,
    effDps: effDps / n,
    fighters: fighters / n,
    length: length / n,
  };
}

test('faction balance enforces Thanaric bulk/HP/firepower, Xyntaria versatility, Vanati carriers, and Dronos quantity', () => {
  const thCap = avgClassMetrics('thanaric', 'capital');
  const xyCap = avgClassMetrics('xyntaria', 'capital');
  const vaCap = avgClassMetrics('vanati', 'capital');
  const drCap = avgClassMetrics('dronos', 'capital');

  // Thanaric capitals: biggest, bulkiest, highest HP, highest raw warship firepower, slowest, most expensive
  assert.ok(thCap.ehp > xyCap.ehp && thCap.ehp > vaCap.ehp && thCap.ehp > drCap.ehp, 'Thanaric capitals must have highest EHP');
  assert.ok(thCap.effDps > xyCap.effDps && thCap.effDps > vaCap.effDps && thCap.effDps > drCap.effDps, 'Thanaric capitals must have highest DPS');
  assert.ok(thCap.length > xyCap.length && thCap.length > vaCap.length && thCap.length > drCap.length, 'Thanaric capitals must be biggest/bulkiest');
  assert.ok(thCap.speed < xyCap.speed && thCap.speed < vaCap.speed && thCap.speed < drCap.speed, 'Thanaric capitals must be slowest');
  assert.ok(thCap.cost > xyCap.cost && thCap.cost > vaCap.cost && thCap.cost > drCap.cost, 'Thanaric capitals must be most expensive');

  // Vanati: starfighter specialist — most average carrier fighters & fastest hangar rebuilds
  assert.ok(vaCap.fighters > thCap.fighters && vaCap.fighters > xyCap.fighters && vaCap.fighters > drCap.fighters, 'Vanati capitals must carry the largest fighter swarms');
  assert.ok(FACTION_BALANCE.vanati.starfighterDamageMult > FACTION_BALANCE.thanaric.starfighterDamageMult);
  assert.ok(FACTION_BALANCE.vanati.hangarRebuildTimeMult < FACTION_BALANCE.xyntaria.hangarRebuildTimeMult);
  assert.ok(FACTION_BALANCE.vanati.hangarRebuildTimeMult < FACTION_BALANCE.thanaric.hangarRebuildTimeMult);

  // Dronos: full quantity — cheapest, lowest supply, fastest build speed, quick movement, lowest durability
  for (const cls of ['capital', 'cruiser', 'frigate', 'corvette'] as const) {
    const th = avgClassMetrics('thanaric', cls);
    const xy = avgClassMetrics('xyntaria', cls);
    const va = avgClassMetrics('vanati', cls);
    const dr = avgClassMetrics('dronos', cls);
    assert.ok(dr.cost < th.cost && dr.cost < xy.cost && dr.cost < va.cost, `Dronos ${cls} must be cheapest`);
    assert.ok(dr.ehp < th.ehp && dr.ehp < xy.ehp && dr.ehp < va.ehp, `Dronos ${cls} must have lowest durability`);
    assert.ok(dr.speed > th.speed, `Dronos ${cls} must be faster than Thanaric`);
  }
  assert.ok(drCap.supply < vaCap.supply && drCap.supply < xyCap.supply && drCap.supply < thCap.supply, 'Dronos capitals must use least supply');
  assert.ok(FACTIONS.dronos.productionSpeedMult > FACTIONS.vanati.productionSpeedMult);
  assert.ok(FACTIONS.vanati.productionSpeedMult > FACTIONS.xyntaria.productionSpeedMult);
  assert.ok(FACTIONS.xyntaria.productionSpeedMult > FACTIONS.thanaric.productionSpeedMult);

  // Xyntaria: sits squarely between Thanaric and Dronos in HP, speed, cost, and supply
  assert.ok(xyCap.ehp < thCap.ehp && xyCap.ehp > drCap.ehp, 'Xyntaria capital EHP must sit between Thanaric and Dronos');
  assert.ok(xyCap.speed > thCap.speed && xyCap.speed < drCap.speed, 'Xyntaria capital speed must sit between Thanaric and Dronos');
  assert.ok(xyCap.cost < thCap.cost && xyCap.cost > drCap.cost, 'Xyntaria capital cost must sit between Thanaric and Dronos');

  // Economy helpers agree with faction doctrine (cheaper alloys & upkeep for Dronos)
  const drCost = getUnitEffectiveCost(UNITS['drn_29_colossus'], 0);
  const thCost = getUnitEffectiveCost(UNITS['imperator'], 0);
  assert.ok(drCost.alloys < thCost.alloys);
  assert.ok(getUnitUpkeep(UNITS['crs_16_broadside']) < getUnitUpkeep(UNITS['legatus']));

  // Default skirmish fleets reflect quantity vs bulk at nearly equal credit cost
  const thFleet = computeSkirmishFleetTotals(getDefaultSkirmishFleet('thanaric'));
  const drFleet = computeSkirmishFleetTotals(getDefaultSkirmishFleet('dronos'));
  assert.ok(drFleet.totalShips > thFleet.totalShips, 'Dronos default skirmish fleet must field more ships than Thanaric');
  assert.ok(Math.abs(drFleet.totalCost - thFleet.totalCost) <= 120);

  // Lore invariant: CAR-28 'FORGE' remains Dronos's SOLE true fleet carrier
  const drCarriers = PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).filter(
    (u) => u.faction === 'dronos' && u.shipClass !== 'base' && u.hangars.length > 0,
  );
  assert.deepEqual(drCarriers.map((u) => u.id), ['car_28_forge']);
});
