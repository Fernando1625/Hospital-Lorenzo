import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { Observable, EMPTY, expand, map, reduce } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';

import { Usuario, RolUsuario } from '../../shared/models/usuario.model';

export interface DatosUsuario {
  nombres: string;
  apellidos: string;
  nombreUsuario: string;
  correo: string;
  rol: RolUsuario;
}

export interface DatosCrearUsuario extends DatosUsuario {
  contrasena: string;
}

interface ListadoUsuarios {
  usuarios: Usuario[];

  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}

interface Rol {
  id: number;
  nombre: RolUsuario;
}

@Injectable({
  providedIn: 'root',
})
export class UsuariosService {
  private readonly http = inject(HttpClient);

  listarUsuarios(pagina = 1, limite = 100): Observable<ListadoUsuarios> {
    return this.http
      .get<RespuestaApi<ListadoUsuarios>>(`${API_URL}/usuarios`, {
        params: { pagina, limite },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarTodos(): Observable<Usuario[]> {
    return this.listarUsuarios().pipe(
      expand((resultado) => {
        const { pagina, totalPaginas } = resultado.paginacion;

        return pagina < totalPaginas ? this.listarUsuarios(pagina + 1) : EMPTY;
      }),

      reduce((usuarios, resultado) => [...usuarios, ...resultado.usuarios], [] as Usuario[]),
    );
  }

  listarRoles(): Observable<RolUsuario[]> {
    return this.http
      .get<RespuestaApi<Rol[]>>(`${API_URL}/usuarios/roles`)
      .pipe(map((respuesta) => respuesta.datos.map((rol) => rol.nombre)));
  }

  obtenerUsuarioPorId(id: number): Observable<Usuario> {
    return this.http
      .get<RespuestaApi<Usuario>>(`${API_URL}/usuarios/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarUsuario(datos: DatosCrearUsuario): Observable<Usuario> {
    return this.http
      .post<RespuestaApi<Usuario>>(`${API_URL}/usuarios`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarUsuario(id: number, datos: DatosUsuario): Observable<Usuario> {
    return this.http
      .put<RespuestaApi<Usuario>>(`${API_URL}/usuarios/${id}`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarEstadoUsuario(id: number, estado: boolean): Observable<Usuario> {
    return this.http
      .patch<RespuestaApi<Usuario>>(`${API_URL}/usuarios/${id}/estado`, { estado })
      .pipe(map((respuesta) => respuesta.datos));
  }

  restablecerContrasena(id: number, nuevaContrasena: string): Observable<void> {
    return this.http
      .patch(`${API_URL}/usuarios/${id}/contrasena`, { nuevaContrasena })
      .pipe(map(() => undefined));
  }
}
