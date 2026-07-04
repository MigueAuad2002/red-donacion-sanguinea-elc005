import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RegistrarAdministrativo } from './registrar-administrativo';

describe('RegistrarAdministrativo', () => {
  let component: RegistrarAdministrativo;
  let fixture: ComponentFixture<RegistrarAdministrativo>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegistrarAdministrativo],
    }).compileComponents();

    fixture = TestBed.createComponent(RegistrarAdministrativo);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
