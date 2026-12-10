// src/engine/risk-engine.ts
import { areTerritoriesAdjacent, buildMapGraph } from './map/map-graph.helper';
import { MapGraph, MapVariant, TerritoryId } from './map/map.models';
import {
  ActionResult,
  AuctionState,
  CombatReport,
  DEFAULT_GAME_SETTINGS,
  GameSettings,
  DieDuelResult,
  FullGameState,
  GameCommand,
  PlayerConfig,
  PlayerState,
  PlayerViewState,
  TerritoryCard,
  TerritoryState,
} from './models/game.models';
import { createShuffledDeck, getCardTradeBonus, isValidCardSet } from './rules/cards.helper';
import {
  calculateReinforcements,
  getTerritoryDeployQuota,
} from './rules/reinforcements.helper';
import { dealMissions } from './rules/missions.helper';
import {
  claimTerritory,
  createAuction,
  distributeRemainingArmies,
  pickPlayerWithFewestTerritories,
} from './rules/setup.helper';
import { getStartingArmies } from './rules/starting-armies.helper';
import { findWinner } from './rules/victory.helper';
import { SeededRng } from './utils/prng';

/** Mixed into the seed for the first-player stream, so the main stream stays untouched. */
const FIRST_PLAYER_STREAM = 0x5f3759df;
/** Armies a player places per step under ROUND_ROBIN_3 (D4). */
const ROUND_ROBIN_STEP = 3;

/** The pure rules engine: applies GameCommands to a FullGameState (SPEC 8). */
export class RiskEngine {
  private state: FullGameState;
  private graph: MapGraph;

  constructor(initialState: FullGameState) {
    this.state = structuredClone(initialState);
    this.state.deployedThisTurn ??= {};
    this.state.setTradedThisTurn ??= false;
    this.state.firstPlayerIndex ??= 0;
    this.state.setupPlacedThisTurn ??= 0;
    this.state.fortifySourceId ??= null;
    this.state.combatSequence ??= 0;
    this.state.settings = { ...DEFAULT_GAME_SETTINGS, ...this.state.settings };
    this.state.auction ??= null;
    this.state.pendingCapitals ??= {};
    this.state.capitals ??= {};
    this.state.missions ??= {};
    if (this.state.lastCombat) {
      this.state.lastCombat.id ??= 0;
    }
    this.graph = buildMapGraph(this.state.mapVariant);
  }

  static createNewGame(options: {
    mapVariant: MapVariant;
    players: PlayerConfig[];
    seed: number;
    settings?: Partial<GameSettings>;
  }): RiskEngine {
    const seed = options.seed;
    const settings: GameSettings = { ...DEFAULT_GAME_SETTINGS, ...options.settings };
    const rng = new SeededRng(seed);
    const graph = buildMapGraph(options.mapVariant);
    const initialPool = getStartingArmies(options.players.length, options.mapVariant);
    const firstPlayerIndex = new SeededRng(seed ^ FIRST_PLAYER_STREAM).nextInt(
      0,
      options.players.length - 1,
    );

    const players: PlayerState[] = options.players.map((p) => ({
      ...p,
      isEliminated: false,
      eliminatedBy: null,
      reinforcementsAvailable: initialPool,
      conqueredTerritoryThisTurn: false,
      cards: [],
    }));

    const territories = {} as Record<TerritoryId, TerritoryState>;
    for (const node of graph.territoryList) {
      territories[node.id] = { id: node.id, ownerId: null, armies: 0 };
    }

    if (settings.territoryAllocation === 'RANDOM') {
      rng.shuffle(graph.territoryList).forEach((node, idx) => {
        claimTerritory(territories[node.id], players[(firstPlayerIndex + idx) % players.length]);
      });
      // Without setup choices left, the armies are placed now, as older matches did.
      if (settings.initialDeployment === 'AUTOMATIC' && settings.victoryCondition !== 'CAPITAL') {
        distributeRemainingArmies(territories, players, rng);
      }
    }

    const deck = createShuffledDeck(graph, rng);
    const playerIds = players.map((p) => p.id);
    const missions =
      settings.victoryCondition === 'MISSION' ? dealMissions(graph, playerIds, rng) : {};
    const auction: AuctionState | null =
      settings.territoryAllocation === 'ELECTION'
        ? createAuction(rng.shuffle(graph.territoryList.map((t) => t.id)), playerIds)
        : null;

    const initialState: FullGameState = {
      gameId: `risik2-${seed}`,
      mapVariant: options.mapVariant,
      settings,
      rngState: rng.state,
      turnNumber: 1,
      firstPlayerIndex,
      activePlayerIndex: firstPlayerIndex,
      setupPlacedThisTurn: 0,
      phase: 'SETUP_ALLOCATION',
      players,
      territories,
      deployedThisTurn: {},
      fortifySourceId: null,
      deck,
      discardPile: [],
      cardTradesCount: 0,
      setTradedThisTurn: false,
      combatSequence: 0,
      pendingOccupation: null,
      lastCombat: null,
      lastReinforcementBreakdown: null,
      winnerId: null,
      auction,
      pendingCapitals: {},
      capitals: {},
      missions,
    };

    const engine = new RiskEngine(initialState);
    engine.advanceSetup();

    return engine;
  }

