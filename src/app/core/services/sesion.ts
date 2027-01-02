import { Injectable, computed, signal, inject } from '@angular/core';

import { Observable, map, catchError, finalize, shareReplay, throwError, timeout, of } from 'rxjs';

import { Usuario } from '../../shared/models/usuario.model';
import { Auth, DatosSesion } from './auth';

@Injectable({
  providedIn: 'root',
})
export class SesionService {
  private readonly auth = inject(Auth);

  private readonly datosSesion = signal<DatosSesion | null>(null);

  private renovacion: Observable<string> | null = null;

  private version = 0;

  readonly avisoCierre = signal('');
  readonly avisoCambioContrasena = signal(false);

  readonly usuarioActual = computed<Usuario | null>(() => this.datosSesion()?.usuario ?? null);

  readonly sesionIniciada = computed(() => this.usuarioActual()?.estado === true);

  obtenerAccessToken(): string | null {
    return this.datosSesion()?.accessToken ?? null;
  }

  obtenerVersion(): number {
    return this.version;
  }

  iniciarSesion(identificador: string, contrasena: string): Observable<Usuario> {
    this.version++;

    const versionActual = this.version;

    this.datosSesion.set(null);
    this.renovacion = null;
    this.avisoCierre.set('');
    this.avisoCambioContrasena.set(false);

    return this.auth.iniciarSesion(identificador, contrasena).pipe(
      map((datos) => {
        if (this.version !== versionActual) {
          throw new Error('La solicitud de acceso fue cancelada');
        }

        this.datosSesion.set(datos);

        return datos.usuario;
      }),
    );
  }

  renovarSesion(): Observable<string> {
    if (this.renovacion) {
      return this.renovacion;
    }

    const sesion = this.datosSesion();

    if (!sesion) {
      return throwError(() => new Error('No existe una sesión activa'));
    }

    const versionActual = this.version;

    const solicitud: Observable<string> = this.auth.renovarSesion(sesion.refreshToken).pipe(
      map((datos) => {
        if (this.version !== versionActual) {
          throw new Error('La sesión ya no se encuentra activa');
        }

        this.datosSesion.set(datos);

        return datos.accessToken;
      }),

      catchError((error) => {
        if (this.version === versionActual) {
          this.cerrarSesion();
        }

        return throwError(() => error);
      }),

      finalize(() => {
        if (this.renovacion === solicitud) {
          this.renovacion = null;
        }
      }),

      shareReplay({
        bufferSize: 1,
        refCount: false,
      }),
    );

    this.renovacion = solicitud;

    return solicitud;
  }

  actualizarPerfil(usuario: Usuario): void {
    this.datosSesion.update((sesion) =>
      sesion && sesion.usuario.id === usuario.id ? { ...sesion, usuario } : sesion,
    );
  }

  revocarSesion(): Observable<void> {
    const versionActual = this.version;

    if (!this.datosSesion()) {
      return of(undefined);
    }

    return this.auth.cerrarSesion().pipe(
      timeout(10000),

      catchError(() => {
        if (this.version === versionActual || !this.sesionIniciada()) {
          this.avisoCierre.set(
            'La sesión local se cerró, pero no se pudo confirmar el cierre en el servidor.',
          );
        }

        return of(undefined);
      }),

      finalize(() => {
        if (this.version === versionActual) {
          this.cerrarSesion();
        }
      }),
    );
  }

  confirmarCambioContrasena(): void {
    this.avisoCierre.set('');
    this.avisoCambioContrasena.set(true);
    this.cerrarSesion();
  }

  cerrarSesion(): void {
    this.version++;

    this.datosSesion.set(null);
    this.renovacion = null;
  }
}
