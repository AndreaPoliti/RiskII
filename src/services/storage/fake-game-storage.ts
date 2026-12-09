// src/services/storage/fake-game-storage.ts
import { FullGameState } from '@engine/models/game.models';
import { SavedGameRecord } from './game-storage.service';

/** In-memory test double for GameStorageService: jsdom has no IndexedDB. */
export class FakeGameStorage {
  readonly records = new Map<string, SavedGameRecord>();

  async saveAutosave(state: FullGameState): Promise<void> {
    this.records.set('autosave', this.toRecord('autosave', 'Salvataggio Automatico', state));
  }

  async saveManualSlot(title: string, state: FullGameState): Promise<void> {
    const id = `save-${this.records.size}`;
    this.records.set(id, this.toRecord(id, title, state));
  }

  async getAllSaves(): Promise<SavedGameRecord[]> {
    return [...this.records.values()];
  }

  async deleteSave(id: string): Promise<void> {
    this.records.delete(id);
  }

  private toRecord(id: string, title: string, state: FullGameState): SavedGameRecord {
    return {
      id,
      title,
      updatedAt: 0,
      turnNumber: state.turnNumber,
      mapVariant: state.mapVariant,
      activePlayerName: state.players[state.activePlayerIndex]?.name ?? '',
      playersCount: state.players.length,
      fullState: structuredClone(state),
    };
  }
}
