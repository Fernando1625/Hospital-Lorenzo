import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { ServiciosMedicos } from './servicios-medicos';

describe('ServiciosMedicos', () => {
  let service: ServiciosMedicos;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(ServiciosMedicos);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
