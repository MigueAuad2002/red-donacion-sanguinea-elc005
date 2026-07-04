import { TestBed } from '@angular/core/testing';

import { RegistrarAdministrativo } from './registrar-administrativo';

describe('RegistrarAdministrativo', () => {
  let service: RegistrarAdministrativo;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RegistrarAdministrativo);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
