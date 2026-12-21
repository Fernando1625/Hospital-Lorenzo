import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FacturaDetalle } from './facturas-detalle';

describe('FacturaDetalle', () => {
  let component: FacturaDetalle;
  let fixture: ComponentFixture<FacturaDetalle>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      imports: [FacturaDetalle],
    }).compileComponents();

    fixture = TestBed.createComponent(FacturaDetalle);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