  public getFullState(): FullGameState {
    return structuredClone(this.state);
  }

  public getMapGraph(): MapGraph {
    return this.graph;
  }

  /**
   * Projects the state for one viewer: only the viewer's hand stays visible.
   * A null viewer is a spectator and sees no hand at all.
   */
  public getPlayerView(viewerId: string | null): PlayerViewState {
    const { rngState: _, deck, discardPile: __, ...view } = structuredClone(this.state);

    view.players = view.players.map((p) => {
      if (viewerId !== null && p.id === viewerId) return p;
      return {
        ...p,
        cards: p.cards.map((_, idx) => ({
          id: `hidden_${p.id}_${idx}`,
          territoryId: null,
          symbol: 'INFANTRY',
        })),
      };
    });

    const onlyViewer = <T>(entries: Record<string, T>): Record<string, T> =>
      viewerId !== null && entries[viewerId] !== undefined ? { [viewerId]: entries[viewerId] } : {};

    return {
      ...view,
      missions: onlyViewer(view.missions),
      pendingCapitals: onlyViewer(view.pendingCapitals),
      deckCount: deck.length,
    };
  }

  public dispatch(command: GameCommand): ActionResult {
    const error = this.execute(command);

    if (error === null) {
      this.declareImmediateWinner();
    }

    const state = this.getPlayerView(command.playerId);
    return error === null ? { success: true, state } : { success: false, error, state };
  }

  /** Applies the command and returns an error message, or null on success. */
  private execute(command: GameCommand): string | null {
    if (this.state.phase === 'GAME_OVER') {
      return this.fail('La partita è già terminata.');
    }

    // The open auction takes bids from every player, and its clock closes lots.
    if (command.type === 'PLACE_BID') {
      return this.handlePlaceBid(command.playerId, command.raise);
    }

    if (command.type === 'CLOSE_AUCTION_LOT') {
      return this.handleCloseAuctionLot();
    }

    const activePlayer = this.state.players[this.state.activePlayerIndex];
    if (command.playerId !== activePlayer.id) {
      return this.fail(`Non è il turno di ${command.playerId}.`);
    }

    switch (command.type) {
      case 'CLAIM_TERRITORY':
        return this.handleClaimTerritory(command.territoryId);
      case 'CHOOSE_CAPITAL':
        return this.handleChooseCapital(command.territoryId);
      case 'TRADE_CARDS':
        return this.handleTradeCards(command.cardIds);
      case 'DEPLOY_ARMIES':
        return this.state.phase === 'SETUP_DEPLOYMENT'
          ? this.handleSetupDeploy(command.territoryId, command.armies)
          : this.handleDeploy(command.territoryId, command.armies);
      case 'ATTACK':
        return this.handleAttack(command.fromId, command.toId, command.mode, command.attackerDice);
      case 'OCCUPY_TERRITORY':
        return this.handleOccupy(command.armiesToMove);
      case 'END_ATTACK_PHASE':
        return this.handleEndAttackPhase();
      case 'FORTIFY':
        return this.handleFortify(command.fromId, command.toId, command.armies);
      case 'END_TURN':
        return this.handleEndTurn();
    }
  }

