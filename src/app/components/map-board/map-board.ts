// src/app/components/map-board/map-board.component.ts
import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { areTerritoriesAdjacent, buildMapGraph } from '@engine/map/map-graph.helper';
import { MapVariant, TerritoryId, TerritoryNode } from '@engine/map/map.models';
import { findValidCardSetInHand, getCardTradeBonus } from '@engine/rules/cards.helper';
import { MissionCard, TurnPhase, VictoryCondition } from '@engine/models/game.models';
import {
  getTerritoryDeployQuota,
  TerritoryDeployQuotaInfo,
} from '@engine/rules/reinforcements.helper';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { formatList, MessageKey, translate } from '@app/i18n/translate';
import { TranslatePipe } from '@app/i18n/translate.pipe';
import { ElectionAuctionComponent } from '../election-auction/election-auction.component';

/** Catalog key of each victory goal, shared with the lobby options. */
const VICTORY_LABELS: Record<VictoryCondition, MessageKey> = {
  DOMINATION_100: 'settings.victoryCondition.DOMINATION_100',
  DOMINATION_80: 'settings.victoryCondition.DOMINATION_80',
  DOMINATION_60: 'settings.victoryCondition.DOMINATION_60',
  MISSION: 'settings.victoryCondition.MISSION',
  CAPITAL: 'settings.victoryCondition.CAPITAL',
};

/** Catalog key of each phase label in the HUD. */
const PHASE_LABELS: Record<TurnPhase, MessageKey> = {
  SETUP_ALLOCATION: 'phases.SETUP_ALLOCATION',
  SETUP_CAPITAL: 'phases.SETUP_CAPITAL',
  SETUP_DEPLOYMENT: 'phases.SETUP_DEPLOYMENT',
  DEPLOY: 'phases.DEPLOY',
  ATTACK: 'phases.ATTACK',
  OCCUPY: 'phases.OCCUPY',
  FORTIFY: 'phases.FORTIFY',
  GAME_OVER: 'phases.GAME_OVER',
};

interface EdgeLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  isWrapAround: boolean;
  isHighlighted: boolean;
}

/** Armies per step under ROUND_ROBIN_3 (D4). */
const ROUND_ROBIN_STEP = 3;

@Component({
  imports: [CommonModule, FormsModule, ElectionAuctionComponent, TranslatePipe],
  selector: 'app-map-board',
  styleUrls: ['./map-board.scss', './map-board-combat.scss'],
  templateUrl: './map-board.html',
})
/** Game board: HUD, SVG map, combat report and the panel of the current phase. */
export class MapBoardComponent {
  readonly gateway = inject(GAME_SESSION_GATEWAY);
  readonly Math = Math;
  readonly phaseLabels = PHASE_LABELS;
  readonly roundRobinStep = ROUND_ROBIN_STEP;

  readonly gameState = this.gateway.state;
  readonly activePlayer = this.gateway.activePlayer;

  readonly sourceId = signal<TerritoryId | null>(null);
  readonly targetId = signal<TerritoryId | null>(null);

  // Amounts picked with the slider or the number box
  readonly deployAmount = signal<number>(1);
  readonly fortifyAmount = signal<number>(1);
  readonly occupyAmount = signal<number>(0);

  // Which combat report the player closed
  readonly dismissedCombatId = signal<number | null>(null);

  readonly graph = computed(() => buildMapGraph(this.gameState().mapVariant));

  // ================= SETUP AND GOALS (SPEC 4.1) =================

  readonly setupDeployAmount = signal<number>(1);

  /** The viewer's secret mission: the view carries no other. */
  readonly myMission = computed<MissionCard | null>(
    () => Object.values(this.gameState().missions ?? {})[0] ?? null,
  );

  readonly victoryLabel = computed(
    () => VICTORY_LABELS[this.gameState().settings.victoryCondition],
  );

  readonly isCombatModalVisible = computed(() => {
    const cmb = this.gameState().lastCombat;

    if (!cmb) {
      return false;
    }

    return this.dismissedCombatId() !== cmb.id;
  });

  /** Armies of the next trade; FIXED_SET values the set the active player holds. */
  readonly nextTradeBonus = computed(() => {
    const s = this.gameState();
    const set = findValidCardSetInHand(this.activePlayer().cards, s.settings.cardTradeMode);

    return getCardTradeBonus(s.settings.cardTradeMode, s.cardTradesCount, set ?? []);
  });

