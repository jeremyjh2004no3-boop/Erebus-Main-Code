import type { BattleSimulation } from '../engine/simulation';
import type { FormationType } from '../data/types';
import { UNITS } from '../data/units';
import { WEAPONS } from '../data/weapons';

export type TacticalPlan = 'hold' | 'advance' | 'flank' | 'kite' | 'retreat';

export interface TacticalAIDebugInfo {
  personality: 'aggressive' | 'cautious';
  plan: TacticalPlan;
  formation: FormationType;
  reason: string;
  lineCount: number;
  escortCount: number;
  retreatingCount: number;
}

/**
 * Fair Tactical Battle AI controller.
 * Picks a commander posture (hold / advance / flank / kite / retreat), preserves
 * fleet roles (scouts forward, main line, escorts, carriers rear), pulls battered
 * ships out of the line to regenerate shields, focuses sensible targets, and
 * retreats when clearly losing — using only detected/visible player contacts.
 */
export class TacticalAI {
  private timer = 0;
  private personality: 'aggressive' | 'cautious' = 'cautious';
  private debugInfo: TacticalAIDebugInfo = {
    personality: 'cautious',
    plan: 'hold',
    formation: 'line_of_battle',
    reason: 'Awaiting contact',
    lineCount: 0,
    escortCount: 0,
    retreatingCount: 0,
  };

  public setPersonality(p: 'aggressive' | 'cautious'): void {
    this.personality = p;
  }

  public getDebugInfo(): TacticalAIDebugInfo {
    return this.debugInfo;
  }