  // ================= SETUP (SPEC 4.1) =================

  private isSetupPhase(): boolean {
    return this.state.phase.startsWith('SETUP_');
  }

  /**
   * Moves the setup to its next step: allocation, capital choice, deployment,
   * then the first DEPLOY turn. Called after every setup command.
   */
  private advanceSetup(): void {
    const { settings } = this.state;
    const alive = () => this.playersInTurnOrder();

    if (Object.values(this.state.territories).some((t) => t.ownerId === null)) {
      this.state.phase = 'SETUP_ALLOCATION';
      return;
    }

    this.state.auction = null;
    for (const player of this.state.players) {
      const ownsAny = Object.values(this.state.territories).some((t) => t.ownerId === player.id);
      if (!ownsAny) {
        player.isEliminated = true;
        player.reinforcementsAvailable = 0;
      }
    }

    if (settings.victoryCondition === 'CAPITAL' && Object.keys(this.state.capitals).length === 0) {
      const next = alive().find((p) => !this.state.pendingCapitals[p.id]);
      if (next) {
        this.state.phase = 'SETUP_CAPITAL';
        this.state.activePlayerIndex = this.state.players.indexOf(next);
        return;
      }
      this.state.capitals = { ...this.state.pendingCapitals };
      this.state.pendingCapitals = {};
    }

    const withPool = alive().find((p) => p.reinforcementsAvailable > 0);
    if (withPool && settings.initialDeployment !== 'AUTOMATIC') {
      this.state.phase = 'SETUP_DEPLOYMENT';
      this.state.activePlayerIndex = this.state.players.indexOf(withPool);
      this.state.setupPlacedThisTurn = 0;
      return;
    }
    if (withPool) {
      const rng = new SeededRng(this.state.rngState);
      distributeRemainingArmies(this.state.territories, this.state.players, rng);
      this.state.rngState = rng.state;
    }

    this.startFirstTurn();
  }

  /** Living players, starting from the first player (D9). */
  private playersInTurnOrder(): PlayerState[] {
    const { players, firstPlayerIndex } = this.state;
    const rotated = [...players.slice(firstPlayerIndex), ...players.slice(0, firstPlayerIndex)];

    return rotated.filter((p) => !p.isEliminated);
  }

  private startFirstTurn(): void {
    const [first] = this.playersInTurnOrder();
    const breakdown = calculateReinforcements(this.graph, this.state.territories, first.id);

    for (const player of this.state.players) {
      player.reinforcementsAvailable = 0;
    }
    first.reinforcementsAvailable = breakdown.totalArmies;
    this.state.activePlayerIndex = this.state.players.indexOf(first);
    this.state.turnNumber = 1;
    this.state.phase = 'DEPLOY';
    this.state.deployedThisTurn = {};
    this.state.setTradedThisTurn = false;
    this.state.lastReinforcementBreakdown = breakdown;
  }

  /** The next player in turn order, skipping eliminated players. */
  private passToNextPlayer(): void {
    const total = this.state.players.length;
    let next = this.state.activePlayerIndex;

    do {
      next = (next + 1) % total;
    } while (this.state.players[next].isEliminated);
    this.state.activePlayerIndex = next;
  }

