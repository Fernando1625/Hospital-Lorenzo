import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { HorariosApiService } from './horarios-api';

describe('HorariosApiService', () => {
  let service: HorariosApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(HorariosApiService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
