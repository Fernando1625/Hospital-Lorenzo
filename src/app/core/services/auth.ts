import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { Usuario } from '../../shared/models/usuario.model';

export interface DatosSesion {
  usuario: Usuario;
  accessToken: string;
  refreshToken: string;
  tipoToken: string;
  expiraSesion: string;
}

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly http = inject(HttpClient);

  iniciarSesion(identificador: string, contrasena: string): Observable<DatosSesion> {
    return this.http
      .post<RespuestaApi<DatosSesion>>(`${API_URL}/auth/login`, {
        identificador,
        contrasena,
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  renovarSesion(refreshToken: string): Observable<DatosSesion> {
    return this.http
      .post<RespuestaApi<DatosSesion>>(`${API_URL}/auth/refresh`, { refreshToken })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerPerfil(): Observable<Usuario> {
    return this.http
      .get<RespuestaApi<Usuario>>(`${API_URL}/auth/me`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarContrasena(contrasenaActual: string, nuevaContrasena: string): Observable<void> {
    return this.http
      .post(`${API_URL}/auth/change-password`, { contrasenaActual, nuevaContrasena })
      .pipe(map(() => undefined));
  }

  cerrarSesion(): Observable<void> {
    return this.http.post(`${API_URL}/auth/logout`, {}).pipe(map(() => undefined));
  }
}