  private handleClaimTerritory(territoryId: TerritoryId): string | null {
    if (
      this.state.phase !== 'SETUP_ALLOCATION' ||
      this.state.settings.territoryAllocation !== 'GRAB'
    ) {
      return this.fail('Puoi scegliere un territorio solo durante l’assegnazione GRAB.');
    }

    const territory = this.state.territories[territoryId];
    if (!territory || territory.ownerId !== null) {
      return this.fail('Il territorio è già stato preso.');
    }

    claimTerritory(territory, this.state.players[this.state.activePlayerIndex]);
    this.passToNextPlayer();
    this.advanceSetup();

    return this.ok();
  }

  private handlePlaceBid(playerId: string, raise: number): string | null {
    const auction = this.state.auction;
    if (this.state.phase !== 'SETUP_ALLOCATION' || !auction) {
      return this.fail('Nessuna asta in corso.');
    }
    if (raise !== 5 && raise !== 10) {
      return this.fail('Puoi rilanciare solo di 5 o 10 punti.');
    }

    const player = this.state.players.find((p) => p.id === playerId);
    if (!player || player.isEliminated) {
      return this.fail('Giocatore non valido.');
    }
    if (auction.highBidderId === playerId) {
      return this.fail('Sei già il miglior offerente.');
    }

    const bid = auction.highBid + raise;
    if (bid > (auction.budgets[playerId] ?? 0)) {
      return this.fail('Punti insufficienti per questa offerta.');
    }

    auction.highBid = bid;
    auction.highBidderId = playerId;

    return this.ok();
  }

  /**
   * Closes the current lot. The high bidder pays and takes the territory; an
   * unsold lot goes back to the queue once, then to the player with fewest territories.
   */
  private handleCloseAuctionLot(): string | null {
    const auction = this.state.auction;
    if (this.state.phase !== 'SETUP_ALLOCATION' || !auction) {
      return this.fail('Nessuna asta in corso.');
    }

    const lotId = auction.currentTerritoryId;
    const winner = this.state.players.find((p) => p.id === auction.highBidderId);

    if (winner) {
      auction.budgets[winner.id] -= auction.highBid;
      claimTerritory(this.state.territories[lotId], winner);
    } else if (!auction.requeued.includes(lotId)) {
      auction.requeued.push(lotId);
      auction.queue.push(lotId);
    } else {
      const rng = new SeededRng(this.state.rngState);
      const players = this.state.players.filter((p) => !p.isEliminated);
      claimTerritory(
        this.state.territories[lotId],
        pickPlayerWithFewestTerritories(this.state.territories, players, rng),
      );
      this.state.rngState = rng.state;
    }

    const next = auction.queue.shift();
    auction.highBid = 0;
    auction.highBidderId = null;
    if (next) {
      auction.currentTerritoryId = next;
    }
    this.advanceSetup();

    return this.ok();
  }

  private handleChooseCapital(territoryId: TerritoryId): string | null {
    if (this.state.phase !== 'SETUP_CAPITAL') {
      return this.fail('Non è il momento di scegliere la capitale.');
    }

    const player = this.state.players[this.state.activePlayerIndex];
    if (this.state.territories[territoryId]?.ownerId !== player.id) {
      return this.fail('La capitale deve essere un tuo territorio.');
    }

    this.state.pendingCapitals[player.id] = territoryId;
    this.advanceSetup();

    return this.ok();
  }

  private handleSetupDeploy(territoryId: TerritoryId, armies: number): string | null {
    const player = this.state.players[this.state.activePlayerIndex];
    const territory = this.state.territories[territoryId];

    if (!territory || territory.ownerId !== player.id) {
      return this.fail('Puoi schierare armate solo sui tuoi territori.');
    }

    const stepLeft =
      this.state.settings.initialDeployment === 'ROUND_ROBIN_3'
        ? ROUND_ROBIN_STEP - this.state.setupPlacedThisTurn
        : player.reinforcementsAvailable;
    const count = Math.min(Math.floor(armies), stepLeft, player.reinforcementsAvailable);

    if (count <= 0) {
      return this.fail('Inserisci un numero di armate maggiore di zero.');
    }

    territory.armies += count;
    player.reinforcementsAvailable -= count;

    if (this.state.settings.initialDeployment === 'ROUND_ROBIN_3') {
      this.state.setupPlacedThisTurn += count;

      if (
        this.state.setupPlacedThisTurn >= ROUND_ROBIN_STEP ||
        player.reinforcementsAvailable === 0
      ) {
        this.passSetupStep();
      }

      return this.ok();
    }

    if (player.reinforcementsAvailable === 0) {
      this.advanceSetup();
    }

    return this.ok();
  }