  public update(sim: BattleSimulation, dt: number): void {
    if (sim.paused || sim.winner) return;
    this.timer -= dt;
    if (this.timer > 0) return;

    this.timer = sim.difficulty === 'hard' ? 1.2 : sim.difficulty === 'normal' ? 2.1 : 3.2;

    // 1. Run autonomous tactical sub-commander AI for player ships delegated to an Admiral
    this.updateDelegatedPlayerShips(sim);

    // 2. Enemy AI spends Skirmish Credits to summon reinforcements strictly from its 10-ship loadout
    if (sim.isSkirmishLoadoutBattle && !sim.isDemo && sim.skirmishReinforceCooldown[sim.enemyFaction] <= 0) {
      const deck = sim.skirmishLoadouts[sim.enemyFaction] ?? [];
      const credits = sim.credits[sim.enemyFaction] ?? 0;
      const affordable = deck
        .map((id) => UNITS[id])
        .filter((d): d is NonNullable<typeof d> => Boolean(d) && credits >= d.cost);
      if (affordable.length > 0) {
        const enemyCount = sim.ships.filter(
          (s) => s.faction === sim.enemyFaction && s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter && UNITS[s.unitId].shipClass !== 'base'
        ).length;
        const playerCount = sim.ships.filter(
          (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && !UNITS[s.unitId].isStarfighter && UNITS[s.unitId].shipClass !== 'base'
        ).length;
        const reserveThreshold = enemyCount < playerCount ? 0 : 120;
        if (credits >= affordable.reduce((m, u) => Math.min(m, u.cost), Infinity) + reserveThreshold && enemyCount < 28) {
          // Prefer stronger affordable units when behind or holding surplus credits
          affordable.sort((a, b) => b.threatRating - a.threatRating);
          const pick = enemyCount < playerCount ? affordable[0] : affordable[Math.floor(Math.random() * Math.min(3, affordable.length))];
          const res = sim.summonSkirmishReinforcement(sim.enemyFaction, pick.id);
          if (!res.error) {
            sim.skirmishReinforceCooldown[sim.enemyFaction] =
              sim.difficulty === 'hard' ? 4.5 : sim.difficulty === 'normal' ? 7.5 : 11.5;
          }
        }
      }
    }

    const enemyShips = sim.ships.filter((s) => s.faction === sim.enemyFaction && s.dyingTimer <= 0);
    // Fair fog of war: only see detected contacts or non-cloaked ships in sensor range
    const visiblePlayerShips = sim.ships.filter(
      (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && (s.detected || !UNITS[s.unitId].cloaked)
    );
    if (enemyShips.length === 0 || visiblePlayerShips.length === 0) {
      this.debugInfo = {
        personality: this.personality,
        plan: 'hold',
        formation: sim.enemyFormation,
        reason: 'Scanning for contacts',
        lineCount: 0,
        escortCount: 0,
        retreatingCount: 0,
      };
      return;
    }

    const myPower = sim.getFleetPower(sim.enemyFaction);
    const enemyPower = Math.max(1, sim.getFleetPower(sim.playerFaction));
    const powerRatio = myPower / enemyPower;

    const hasCarriers = enemyShips.some((s) => UNITS[s.unitId].hangars.length > 0 && UNITS[s.unitId].shipClass === 'capital');
    const enemyBase = enemyShips.find((s) => UNITS[s.unitId].shipClass === 'base');
    const enemyAvgHp = enemyShips.reduce((a, s) => a + s.hull / Math.max(1, s.maxHull), 0) / enemyShips.length;
    // All AI units stay firm and only retreat when defeat odds reach >= 80% (enemy power >= 4x ours)
    const defeatOdds = enemyPower / Math.max(1, myPower + enemyPower);

    // Commander chooses overarching plan
    let plan: TacticalPlan = 'advance';
    let reason = 'Advancing into weapon envelope';
    let formation: FormationType = 'line_of_battle';

    if (sim.difficulty !== 'easy' && defeatOdds >= 0.8 && !enemyBase) {
      plan = 'retreat';
      formation = 'screen';
      reason = `Overwhelming defeat odds (${Math.round(defeatOdds * 100)}%) — withdrawing`;
    } else if (hasCarriers && (enemyAvgHp < 0.72 || this.personality === 'cautious')) {
      plan = powerRatio < 0.85 ? 'kite' : 'hold';
      formation = 'screen';
      reason = plan === 'kite' ? 'Screening carriers & kiting threat' : 'Holding carrier screen line';
    } else if (sim.difficulty === 'hard' && powerRatio >= 1.05 && this.personality === 'aggressive') {
      plan = 'flank';
      formation = 'wedge';
      reason = 'Flanking with wedge formation';
    } else if (powerRatio >= 0.9 || this.personality === 'aggressive') {
      plan = 'advance';
      formation = 'line_of_battle';
      reason = 'Broadside Line of Battle engagement';
    } else {
      plan = 'kite';
      formation = 'line_of_battle';
      reason = 'Maintaining standoff range';
    }

    sim.enemyFormation = formation;

    // Sensible target focus: wounded capital/cruiser > threatening carrier/siege > closest
    let focusTarget = visiblePlayerShips[0];
    let bestFocusScore = -Infinity;
    for (let i = 0; i < visiblePlayerShips.length; i++) {
      const cand = visiblePlayerShips[i];
      const d = UNITS[cand.unitId];
      const hpFrac = cand.hull / Math.max(1, cand.maxHull);
      let v = d.threatRating * 1.4;
      if (d.shipClass === 'capital') v += 30;
      else if (d.shipClass === 'cruiser') v += 16;
      if (d.hangars.length > 0) v += 18;
      if (hpFrac < 0.45) v += 28; // finish wounded ships
      if (v > bestFocusScore) {
        bestFocusScore = v;
        focusTarget = cand;
      }
    }

    const enemyCentroidX =
      enemyShips.reduce((acc, s) => acc + s.x, 0) / Math.max(1, enemyShips.length);
    const dir = (enemyBase ? enemyBase.x : enemyCentroidX) < 4200 ? 1 : -1;
    const retreatAnchorX = enemyBase ? enemyBase.x : dir === 1 ? 320 : 8080;
    const retreatAnchorY = enemyBase ? enemyBase.y : 2500;

    // Unowned or player-held capture zones to contest with fast escorts
    const openZones = sim.captureZones.filter((z) => z.owner !== sim.enemyFaction);

    let lineCount = 0;
    let escortCount = 0;
    let retreatingCount = 0;
    let zoneCapAssigned = 0;

    for (const s of enemyShips) {
      const def = UNITS[s.unitId];
      if (def.shipClass === 'base' || def.shipClass === 'structure' || def.isStarfighter) continue;

      const hpRatio = s.hull / Math.max(1, s.maxHull);
      const shieldRatio = s.maxShield > 0 ? s.shield / s.maxShield : 1;

      // Full commander retreat order
      if (plan === 'retreat') {
        s.order = 'retreat';
        s.orderX = retreatAnchorX;
        s.orderY = retreatAnchorY;
        s.retreatTimer = Math.max(s.retreatTimer, 4.5);
        retreatingCount++;
        continue;
      }

      // Forced retreat: do not cancel a retreating warship until it reaches spawn
      if (s.order === 'retreat') {
        retreatingCount++;
        continue;
      }

      // Send agile corvettes/frigates to contest neutral or enemy capture zones in Skirmish
      if (
        openZones.length > 0 &&
        zoneCapAssigned < 3 &&
        (def.shipClass === 'corvette' || def.shipClass === 'frigate') &&
        hpRatio > 0.45
      ) {
        const z = openZones[zoneCapAssigned % openZones.length];
        s.order = 'move';
        s.orderX = z.x;
        s.orderY = z.y;
        zoneCapAssigned++;
        escortCount++;
        continue;
      }

      // Hold firm in combat! Individual warships only fall back if overall defeat odds >= 80%.
      if (defeatOdds >= 0.8 && !enemyBase && (def.shipClass === 'capital' || def.shipClass === 'cruiser')) {
        s.order = 'retreat';
        s.orderX = retreatAnchorX;
        s.orderY = retreatAnchorY;
        s.retreatTimer = Math.max(s.retreatTimer, 4.0);
        retreatingCount++;
        continue;
      }

      // Command Ships stay far back behind the battle line and flee closing threats
      if (def.isCommandShip) {
        const backX = focusTarget ? focusTarget.x - dir * 1650 : retreatAnchorX + dir * 320;
        const backY = enemyBase ? enemyBase.y + Math.sin(s.id) * 260 : s.y;
        s.order = 'defend';
        s.orderX = Math.max(260, Math.min(sim.worldW - 260, backX));
        s.orderY = Math.max(260, Math.min(sim.worldH - 260, backY));
        escortCount++;
        continue;
      }

      // ALL carrier-type ships stay in the rear and continuously launch starfighters ahead
      if (def.hangars.length > 0) {
        if (s.fightersRecalled) sim.launchAllWings(s);
        s.order = 'defend';
        s.orderX = Math.max(260, Math.min(sim.worldW - 260, enemyBase ? enemyBase.x + dir * 560 : focusTarget.x - dir * 1450));
        s.orderY = Math.max(260, Math.min(sim.worldH - 260, enemyBase ? enemyBase.y + Math.sin(s.id) * 320 : s.y));
        escortCount++;
        continue;
      }

      // Long-range weapon ships hold rear standoff behind the durable vanguard line
      const maxRange = def.hardpoints.reduce((m, hp) => {
        const w = WEAPONS[hp.weaponId];
        return w && w.kind !== 'pointDefense' && w.kind !== 'flak' && w.range > m ? w.range : m;
      }, 0);
      const totalDurability = s.maxShield + s.maxArmor + s.maxHull;
      const isTank = def.shipClass === 'capital' || (def.shipClass === 'cruiser' && totalDurability >= 1400);
      if (maxRange >= 920 && !isTank && hpRatio > 0.25) {
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * (maxRange * 0.88)));
        s.orderY = Math.max(260, Math.min(sim.worldH - 260, s.y));
        lineCount++;
        continue;
      }

      // Escorts protect carriers / command ships
      if (
        s.unitId === 'vindicator' ||
        s.unitId === 'bastion' ||
        s.unitId === 'aegis' ||
        s.unitId === 'concrete' ||
        s.unitId === 'providence' ||
        def.shipClass === 'corvette'
      ) {
        const vip = enemyShips.find(
          (a) =>
            a.id !== s.id &&
            (UNITS[a.unitId].isCommandShip ||
              (UNITS[a.unitId].shipClass === 'capital' &&
                (UNITS[a.unitId].hangars.length > 0 ||
                  a.unitId === 'imperator' ||
                  a.unitId === 'alpha' ||
                  a.unitId === 'resolute' ||
                  a.unitId === 'sovereign')))
        );
        if (vip && (formation === 'screen' || def.shipClass === 'corvette')) {
          s.order = 'escort';
          s.orderTargetId = vip.id;
          escortCount++;
          continue;
        }
      }

      // High-durability tank ships push forward to anchor the battle line; lighter ships skirmish flanks
      lineCount++;
      if (isTank) {
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = focusTarget.x - dir * 420;
        s.orderY = focusTarget.y + (s.id % 3 - 1) * 210;
      } else if (plan === 'flank' || def.shipClass === 'frigate') {
        const flankOffsetY = s.id % 2 === 0 ? -520 : 520;
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = focusTarget.x - dir * Math.max(460, maxRange * 0.72);
        s.orderY = Math.max(300, Math.min(sim.worldH - 300, focusTarget.y + flankOffsetY));
      } else if (plan === 'kite') {
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = focusTarget.x - dir * Math.max(820, maxRange * 0.85);
        s.orderY = s.y;
      } else if (s.order === 'idle') {
        if (hpRatio > 0.5 || !enemyBase) {
          s.order = 'attack';
          s.orderTargetId = focusTarget.id;
          s.orderX = focusTarget.x;
          s.orderY = focusTarget.y;
        }
      }
    }

    this.debugInfo = {
      personality: this.personality,
      plan,
      formation,
      reason,
      lineCount,
      escortCount,
      retreatingCount,
    };
  }

