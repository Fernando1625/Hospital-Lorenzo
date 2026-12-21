import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { MedicosApiService } from './medicos-api';

describe('MedicosApiService', () => {
  let service: MedicosApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(MedicosApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
