import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { MapBoardComponent } from './map-board';

describe('MapBoardComponent', () => {
  let component: MapBoardComponent;
  let fixture: ComponentFixture<MapBoardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapBoardComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();

    fixture = TestBed.createComponent(MapBoardComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