  readonly availableCardSet = computed(() => {
    const p = this.activePlayer();
    const set = findValidCardSetInHand(p.cards, this.gameState().settings.cardTradeMode);

    if (!set) {
      return null;
    }

    return [set[0].id, set[1].id, set[2].id] as [string, string, string];
  });

  readonly sourceNode = computed(() => {
    const id = this.sourceId();

    return id ? (this.graph().territories[id] ?? null) : null;
  });

  readonly targetNode = computed(() => {
    const id = this.targetId();

    return id ? (this.graph().territories[id] ?? null) : null;
  });

  /** Whether the 1 + friendly neighbors cap applies to DEPLOY (D3). */
  readonly isDeployCapped = computed(
    () => this.gameState().settings.deployCap === 'FRIENDLY_NEIGHBORS',
  );

  /** Whether the setup places 3 armies at a time (D4). */
  readonly isRoundRobinSetup = computed(
    () => this.gameState().settings.initialDeployment === 'ROUND_ROBIN_3',
  );

  /** Armies the active player may still place in this setup command. */
  readonly setupStepLeft = computed(() => {
    const pool = this.activePlayer().reinforcementsAvailable;

    if (!this.isRoundRobinSetup()) {
      return pool;
    }

    return Math.min(ROUND_ROBIN_STEP - this.gameState().setupPlacedThisTurn, pool);
  });

  readonly selectedDeployQuota = computed(() => {
    const id = this.sourceId();

    if (!id || this.gameState().phase !== 'DEPLOY') {
      return null;
    }

    return this.getQuotaForTerritory(id);
  });

  /** Most armies the FORTIFY source can still send. */
  readonly maxFortifyTransferable = computed(() => {
    const src = this.sourceId();

    if (!src) {
      return 0;
    }

    return Math.max(0, this.getArmies(src) - 1);
  });

  constructor() {
    // Follows the FORTIFY source once the turn has locked it
    effect(() => {
      const s = this.gameState();

      if (s.phase === 'FORTIFY' && s.fortifySourceId) {
        this.sourceId.set(s.fortifySourceId);
      }

      if (s.phase === 'OCCUPY' && s.pendingOccupation) {
        this.occupyAmount.set(s.pendingOccupation.maxArmies);
      }
    });
  }

  readonly edges = computed<EdgeLine[]>(() => {
    const g = this.graph();
    const src = this.sourceId();
    const seen = new Set<string>();
    const result: EdgeLine[] = [];

    for (const from of g.territoryList) {
      for (const toId of from.neighbors) {
        const pairKey = [from.id, toId].sort().join('--');

        if (seen.has(pairKey)) {
          continue;
        }

        seen.add(pairKey);

        const to = g.territories[toId];

        if (!to) {
          continue;
        }

        const isHighlighted = src === from.id || src === to.id;
        const dx = Math.abs(from.centroid.x - to.centroid.x);

        if (dx > 650) {
          const leftNode = from.centroid.x < to.centroid.x ? from : to;
          const rightNode = from.centroid.x < to.centroid.x ? to : from;

          result.push({
            key: `${pairKey}-left`,
            x1: leftNode.centroid.x,
            y1: leftNode.centroid.y,
            x2: 0,
            y2: leftNode.centroid.y,
            isWrapAround: true,
            isHighlighted,
          });
          result.push({
            key: `${pairKey}-right`,
            x1: rightNode.centroid.x,
            y1: rightNode.centroid.y,
            x2: 1200,
            y2: rightNode.centroid.y,
            isWrapAround: true,
            isHighlighted,
          });
        } else {
          result.push({
            key: pairKey,
            x1: from.centroid.x,
            y1: from.centroid.y,
            x2: to.centroid.x,
            y2: to.centroid.y,
            isWrapAround: false,
            isHighlighted,
          });
        }
      }
    }

    return result;
  });

