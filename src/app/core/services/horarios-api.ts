import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { Horario } from '../../shared/models/horario.model';

export interface DatosHorario {
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
}

export interface IntervaloDisponible {
  horaInicio: string;
  horaFin: string;
}

export interface DisponibilidadHorario {
  medicoId: number;
  fecha: string;
  diaSemana: number;
  duracionCita: number;
  horariosDisponibles: IntervaloDisponible[];
}

@Injectable({
  providedIn: 'root',
})
export class HorariosApiService {
  private http = inject(HttpClient);
  private url = `${API_URL}/horarios`;

  listarHorarios(medicoId: number) {
    return this.http
      .get<RespuestaApi<Horario[]>>(this.url, {
        params: { medicoId },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerHorarioPorId(id: number) {
    return this.http
      .get<RespuestaApi<Horario>>(`${this.url}/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarHorario(medicoId: number, datos: DatosHorario) {
    return this.http
      .post<RespuestaApi<Horario>>(this.url, {
        medicoId,
        ...datos,
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarHorario(id: number, datos: DatosHorario) {
    return this.http
      .put<RespuestaApi<Horario>>(`${this.url}/${id}`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  eliminarHorario(id: number) {
    return this.http
      .delete<RespuestaApi<{ id: number; eliminado: boolean }>>(`${this.url}/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  consultarDisponibilidad(medicoId: number, fecha: string) {
    return this.http
      .get<RespuestaApi<DisponibilidadHorario>>(`${this.url}/disponibilidad`, {
        params: {
          medicoId,
          fecha,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
