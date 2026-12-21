import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { Paciente } from '../../shared/models/paciente.model';

export type DatosPaciente = Omit<Paciente, 'id' | 'estado'>;

export type EstadoPaciente = 'todos' | 'activo' | 'inactivo';

export interface ListadoPacientes {
  pacientes: Paciente[];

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
export class PacientesApiService {
  private readonly http = inject(HttpClient);

  listarPacientes(
    buscar = '',
    estado: EstadoPaciente = 'todos',
    pagina = 1,
    limite = 10,
  ): Observable<ListadoPacientes> {
    return this.http
      .get<RespuestaApi<ListadoPacientes>>(`${API_URL}/pacientes`, {
        params: {
          buscar,
          estado,
          pagina,
          limite,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerPacientePorId(id: number): Observable<Paciente> {
    return this.http
      .get<RespuestaApi<Paciente>>(`${API_URL}/pacientes/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarPaciente(datos: DatosPaciente): Observable<Paciente> {
    return this.http
      .post<RespuestaApi<Paciente>>(`${API_URL}/pacientes`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarPaciente(id: number, datos: DatosPaciente): Observable<Paciente> {
    return this.http
      .put<RespuestaApi<Paciente>>(`${API_URL}/pacientes/${id}`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarEstadoPaciente(id: number, estado: boolean): Observable<Paciente> {
    return this.http
      .patch<RespuestaApi<Paciente>>(`${API_URL}/pacientes/${id}/estado`, { estado })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