  onTerritoryClick(clickedId: TerritoryId): void {
    if (!this.gateway.canActNow()) {
      return;
    }

    const state = this.gameState();
    const player = this.activePlayer();
    const clickedState = state.territories[clickedId];

    if (state.phase.startsWith('SETUP_')) {
      this.onSetupTerritoryClick(clickedId, clickedState.ownerId);

      return;
    }

    // 1. DEPLOY: select the territory and set the slider to the most allowed (or 1)
    if (state.phase === 'DEPLOY') {
      if (clickedState.ownerId === player.id) {
        this.sourceId.set(clickedId);
        this.targetId.set(null);
        const quota = this.getQuotaForTerritory(clickedId);

        this.deployAmount.set(Math.max(1, quota.remainingAllowed));
      }

      return;
    }

    // 2. ATTACK
    if (state.phase === 'ATTACK') {
      if (clickedState.ownerId === player.id) {
        if (clickedState.armies >= 2) {
          this.sourceId.set(clickedId);
          this.targetId.set(null);
        }
      } else if (
        this.sourceId() &&
        areTerritoriesAdjacent(this.graph(), this.sourceId()!, clickedId)
      ) {
        this.targetId.set(clickedId);
      }

      return;
    }

    // 3. FORTIFY: several destinations from one source
    if (state.phase === 'FORTIFY') {
      if (clickedState.ownerId !== player.id) {
        return;
      }

      const lockedSource = state.fortifySourceId;

      if (lockedSource) {
        // The source is locked: a click on a friendly neighbor makes it the destination
        this.sourceId.set(lockedSource);

        if (
          clickedId !== lockedSource &&
          areTerritoriesAdjacent(this.graph(), lockedSource, clickedId)
        ) {
          this.targetId.set(clickedId);
          this.fortifyAmount.set(
            Math.max(1, Math.min(this.fortifyAmount(), this.maxFortifyTransferable())),
          );
        }

        return;
      }

      // The source is not locked yet
      if (!this.sourceId() || clickedId === this.sourceId()) {
        if (clickedState.armies >= 2) {
          this.sourceId.set(clickedId);
          this.targetId.set(null);
          this.fortifyAmount.set(1);
        }
      } else if (areTerritoriesAdjacent(this.graph(), this.sourceId()!, clickedId)) {
        this.targetId.set(clickedId);
        this.fortifyAmount.set(1);
      } else if (clickedState.armies >= 2) {
        this.sourceId.set(clickedId);
        this.targetId.set(null);
        this.fortifyAmount.set(1);
      }
    }
  }

  /** GRAB claims a free territory, CAPITAL picks an own one, MANUAL selects where to deploy. */
  private onSetupTerritoryClick(territoryId: TerritoryId, ownerId: string | null): void {
    const state = this.gameState();
    const playerId = this.activePlayer().id;

    if (state.phase === 'SETUP_ALLOCATION' && !state.auction && ownerId === null) {
      this.gateway.dispatch({ type: 'CLAIM_TERRITORY', playerId, territoryId });
    } else if (state.phase === 'SETUP_CAPITAL' && ownerId === playerId) {
      this.gateway.dispatch({ type: 'CHOOSE_CAPITAL', playerId, territoryId });
    } else if (state.phase === 'SETUP_DEPLOYMENT' && ownerId === playerId) {
      this.sourceId.set(territoryId);
      this.setupDeployAmount.set(this.setupStepLeft());
    }
  }

  setSetupDeployAmount(val: number): void {
    const max = this.setupStepLeft();

    this.setupDeployAmount.set(Math.max(1, Math.min(Math.floor(Number(val) || 1), max)));
  }

