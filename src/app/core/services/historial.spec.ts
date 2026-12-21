import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { HistorialApiService } from './historial-api';

describe('HistorialApiService', () => {
  let service: HistorialApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(HistorialApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
