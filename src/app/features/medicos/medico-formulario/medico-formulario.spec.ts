import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MedicoFormulario } from './medico-formulario';

describe('MedicoFormulario', () => {
  let component: MedicoFormulario;
  let fixture: ComponentFixture<MedicoFormulario>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      imports: [MedicoFormulario],
    }).compileComponents();

    fixture = TestBed.createComponent(MedicoFormulario);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