  /**
   * Ends a ROUND_ROBIN_3 step: the next player with armies left places next,
   * and the setup ends when no pool is left (D4).
   */
  private passSetupStep(): void {
    this.state.setupPlacedThisTurn = 0;
    const total = this.state.players.length;

    for (let offset = 1; offset <= total; offset++) {
      const index = (this.state.activePlayerIndex + offset) % total;
      const candidate = this.state.players[index];

      if (!candidate.isEliminated && candidate.reinforcementsAvailable > 0) {
        this.state.activePlayerIndex = index;

        return;
      }
    }

    this.advanceSetup();
  }

  /** Every goal ends the match as soon as it is met, outside the setup (D15). */
  private declareImmediateWinner(): void {
    if (this.state.phase === 'GAME_OVER' || this.isSetupPhase()) {
      return;
    }

    const winnerId = findWinner(this.state, this.graph);

    if (winnerId !== null) {
      this.declareWinner(winnerId);
    }
  }

  private declareWinner(playerId: string): void {
    this.state.winnerId = playerId;
    this.state.phase = 'GAME_OVER';
    this.state.pendingOccupation = null;
  }

  // ================= HANDLER DELLE FASI =================

  private handleTradeCards(cardIds: [string, string, string]): string | null {
    if (this.state.phase !== 'DEPLOY') {
      return this.fail('Puoi giocare un Tris di carte solo nella fase di Rinforzo.');
    }
    if (this.state.setTradedThisTurn) {
      return this.fail('Hai già giocato un Tris in questo turno.');
    }

    const player = this.state.players[this.state.activePlayerIndex];
    const selectedCards = cardIds
      .map((id) => player.cards.find((c) => c.id === id))
      .filter((c): c is TerritoryCard => Boolean(c));

    if (selectedCards.length !== 3) {
      return this.fail('Devi selezionare 3 carte valide dalla tua mano.');
    }

    const tuple: [TerritoryCard, TerritoryCard, TerritoryCard] = [
      selectedCards[0],
      selectedCards[1],
      selectedCards[2],
    ];

    const mode = this.state.settings.cardTradeMode;
    if (!isValidCardSet(tuple, mode)) {
      return this.fail(
        mode === 'FIXED_SET'
          ? 'Combinazione non valida: servono 3 simboli uguali, 3 diversi o un Jolly con 2 uguali.'
          : 'Combinazione non valida: servono 3 simboli uguali, 3 diversi o un Jolly.',
      );
    }

    const bonusArmies = getCardTradeBonus(mode, this.state.cardTradesCount, tuple);
    this.state.cardTradesCount += 1;
    this.state.setTradedThisTurn = true;
    player.reinforcementsAvailable += bonusArmies;

    for (const card of tuple) {
      if (card.territoryId && this.state.territories[card.territoryId]?.ownerId === player.id) {
        this.state.territories[card.territoryId].armies += 2;
      }
    }

    const idSet = new Set(cardIds);
    player.cards = player.cards.filter((c) => !idSet.has(c.id));
    this.state.discardPile.push(...tuple);

    return this.ok();
  }