  confirmSetupDeploy(): void {
    const territoryId = this.sourceId();

    if (!territoryId) {
      return;
    }

    const playerId = this.activePlayer().id;
    const res = this.gateway.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId,
      territoryId,
      armies: this.setupDeployAmount(),
    });

    // Under ROUND_ROBIN_3 each step hands the turn on: keep the selection only for the same player.
    if (
      res.state.phase === 'SETUP_DEPLOYMENT' &&
      this.activePlayer().id === playerId &&
      this.setupStepLeft() > 0
    ) {
      this.setupDeployAmount.set(this.setupStepLeft());
    } else {
      this.clearSelection();
    }
  }

  /** Owner of the capital on this territory: revealed capitals, or the viewer's pending one. */
  capitalOwner(territoryId: TerritoryId): string | null {
    const s = this.gameState();
    const all = { ...(s.capitals ?? {}), ...(s.pendingCapitals ?? {}) };

    return Object.keys(all).find((playerId) => all[playerId] === territoryId) ?? null;
  }

  /** The mission card as one catalog sentence. */
  missionText(mission: MissionCard): string {
    switch (mission.kind) {
      case 'CONTINENTS': {
        const continents = this.graph().continents;
        const names = formatList(mission.continentIds.map((id) => continents[id].name));
        const key: MessageKey =
          mission.extraContinents > 0 ? 'mission.continentsPlusOne' : 'mission.continents';

        return translate(key, { continents: names });
      }

      case 'TERRITORIES': {
        return mission.minArmies > 1
          ? translate('mission.territoriesWithArmies', {
              count: mission.count,
              armies: mission.minArmies,
            })
          : translate('mission.territories', { count: mission.count });
      }

      case 'ELIMINATE': {
        const holderId = Object.keys(this.gameState().missions ?? {})[0];
        const target = this.gameState().players.find((p) => p.id === mission.targetPlayerId);

        return target && target.id !== holderId
          ? translate('mission.eliminate', { name: target.name, count: mission.fallbackCount })
          : translate('mission.fallback', { count: mission.fallbackCount });
      }
    }
  }

  // ================= DEPLOY =================

  /** The DEPLOY quota of a territory; without the cap the whole pool fits anywhere (D3). */
  getQuotaForTerritory(territoryId: TerritoryId): TerritoryDeployQuotaInfo {
    const s = this.gameState();
    const p = this.activePlayer();

    if (!this.isDeployCapped()) {
      const alreadyDeployed = s.deployedThisTurn?.[territoryId] ?? 0;

      return {
        friendlyNeighborsCount: 0,
        maxPerTurn: alreadyDeployed + p.reinforcementsAvailable,
        alreadyDeployed,
        remainingAllowed: p.reinforcementsAvailable,
        isCapBypassed: true,
      };
    }

    return getTerritoryDeployQuota(
      this.graph(),
      s.territories,
      s.deployedThisTurn ?? {},
      territoryId,
      p.id,
      p.reinforcementsAvailable,
    );
  }

  setDeployAmount(val: number): void {
    const q = this.selectedDeployQuota();
    const max = q ? q.remainingAllowed : 1;
    const clamped = Math.max(1, Math.min(Math.floor(Number(val) || 1), max));

    this.deployAmount.set(clamped);
  }

  confirmDeploy(): void {
    const id = this.sourceId();

    if (!id) {
      return;
    }

    const res = this.gateway.dispatch({
      type: 'DEPLOY_ARMIES',
      playerId: this.activePlayer().id,
      territoryId: id,
      armies: this.deployAmount(),
    });

    if (res.success && res.state.phase === 'DEPLOY') {
      const updatedQuota = this.getQuotaForTerritory(id);

      this.deployAmount.set(Math.max(1, updatedQuota.remainingAllowed));
    } else if (res.state.phase !== 'DEPLOY') {
      this.clearSelection();
    }
  }

  // ================= ATTACK AND COMBAT REPORT =================

  executeAttack(mode: 'SINGLE' | 'BLITZ', dice?: 1 | 2 | 3): void {
    const fromId = this.sourceId();
    const toId = this.targetId();

    if (!fromId || !toId) {
      return;
    }

    this.dismissedCombatId.set(null);
    const res = this.gateway.dispatch({
      type: 'ATTACK',
      playerId: this.activePlayer().id,
      fromId,
      toId,
      mode,
      attackerDice: dice,
    });

    if (res.state.lastCombat?.conquered || res.state.territories[fromId].armies < 2) {
      this.clearSelection();
    }
  }

  continueAttackFromModal(fromId: TerritoryId, toId: TerritoryId, mode: 'SINGLE' | 'BLITZ'): void {
    this.sourceId.set(fromId);
    this.targetId.set(toId);
    this.executeAttack(mode, 3);
  }

  closeCombatModal(): void {
    const cmb = this.gameState().lastCombat;

    if (cmb) {
      this.dismissedCombatId.set(cmb.id);
    }
  }

  // ================= OCCUPY AND FORTIFY =================

  setOccupyAmount(val: number): void {
    const occ = this.gameState().pendingOccupation;
    const max = occ ? occ.maxArmies : 0;
    const clamped = Math.max(0, Math.min(Math.floor(Number(val) || 0), max));

    this.occupyAmount.set(clamped);
  }

  confirmOccupation(armiesToMove: number): void {
    this.gateway.dispatch({
      type: 'OCCUPY_TERRITORY',
      playerId: this.activePlayer().id,
      armiesToMove,
    });
    this.closeCombatModal();
    this.clearSelection();
  }

  setFortifyAmount(val: number): void {
    const max = this.maxFortifyTransferable();
    const clamped = Math.max(1, Math.min(Math.floor(Number(val) || 1), max));

    this.fortifyAmount.set(clamped);
  }

  executeFortify(armies: number): void {
    const fromId = this.sourceId();
    const toId = this.targetId();

    if (!fromId || !toId) {
      return;
    }

    const res = this.gateway.dispatch({
      type: 'FORTIFY',
      playerId: this.activePlayer().id,
      fromId,
      toId,
      armies,
    });

    if (res.success) {
      // Keeps the source selected so the next friendly neighbor is one click away
      this.sourceId.set(fromId);
      this.targetId.set(null);
      const remaining = Math.max(1, res.state.territories[fromId].armies - 1);

      this.fortifyAmount.set(Math.min(1, remaining));
    }
  }

  tradeCards(cardIds: [string, string, string]): void {
    this.gateway.dispatch({
      type: 'TRADE_CARDS',
      playerId: this.activePlayer().id,
      cardIds,
    });
  }

  endAttackPhase(): void {
    this.clearSelection();
    this.closeCombatModal();
    this.gateway.dispatch({
      type: 'END_ATTACK_PHASE',
      playerId: this.activePlayer().id,
    });
  }

  endTurn(): void {
    this.clearSelection();
    this.closeCombatModal();
    this.gateway.dispatch({
      type: 'END_TURN',
      playerId: this.activePlayer().id,
    });
  }

  restartGame(variant: MapVariant): void {
    this.clearSelection();
    this.closeCombatModal();
    this.gateway.startNewGame(variant);
  }

  clearSelection(): void {
    if (this.gameState().phase === 'FORTIFY' && this.gameState().fortifySourceId) {
      this.sourceId.set(this.gameState().fortifySourceId);
      this.targetId.set(null);

      return;
    }

    this.sourceId.set(null);
    this.targetId.set(null);
  }

  isValidTargetForSource(id: TerritoryId): boolean {
    const src = this.sourceId();

    if (!src || !areTerritoriesAdjacent(this.graph(), src, id)) {
      return false;
    }

    const phase = this.gameState().phase;
    const owner = this.gameState().territories[id].ownerId;
    const activeId = this.activePlayer().id;

    if (phase === 'ATTACK') {
      return owner !== activeId;
    }

    if (phase === 'FORTIFY') {
      return owner === activeId;
    }

    return false;
  }

  isWrapAroundPair(a: TerritoryNode, b: TerritoryNode): boolean {
    return Math.abs(a.centroid.x - b.centroid.x) > 650;
  }

  getArmies(id: TerritoryId): number {
    return this.gameState().territories[id]?.armies ?? 0;
  }

  getTerritoryOwnerId(id: TerritoryId): string {
    return this.gameState().territories[id]?.ownerId ?? '';
  }

  getOwnerColor(id: TerritoryId): string {
    const ownerId = this.gameState().territories[id]?.ownerId;

    return this.getPlayerColorById(ownerId);
  }

  getPlayerColorById(playerId?: string | null): string {
    return this.gameState().players.find((p) => p.id === playerId)?.color ?? '#475569';
  }

  getPlayerName(playerId: string): string {
    return this.gameState().players.find((p) => p.id === playerId)?.name ?? playerId;
  }

  getOwnedCount(playerId: string): number {
    return Object.values(this.gameState().territories).filter((t) => t.ownerId === playerId).length;
  }

  getSymbolIcon(symbol: string): string {
    const icons: Record<string, string> = {
      INFANTRY: '💂',
      CAVALRY: '🐎',
      ARTILLERY: '💣',
      WILD: '⭐',
    };

    return icons[symbol] ?? '🃏';
  }
}
