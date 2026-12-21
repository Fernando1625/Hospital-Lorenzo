import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { PacientesApiService } from './pacientes-api';

describe('PacientesApiService', () => {
  let service: PacientesApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(PacientesApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