  private handleDeploy(territoryId: TerritoryId, armies: number): string | null {
    if (this.state.phase !== 'DEPLOY') {
      return this.fail('Puoi piazzare rinforzi solo nella fase di Rinforzo.');
    }
    const player = this.state.players[this.state.activePlayerIndex];

    const territory = this.state.territories[territoryId];
    if (!territory || territory.ownerId !== player.id) {
      return this.fail('Puoi piazzare rinforzi solo sui tuoi territori.');
    }

    let allowed = player.reinforcementsAvailable;

    if (this.state.settings.deployCap === 'FRIENDLY_NEIGHBORS') {
      const quota = getTerritoryDeployQuota(
        this.graph,
        this.state.territories,
        this.state.deployedThisTurn,
        territoryId,
        player.id,
        player.reinforcementsAvailable,
      );

      if (quota.remainingAllowed <= 0) {
        return this.fail(
          `Limite raggiunto per ${this.graph.territories[territoryId].name}: max ${quota.maxPerTurn} armate in questo turno (1 + ${quota.friendlyNeighborsCount} territori amici confinanti).`,
        );
      }

      allowed = quota.remainingAllowed;
    }

    const requested = Math.floor(armies);
    if (requested <= 0) {
      return this.fail('Inserisci un numero di armate maggiore di zero.');
    }

    const count = Math.min(requested, allowed, player.reinforcementsAvailable);

    territory.armies += count;
    player.reinforcementsAvailable -= count;
    this.state.deployedThisTurn[territoryId] =
      (this.state.deployedThisTurn[territoryId] ?? 0) + count;

    if (player.reinforcementsAvailable === 0) {
      this.state.phase = 'ATTACK';
    }

    return this.ok();
  }

  private handleAttack(
    fromId: TerritoryId,
    toId: TerritoryId,
    mode: 'SINGLE' | 'BLITZ',
    requestedDice?: 1 | 2 | 3,
  ): string | null {
    if (this.state.phase !== 'ATTACK') {
      return this.fail('Non sei nella fase di Attacco.');
    }

    const player = this.state.players[this.state.activePlayerIndex];
    const from = this.state.territories[fromId];
    const to = this.state.territories[toId];

    if (!from || !to) return this.fail('Territorio non valido.');
    if (from.ownerId !== player.id) return this.fail('Il territorio attaccante non è tuo.');
    if (to.ownerId === player.id) return this.fail('Non puoi attaccare un tuo territorio.');
    if (!areTerritoriesAdjacent(this.graph, fromId, toId)) {
      return this.fail('I due territori non sono confinanti.');
    }
    if (from.armies < 2) {
      return this.fail('Servono almeno 2 armate per attaccare.');
    }

    const defenderPlayerId = to.ownerId;
    if (defenderPlayerId === null) return this.fail('Territorio non valido.');
    const rng = new SeededRng(this.state.rngState);
    let totalAttackerLosses = 0;
    let totalDefenderLosses = 0;
    let lastAttackerRolls: number[] = [];
    let lastDefenderRolls: number[] = [];
    let lastDiceDuels: DieDuelResult[] = [];
    let roundsFought = 0;
    let lastUsedAttackerDice = 1;

    const executeSingleRound = () => {
      const maxAttackerDice = Math.min(3, from.armies - 1) as 1 | 2 | 3;
      const aDice =
        mode === 'BLITZ'
          ? maxAttackerDice
          : (Math.min(requestedDice ?? maxAttackerDice, maxAttackerDice) as 1 | 2 | 3);

      // Difesa fino a 3 dadi se ha 3+ unità
      const dDice = Math.min(3, to.armies) as 1 | 2 | 3;

      lastUsedAttackerDice = aDice;

      lastAttackerRolls = Array.from({ length: aDice }, () => rng.rollDie(6)).sort((a, b) => b - a);
      lastDefenderRolls = Array.from({ length: dDice }, () => rng.rollDie(6)).sort((a, b) => b - a);

      lastDiceDuels = [];
      const comparisons = Math.min(lastAttackerRolls.length, lastDefenderRolls.length);
      for (let i = 0; i < comparisons; i++) {
        const attackerWon = lastAttackerRolls[i] > lastDefenderRolls[i];
        lastDiceDuels.push({
          attackerRoll: lastAttackerRolls[i],
          defenderRoll: lastDefenderRolls[i],
          attackerWon,
        });

        if (attackerWon) {
          to.armies -= 1;
          totalDefenderLosses += 1;
        } else {
          from.armies -= 1;
          totalAttackerLosses += 1;
        }
      }
      roundsFought++;
    };

    if (mode === 'SINGLE') {
      executeSingleRound();
    } else {
      while (from.armies > 1 && to.armies > 0) {
        executeSingleRound();
      }
    }

    this.state.rngState = rng.state;
    const conquered = to.armies === 0;

    if (conquered) {
      to.ownerId = player.id;
      player.conqueredTerritoryThisTurn = true;

      const minMove = Math.min(lastUsedAttackerDice, from.armies - 1);
      const maxMove = from.armies - 1;

      if (minMove === maxMove) {
        from.armies -= minMove;
        to.armies = minMove;
      } else {
        from.armies -= minMove;
        to.armies = minMove;
        this.state.phase = 'OCCUPY';
        this.state.pendingOccupation = {
          fromId,
          toId,
          minArmies: 0,
          maxArmies: from.armies - 1,
        };
      }

      this.checkPlayerElimination(defenderPlayerId, player);
      if (this.state.phase === 'ATTACK') {
        this.resumeAttackAfterConquest();
      }
    }

    this.state.combatSequence += 1;
    const report: CombatReport = {
      id: this.state.combatSequence,
      fromId,
      toId,
      attackerPlayerId: player.id,
      defenderPlayerId,
      attackerRolls: lastAttackerRolls,
      defenderRolls: lastDefenderRolls,
      diceDuels: lastDiceDuels,
      attackerLosses: totalAttackerLosses,
      defenderLosses: totalDefenderLosses,
      attackerRemainingArmies: from.armies,
      defenderRemainingArmies: to.armies,
      conquered,
      roundsFought,
    };
    this.state.lastCombat = report;

    return this.ok();
  }

