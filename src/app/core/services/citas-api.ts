import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { Cita, EstadoCita } from '../../shared/models/cita.model';
import { IntervaloDisponible } from './horarios-api';

export type CambioEstadoCita = 'Confirmada' | 'En atención' | 'Cancelada' | 'No asistió';

export interface CitaApi extends Cita {
  especialidadId: number;
  pacienteNombre: string;
  medicoNombre: string;
  creadoEn: string;
  actualizadoEn: string;
}

export interface DatosCita {
  pacienteId: number;
  medicoId: number;
  especialidadId: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  motivo: string;
}

export interface ListadoCitas {
  citas: CitaApi[];

  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}

export interface DisponibilidadCita {
  medicoId: number;
  pacienteId: number;
  fecha: string;
  diaSemana: number;
  duracionCita: number;
  horariosDisponibles: IntervaloDisponible[];
}

export interface FiltrosCitas {
  buscar?: string;
  estado?: EstadoCita | 'todos';
  fecha?: string;
  medicoId?: number;
  pacienteId?: number;
  pagina?: number;
  limite?: number;
}

@Injectable({
  providedIn: 'root',
})
export class CitasApiService {
  private http = inject(HttpClient);
  private url = `${API_URL}/citas`;

  listarCitas(filtros: FiltrosCitas = {}) {
    const params: Record<string, string | number> = {
      buscar: filtros.buscar?.trim() ?? '',
      estado: filtros.estado ?? 'todos',
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 10,
    };

    if (filtros.fecha) {
      params['fecha'] = filtros.fecha;
    }

    if (filtros.medicoId) {
      params['medicoId'] = filtros.medicoId;
    }

    if (filtros.pacienteId) {
      params['pacienteId'] = filtros.pacienteId;
    }

    return this.http
      .get<RespuestaApi<ListadoCitas>>(this.url, { params })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerCitaPorId(id: number) {
    return this.http
      .get<RespuestaApi<CitaApi>>(`${this.url}/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarCita(datos: DatosCita) {
    return this.http
      .post<RespuestaApi<CitaApi>>(this.url, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  reprogramarCita(id: number, datos: DatosCita) {
    return this.http
      .put<RespuestaApi<CitaApi>>(`${this.url}/${id}`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  cambiarEstadoCita(id: number, estado: CambioEstadoCita) {
    return this.http
      .patch<RespuestaApi<CitaApi>>(`${this.url}/${id}/estado`, { estado })
      .pipe(map((respuesta) => respuesta.datos));
  }

  consultarDisponibilidad(medicoId: number, pacienteId: number, fecha: string, citaId?: number) {
    const params: Record<string, string | number> = {
      medicoId,
      pacienteId,
      fecha,
    };

    if (citaId !== undefined) {
      params['citaId'] = citaId;
    }

    return this.http
      .get<RespuestaApi<DisponibilidadCita>>(`${this.url}/disponibilidad`, { params })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
