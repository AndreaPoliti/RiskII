import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameStorageService } from '@services/storage/game-storage.service';
import { FakeGameStorage } from '@services/storage/fake-game-storage';
import { HudComponent } from './hud';

describe('HudComponent map views', () => {
  let fixture: ComponentFixture<HudComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HudComponent],
      providers: [{ provide: GameStorageService, useClass: FakeGameStorage }],
    }).compileComponents();
    fixture = TestBed.createComponent(HudComponent);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  it('offers the five views as a radio group, Political first and checked', () => {
    const radios = [
      ...element.querySelectorAll<HTMLInputElement>('[data-part="view-switch"] input'),
    ];
    expect(radios.map((r) => r.value)).toEqual([
      'POLITICAL',
      'CONTINENTS',
      'BORDER_THREAT',
      'TROOP_STRENGTH',
      'CARDS_HELD',
    ]);
    expect(radios[0].checked).toBe(true);
  });

  it('updates the bound view when a radio is chosen', async () => {
    const radio = element.querySelector<HTMLInputElement>('input[value="BORDER_THREAT"]')!;
    radio.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.mapView()).toBe('BORDER_THREAT');
  });
});
