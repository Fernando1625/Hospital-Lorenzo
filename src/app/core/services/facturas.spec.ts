import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { FacturasApiService } from './facturas-api';

describe('FacturasApiService', () => {
  let service: FacturasApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(FacturasApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
