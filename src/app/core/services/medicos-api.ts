import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';

import { Medico } from '../../shared/models/medico.model';

export type EstadoMedico = 'todos' | 'activo' | 'inactivo';

export interface MedicoApi extends Medico {
  usuarioId: number | null;
  especialidadIds: number[];
  creadoEn: string;
  actualizadoEn: string;
}

export interface EspecialidadApi {
  id: number;
  nombre: string;
  estado: boolean;
}

export interface DatosMedico {
  cedula: string;
  nombres: string;
  apellidos: string;
  telefono: string;
  correo: string;
  especialidadIds: number[];
}

export interface ListadoMedicos {
  medicos: MedicoApi[];

  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class MedicosApiService {
  private http = inject(HttpClient);

  private url = `${API_URL}/medicos`;
  private urlEspecialidades = `${API_URL}/especialidades`;

  listarMedicos(buscar = '', estado: EstadoMedico = 'todos', pagina = 1, limite = 10) {
    return this.http
      .get<RespuestaApi<ListadoMedicos>>(this.url, {
        params: {
          buscar: buscar.trim(),
          estado,
          pagina,
          limite,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerMedicoPorId(id: number) {
    return this.http
      .get<RespuestaApi<MedicoApi>>(`${this.url}/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarMedico(datos: DatosMedico) {
    return this.http
      .post<RespuestaApi<MedicoApi>>(this.url, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarMedico(id: number, datos: DatosMedico) {
    return this.http
      .put<RespuestaApi<MedicoApi>>(`${this.url}/${id}`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarEstadoMedico(id: number, estado: boolean) {
    return this.http
      .patch<RespuestaApi<MedicoApi>>(`${this.url}/${id}/estado`, { estado })
      .pipe(map((respuesta) => respuesta.datos));
  }

  vincularUsuario(id: number, usuarioId: number | null) {
    return this.http
      .patch<RespuestaApi<MedicoApi>>(`${this.url}/${id}/usuario`, { usuarioId })
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarEspecialidades() {
    return this.http
      .get<RespuestaApi<EspecialidadApi[]>>(this.urlEspecialidades)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarEspecialidad(nombre: string) {
    return this.http
      .post<RespuestaApi<EspecialidadApi>>(this.urlEspecialidades, { nombre })
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarEspecialidad(id: number, nombre: string) {
    return this.http
      .put<RespuestaApi<EspecialidadApi>>(`${this.urlEspecialidades}/${id}`, { nombre })
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarEstadoEspecialidad(id: number, estado: boolean) {
    return this.http
      .patch<RespuestaApi<EspecialidadApi>>(`${this.urlEspecialidades}/${id}/estado`, { estado })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
