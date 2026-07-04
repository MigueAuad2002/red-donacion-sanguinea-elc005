import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EmergenciasRegistrar } from './emergencias-registrar';

describe('EmergenciasRegistrar', () => {
  let component: EmergenciasRegistrar;
  let fixture: ComponentFixture<EmergenciasRegistrar>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmergenciasRegistrar],
    }).compileComponents();

    fixture = TestBed.createComponent(EmergenciasRegistrar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