  private handleOccupy(additionalArmies: number): string | null {
    if (this.state.phase !== 'OCCUPY' || !this.state.pendingOccupation) {
      return this.fail('Nessuna occupazione in sospeso.');
    }

    const { fromId, toId, maxArmies } = this.state.pendingOccupation;
    const moveCount = Math.max(0, Math.min(Math.floor(additionalArmies), maxArmies));

    this.state.territories[fromId].armies -= moveCount;
    this.state.territories[toId].armies += moveCount;

    if (this.state.lastCombat) {
      this.state.lastCombat.attackerRemainingArmies = this.state.territories[fromId].armies;
      this.state.lastCombat.defenderRemainingArmies = this.state.territories[toId].armies;
    }

    this.state.pendingOccupation = null;
    this.resumeAttackAfterConquest();

    return this.ok();
  }

  private handleEndAttackPhase(): string | null {
    if (this.state.phase !== 'ATTACK') {
      return this.fail('Puoi passare alla fortificazione solo dalla fase di Attacco.');
    }
    this.state.phase = 'FORTIFY';
    this.state.fortifySourceId = null;
    return this.ok();
  }

  /**
   * Spostamento Tattico Risk II:
   * Una volta scelto il territorio di origine (fromId), puoi trasferire armate
   * verso PIÙ territori confinanti in tuo possesso nello stesso turno, purché
   * rimanga almeno 1 armata nel territorio di origine.
   */
  private handleFortify(fromId: TerritoryId, toId: TerritoryId, armies: number): string | null {
    if (this.state.phase !== 'FORTIFY') {
      return this.fail('Non sei nella fase di Spostamento Strategico.');
    }

    if (this.state.fortifySourceId && this.state.fortifySourceId !== fromId) {
      const lockedName = this.graph.territories[this.state.fortifySourceId]?.name;
      return this.fail(
        `In questo turno hai già iniziato lo spostamento tattico da ${lockedName}. Puoi inviare altre truppe a più territori confinanti ma solo partendo da ${lockedName}.`,
      );
    }

    const player = this.state.players[this.state.activePlayerIndex];
    const from = this.state.territories[fromId];
    const to = this.state.territories[toId];

    if (!from || !to || from.ownerId !== player.id || to.ownerId !== player.id) {
      return this.fail('Entrambi i territori devono appartenerti.');
    }
    if (!areTerritoriesAdjacent(this.graph, fromId, toId)) {
      return this.fail('I territori devono essere confinanti per lo spostamento.');
    }
    if (from.armies < 2) {
      return this.fail('Deve rimanere almeno 1 armata nel territorio di origine.');
    }

    const requested = Math.floor(armies);
    if (requested <= 0) {
      return this.fail('Seleziona almeno 1 armata da trasferire.');
    }

    const count = Math.min(requested, from.armies - 1);
    from.armies -= count;
    to.armies += count;

    // Vincola il territorio di origine per eventuali ulteriori trasferimenti in questo turno
    this.state.fortifySourceId = fromId;

    return this.ok();
  }

