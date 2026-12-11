import { TurnPhase, VictoryCondition } from '@engine/models/game.models';
import { MessageKey } from '@app/i18n/translate';
import { MapView } from '@app/map-art/map-view-paint';

/** Catalog key of each victory goal, shared with the lobby options. */
export const VICTORY_LABELS: Record<VictoryCondition, MessageKey> = {
  DOMINATION_100: 'settings.victoryCondition.DOMINATION_100',
  DOMINATION_80: 'settings.victoryCondition.DOMINATION_80',
  DOMINATION_60: 'settings.victoryCondition.DOMINATION_60',
  MISSION: 'settings.victoryCondition.MISSION',
  CAPITAL: 'settings.victoryCondition.CAPITAL',
};

/** Catalog key of each phase label in the HUD. */
export const PHASE_LABELS: Record<TurnPhase, MessageKey> = {
  SETUP_ALLOCATION: 'phases.SETUP_ALLOCATION',
  SETUP_CAPITAL: 'phases.SETUP_CAPITAL',
  SETUP_DEPLOYMENT: 'phases.SETUP_DEPLOYMENT',
  DEPLOY: 'phases.DEPLOY',
  ATTACK: 'phases.ATTACK',
  OCCUPY: 'phases.OCCUPY',
  FORTIFY: 'phases.FORTIFY',
  GAME_OVER: 'phases.GAME_OVER',
};

/** Catalog key of each map view in the HUD switch. */
export const MAP_VIEW_LABELS: Record<MapView, MessageKey> = {
  POLITICAL: 'mapView.POLITICAL',
  CONTINENTS: 'mapView.CONTINENTS',
  BORDER_THREAT: 'mapView.BORDER_THREAT',
  TROOP_STRENGTH: 'mapView.TROOP_STRENGTH',
  CARDS_HELD: 'mapView.CARDS_HELD',
};
