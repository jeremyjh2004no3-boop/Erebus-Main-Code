import type { BattleSimulation } from '../engine/simulation';
import type { FormationType } from '../data/types';
import { UNITS } from '../data/units';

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
    const retreatRatio = this.personality === 'cautious' ? 0.52 : 0.36;

    // Commander chooses overarching plan
    let plan: TacticalPlan = 'advance';
    let reason = 'Advancing into weapon envelope';
    let formation: FormationType = 'line_of_battle';

    if (sim.difficulty !== 'easy' && powerRatio < retreatRatio && !enemyBase) {
      plan = 'retreat';
      formation = 'screen';
      reason = `Outmatched (${powerRatio.toFixed(2)}x power) — withdrawing`;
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
    const focusTarget = [...visiblePlayerShips].sort((a, b) => {
      const score = (s: typeof a) => {
        const d = UNITS[s.unitId];
        const hpFrac = s.hull / Math.max(1, s.maxHull);
        let v = d.threatRating * 1.4;
        if (d.shipClass === 'capital') v += 30;
        if (d.shipClass === 'cruiser') v += 16;
        if (d.hangars.length > 0) v += 18;
        if (hpFrac < 0.45) v += 28; // finish wounded ships
        return v;
      };
      return score(b) - score(a);
    })[0];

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

      // Pull damaged capitals/cruisers out of the line to regenerate shields
      const pullThreshold = this.personality === 'cautious' ? 0.42 : 0.28;
      if (
        (def.shipClass === 'capital' || def.shipClass === 'cruiser') &&
        shieldRatio < 0.12 &&
        hpRatio < pullThreshold + 0.28 &&
        sim.difficulty !== 'easy'
      ) {
        s.order = 'retreat';
        s.orderX = s.x - dir * 780;
        s.orderY = s.y + (Math.sin(s.id) * 260);
        s.retreatTimer = Math.max(s.retreatTimer, 3.2);
        retreatingCount++;
        continue;
      }

      // Carriers hold back and keep squadrons operating
      if (def.hangars.length > 0 && def.shipClass === 'capital') {
        if (s.fightersRecalled) sim.launchAllWings(s);
        s.order = 'defend';
        s.orderX = enemyBase ? enemyBase.x + dir * 640 : focusTarget.x - dir * 1350;
        s.orderY = enemyBase ? enemyBase.y : s.y;
        escortCount++;
        continue;
      }

      // Escorts protect carriers / flagship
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
            UNITS[a.unitId].shipClass === 'capital' &&
            (UNITS[a.unitId].hangars.length > 0 ||
              a.unitId === 'imperator' ||
              a.unitId === 'alpha' ||
              a.unitId === 'resolute' ||
              a.unitId === 'sovereign')
        );
        if (vip && (formation === 'screen' || def.shipClass === 'corvette')) {
          s.order = 'escort';
          s.orderTargetId = vip.id;
          escortCount++;
          continue;
        }
      }

      // Flanking / kiting / line engagement
      lineCount++;
      if (plan === 'flank') {
        const flankOffsetY = s.id % 2 === 0 ? -520 : 520;
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = focusTarget.x;
        s.orderY = Math.max(300, Math.min(3900, focusTarget.y + flankOffsetY));
      } else if (plan === 'kite') {
        s.order = 'attack';
        s.orderTargetId = focusTarget.id;
        s.orderX = focusTarget.x - dir * 980;
        s.orderY = s.y;
      } else if (s.order === 'idle' || s.order === 'retreat') {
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
   * inside the tactical battle scene.
   */
  private updateDelegatedPlayerShips(sim: BattleSimulation): void {
    const delegated = sim.ships.filter(
      (s) => s.faction === sim.playerFaction && s.dyingTimer <= 0 && Boolean(s.delegatedAdmiralId)
    );
    if (delegated.length === 0) return;

    const visibleEnemies = sim.ships.filter(
      (s) => s.faction === sim.enemyFaction && s.dyingTimer <= 0 && (s.detected || sim.revealAll)
    );
    const openZones = sim.captureZones.filter((z) => z.owner !== sim.playerFaction);
    const playerBase = sim.ships.find(
      (s) => s.faction === sim.playerFaction && UNITS[s.unitId].shipClass === 'base' && s.dyingTimer <= 0
    );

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

    let zoneIdx = 0;
    for (const s of delegated) {
      const def = UNITS[s.unitId];
      if (!def || def.shipClass === 'base' || def.shipClass === 'structure' || def.isStarfighter) continue;

      const hpRatio = s.hull / Math.max(1, s.maxHull);
      const shieldRatio = s.maxShield > 0 ? s.shield / s.maxShield : 1;

      // Retreat severely damaged capitals/cruisers to recover shields
      if ((def.shipClass === 'capital' || def.shipClass === 'cruiser') && hpRatio < 0.35 && shieldRatio < 0.15) {
        s.order = 'retreat';
        s.orderX = playerBase ? playerBase.x + 280 : Math.max(260, s.x - 800);
        s.orderY = playerBase ? playerBase.y : s.y;
        continue;
      }

      // Carriers hold back and keep wings deployed
      if (def.hangars.length > 0 && def.shipClass === 'capital') {
        if (s.fightersRecalled) sim.launchAllWings(s);
        s.order = 'defend';
        s.orderX = focusTarget ? Math.max(360, focusTarget.x - 1250) : playerBase ? playerBase.x + 620 : s.x;
        s.orderY = focusTarget ? s.y : playerBase?.y ?? s.y;
        continue;
      }

      // Agile delegated ships contest open Skirmish capture zones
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
        s.orderX = focusTarget.x;
        s.orderY = focusTarget.y;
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