  private handleEndTurn(): string | null {
    if (this.state.phase === 'DEPLOY' || this.state.phase === 'OCCUPY' || this.isSetupPhase()) {
      return this.fail('Completa prima la fase corrente.');
    }

    const currentPlayer = this.state.players[this.state.activePlayerIndex];

    if (currentPlayer.conqueredTerritoryThisTurn) {
      this.drawCardForPlayer(currentPlayer);
    }

    const totalPlayers = this.state.players.length;
    let nextIdx = this.state.activePlayerIndex;

    do {
      nextIdx = (nextIdx + 1) % totalPlayers;
      if (nextIdx === this.state.firstPlayerIndex) {
        this.state.turnNumber += 1;
      }
    } while (this.state.players[nextIdx].isEliminated);

    this.state.activePlayerIndex = nextIdx;
    const nextPlayer = this.state.players[nextIdx];
    nextPlayer.conqueredTerritoryThisTurn = false;

    const breakdown = calculateReinforcements(
      this.graph,
      this.state.territories,
      nextPlayer.id,
    );
    nextPlayer.reinforcementsAvailable = breakdown.totalArmies;
    this.state.lastReinforcementBreakdown = breakdown;
    this.state.deployedThisTurn = {};
    this.state.setTradedThisTurn = false;
    this.state.fortifySourceId = null;
    this.state.lastCombat = null;
    this.state.phase = 'DEPLOY';

    return this.ok();
  }

  private drawCardForPlayer(player: PlayerState): void {
    if (this.state.deck.length === 0 && this.state.discardPile.length > 0) {
      const rng = new SeededRng(this.state.rngState);
      this.state.deck = rng.shuffle(this.state.discardPile);
      this.state.discardPile = [];
      this.state.rngState = rng.state;
    }

    const card = this.state.deck.pop();
    if (card) {
      player.cards.push(card);
    }
  }

  private checkPlayerElimination(defeatedPlayerId: string, conqueror: PlayerState): void {
    const stillOwnsAny = this.graph.territoryList.some(
      (t) => this.state.territories[t.id].ownerId === defeatedPlayerId,
    );

    if (!stillOwnsAny) {
      const eliminated = this.state.players.find((p) => p.id === defeatedPlayerId);
      if (eliminated && !eliminated.isEliminated) {
        eliminated.isEliminated = true;
        eliminated.eliminatedBy = conqueror.id;
        conqueror.cards.push(...eliminated.cards);
        eliminated.cards = [];
      }
    }

    const alivePlayers = this.state.players.filter((p) => !p.isEliminated);
    if (alivePlayers.length === 1) {
      this.declareWinner(alivePlayers[0].id);
    }
  }

  /**
   * After a conquest the attack goes on. Inherited cards wait for the next turn,
   * whatever the hand size (D14).
   */
  private resumeAttackAfterConquest(): void {
    if (this.state.phase === 'GAME_OVER') return;
    this.state.phase = 'ATTACK';
  }

  private ok(): null {
    return null;
  }

  private fail(error: string): string {
    return error;
  }
}
