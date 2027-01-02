import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Login } from './login';

describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      imports: [Login],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('ofrece recuperacion asistida sin solicitar credenciales ni enviar correos', () => {
    fixture.detectChanges();
    const detalles = fixture.nativeElement.querySelector('.recuperacion') as HTMLDetailsElement;
    expect(detalles.querySelector('summary')?.textContent).toContain('¿Olvidaste tu contraseña?');
    expect(detalles.textContent).toContain('verificará tu identidad');
    expect(detalles.querySelector('input')).toBeNull();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