  /**
   * Commands friendly ships that the player explicitly delegated to an Admiral
   * inside the tactical battle scene, following layered defense-line doctrine:
   * tanks forward, long-range artillery & carriers rear, command ships backline, light ships skirmish.
   */
  private updateDelegatedPlayerShips(sim: BattleSimulation): void {
    const delegated = sim.ships.filter(
      (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && Boolean(s.delegatedAdmiralId)
    );
    if (delegated.length === 0) return;

    const visibleEnemies = sim.ships.filter(
      (s) => s.faction !== sim.playerFaction && s.dyingTimer <= 0 && (s.detected || sim.revealAll)
    );
    const openZones = sim.captureZones.filter((z) => z.owner !== sim.playerFaction);
    const playerBase = sim.ships.find(
      (s) => s.faction === sim.playerFaction && UNITS[s.unitId].shipClass === 'base' && s.dyingTimer <= 0
    );
    const dir = playerBase ? (playerBase.x < sim.worldW / 2 ? 1 : -1) : 1;

    const focusTarget =
      visibleEnemies.length > 0
        ? [...visibleEnemies].sort((a, b) => {
            const score = (e: typeof a) => {
              const d = UNITS[e.unitId];
              const hpFrac = e.hull / Math.max(1, e.maxHull);
              let v = d.threatRating * 1.3;
              if (d.shipClass === 'capital') v += 24;
              if (hpFrac < 0.45) v += 28;
              return v;
            };
            return score(b) - score(a);
          })[0]
        : null;

    const playerPow = sim.getFleetPower(sim.playerFaction);
    const hostilePow =
      sim.getFleetPower(sim.enemyFaction) +
      (sim.thirdFaction ? sim.getFleetPower(sim.thirdFaction) : 0);
    const delegatedDefeatOdds = hostilePow / Math.max(1, playerPow + hostilePow);

    let zoneIdx = 0;
    for (const s of delegated) {
      const def = UNITS[s.unitId];
      if (!def || def.shipClass === 'base' || def.shipClass === 'structure' || def.isStarfighter) continue;

      // Forced retreat: never interrupt a ship already retreating to spawn
      if (s.order === 'retreat') continue;

      // Firm commitment: delegated warships only retreat when defeat odds reach >= 80%
      if (delegatedDefeatOdds >= 0.8 && !playerBase) {
        s.order = 'retreat';
        s.orderX = s.spawnX ?? Math.max(260, s.x - dir * 800);
        s.orderY = s.spawnY ?? s.y;
        continue;
      }

      // Command ships stay well back behind the delegated line
      if (def.isCommandShip) {
        s.order = 'defend';
        s.orderX = focusTarget ? Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * 1650)) : (playerBase ? playerBase.x + dir * 420 : s.x);
        s.orderY = playerBase ? playerBase.y : s.y;
        continue;
      }

      // ALL carrier-type ships stay rear and keep launching wings ahead
      if (def.hangars.length > 0) {
        if (s.fightersRecalled) sim.launchAllWings(s);
        s.order = 'defend';
        s.orderX = focusTarget ? Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * 1450)) : (playerBase ? playerBase.x + dir * 620 : s.x);
        s.orderY = focusTarget ? s.y : playerBase?.y ?? s.y;
        continue;
      }

      const maxRange = def.hardpoints.reduce((m, hp) => {
        const w = WEAPONS[hp.weaponId];
        return w && w.kind !== 'pointDefense' && w.kind !== 'flak' && w.range > m ? w.range : m;
      }, 0);
      const totalDurability = s.maxShield + s.maxArmor + s.maxHull;
      const isTank = def.shipClass === 'capital' || (def.shipClass === 'cruiser' && totalDurability >= 1400);

      // Agile skirmishers contest open capture zones or flank at safe range
      if (openZones.length > 0 && (def.shipClass === 'corvette' || def.shipClass === 'frigate') && zoneIdx < 3) {
        const z = openZones[zoneIdx % openZones.length];
        zoneIdx++;
        s.order = 'move';
        s.orderX = z.x;
        s.orderY = z.y;
        continue;
      }

      if (focusTarget) {
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        if (isTank) {
          // High-durability ships form the front defensive line
          s.orderX = Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * 420));
          s.orderY = focusTarget.y + (s.id % 3 - 1) * 200;
        } else if (maxRange >= 920) {
          // Long-range weapon ships fire from rear standoff
          s.orderX = Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * (maxRange * 0.88)));
          s.orderY = s.y;
        } else {
          // Mid/light skirmishers angle around flanks at optimal weapon distance
          const flankY = s.id % 2 === 0 ? -420 : 420;
          s.orderX = Math.max(260, Math.min(sim.worldW - 260, focusTarget.x - dir * Math.max(480, maxRange * 0.72)));
          s.orderY = Math.max(260, Math.min(sim.worldH - 260, focusTarget.y + flankY));
        }
      } else if (openZones.length > 0) {
        const z = openZones[zoneIdx % openZones.length];
        zoneIdx++;
        s.order = 'move';
        s.orderX = z.x;
        s.orderY = z.y;
      } else {
        // Guard their Admiral's Command Ship if present
        const cmdShip = sim.ships.find(
          (c) => c.faction === sim.playerFaction && c.isCommandShip && c.admiralId === s.delegatedAdmiralId && c.dyingTimer <= 0
        );
        if (cmdShip) {
          s.order = 'escort';
          s.orderTargetId = cmdShip.id;
        }
      }
    }
  }
}
