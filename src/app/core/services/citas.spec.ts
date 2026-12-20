import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { CitasApiService } from './citas-api';

describe('CitasApiService', () => {
  let service: CitasApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(CitasApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
