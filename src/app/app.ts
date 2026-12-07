import { Component, inject } from '@angular/core';
import { MapBoardComponent } from './components/map-board/map-board';
import { GameLobbyComponent } from './components/game-lobby/game-lobby.component';
import { HotSeatHandoffComponent } from './components/hot-seat-handoff/hot-seat-handoff.component';
import { LocalSessionGateway } from '@services/gateway/local-session.gateway';

@Component({
  imports: [MapBoardComponent, GameLobbyComponent, HotSeatHandoffComponent],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  readonly gateway = inject(LocalSessionGateway);
}
