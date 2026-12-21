import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MedicoDetalle } from './medico-detalle';

describe('MedicoDetalle', () => {
  let component: MedicoDetalle;
  let fixture: ComponentFixture<MedicoDetalle>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      imports: [MedicoDetalle],
    }).compileComponents();

    fixture = TestBed.createComponent(MedicoDetalle);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
