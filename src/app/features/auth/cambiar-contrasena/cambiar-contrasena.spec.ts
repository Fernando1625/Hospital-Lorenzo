import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { API_URL } from '../../../core/config/api';
import { tienePermiso } from '../../../core/config/permisos';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { SesionService } from '../../../core/services/sesion';
import { Login } from '../login/login';
import { CambiarContrasena } from './cambiar-contrasena';

describe('CambiarContrasena', () => {
  let fixture: ComponentFixture<CambiarContrasena>;
  let component: CambiarContrasena;
  let http: HttpTestingController;
  let sesion: SesionService;

  const ruta = `${API_URL}/auth/change-password`;
  const actual = 'Clave anterior de prueba';
  const nueva = 'Nueva frase segura de prueba';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CambiarContrasena],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: Login }]),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    sesion = TestBed.inject(SesionService);
    sesion.iniciarSesion('usuario-prueba', actual).subscribe();
    http.expectOne(`${API_URL}/auth/login`).flush({
      exito: true,
      datos: {
        usuario: {
          id: 1, nombres: 'Usuario', apellidos: 'Prueba', nombreUsuario: 'usuario-prueba',
          correo: 'prueba@example.invalid', rol: 'Médico', estado: true,
        },
        accessToken: 'token-ficticio',
        refreshToken: 'refresh-ficticio',
        tipoToken: 'Bearer',
        expiraSesion: '2099-01-01T00:00:00Z',
      },
    });

    fixture = TestBed.createComponent(CambiarContrasena);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('permite la cuenta personal a los cuatro roles, no a una cuenta sin rol', () => {
    expect(tienePermiso('Administrador', 'cuenta')).toBe(true);
    expect(tienePermiso('Médico', 'cuenta')).toBe(true);
    expect(tienePermiso('Recepción', 'cuenta')).toBe(true);
    expect(tienePermiso('Facturación', 'cuenta')).toBe(true);
    expect(tienePermiso(null, 'cuenta')).toBe(false);
    expect(tienePermiso('Recepción', 'usuarios')).toBe(false);
  });

  it('no envía contraseñas que no coinciden', () => {
    component.formulario.setValue({
      contrasenaActual: actual,
      nuevaContrasena: nueva,
      confirmarContrasena: 'otra contraseña de prueba',
    });
    component.guardar();
    http.expectNone(ruta);
    expect(component.mensajeError()).toContain('no coinciden');
  });

  it('rechaza contraseñas cortas, mayores de 72 bytes o iguales a la actual', () => {
    for (const valor of ['corta', 'á'.repeat(37), actual, ' '.repeat(15)]) {
      component.formulario.setValue({
        contrasenaActual: actual,
        nuevaContrasena: valor,
        confirmarContrasena: valor,
      });
      component.guardar();
      http.expectNone(ruta);
      expect(component.mensajeError()).not.toBe('');
    }
  });

  it('conserva la sesión y no reintenta si la contraseña actual es incorrecta', () => {
    component.formulario.setValue({
      contrasenaActual: actual,
      nuevaContrasena: nueva,
      confirmarContrasena: nueva,
    });
    component.guardar();
    const consulta = http.expectOne(ruta);
    expect(consulta.request.method).toBe('POST');
    expect(consulta.request.headers.get('Authorization')).toBe('Bearer token-ficticio');
    expect(consulta.request.body).toEqual({ contrasenaActual: actual, nuevaContrasena: nueva });
    consulta.flush(
      { exito: false, codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Credenciales incorrectas' },
      { status: 401, statusText: 'Unauthorized' },
    );
    http.expectNone(`${API_URL}/auth/refresh`);
    http.expectNone(ruta);
    expect(sesion.sesionIniciada()).toBe(true);
    expect(component.mensajeError()).toBe('Credenciales incorrectas');
    expect(component.formulario.controls.contrasenaActual.value).toBe('');
  });

  it('cierra la sesión local y limpia el formulario al confirmar el cambio', async () => {
    component.formulario.setValue({
      contrasenaActual: actual,
      nuevaContrasena: nueva,
      confirmarContrasena: nueva,
    });
    component.guardar();
    component.guardar();
    const consulta = http.expectOne(ruta);
    consulta.flush({ exito: true, mensaje: 'Contrasena actualizada' });
    await fixture.whenStable();
    expect(sesion.sesionIniciada()).toBe(false);
    expect(sesion.obtenerAccessToken()).toBeNull();
    expect(sesion.avisoCambioContrasena()).toBe(true);
    expect(component.formulario.getRawValue()).toEqual({
      contrasenaActual: '', nuevaContrasena: '', confirmarContrasena: '',
    });
  });
});
