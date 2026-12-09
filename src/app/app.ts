import { Component, inject } from '@angular/core';
import { MapBoardComponent } from './components/map-board/map-board';
import { GameLobbyComponent } from './components/game-lobby/game-lobby.component';
import { HotSeatHandoffComponent } from './components/hot-seat-handoff/hot-seat-handoff.component';
import { GAME_SESSION_GATEWAY } from '@services/gateway/game-session.gateway';
import { PlayerColorSheetService } from '@services/ui/player-color-sheet.service';

@Component({
  imports: [MapBoardComponent, GameLobbyComponent, HotSeatHandoffComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  readonly gateway = inject(GAME_SESSION_GATEWAY);

  constructor() {
    // Created once here so player colors reach CSS for the whole app.
    inject(PlayerColorSheetService);
  }
}
