import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';

export interface CamposClinicos {
  sintomas: string;
  diagnostico: string;
  tratamiento: string;
  observaciones: string | null;
  temperatura: number | null;
  presionArterial: string | null;
  frecuenciaCardiaca: number | null;
  peso: number | null;
  estatura: number | null;
}

export interface DatosAtencion extends CamposClinicos {
  citaId: number;
}

export interface AtencionApi extends CamposClinicos {
  id: number;
  pacienteId: number;
  medicoId: number;
  citaId: number | null;
  fechaAtencion: string;
  cantidadRectificaciones?: number;
}

export interface PacienteHistorial {
  id: number;
  cedula: string;
  nombres: string;
  apellidos: string;
  estado: boolean;
}

export interface AntecedentesClinicosApi {
  id: number;
  pacienteId: number;
  medicoId: number;
  usuarioId: number;
  medicoNombre: string;
  antecedentes: string | null;
  alergias: string | null;
  motivo: string;
  fechaRegistro: string;
}

export interface EstadoAntecedentesApi {
  actual: AntecedentesClinicosApi | null;
}

export interface DatosActualizarAntecedentes {
  versionActual: number | null;
  antecedentes: string | null;
  alergias: string | null;
  motivo: string;
}

export interface RectificacionApi {
  id: number;
  atencionId: number;
  usuarioId: number;
  motivo: string;
  datosRectificados: Partial<CamposClinicos>;
  fechaRectificacion: string;
}

export interface HistorialApi {
  paciente: PacienteHistorial;
  atenciones: AtencionApi[];

  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}

export interface DetalleAtencionApi {
  atencion: AtencionApi;
  original: AtencionApi;
  rectificaciones: RectificacionApi[];
}

export interface ResultadoAtencion {
  atencion: AtencionApi;

  cita: {
    id: number;
    estado: 'Atendida';
  };
}

@Injectable({
  providedIn: 'root',
})
export class HistorialApiService {
  private http = inject(HttpClient);
  private url = `${API_URL}/historial`;

  obtenerHistorialPaciente(pacienteId: number, pagina = 1, limite = 10) {
    return this.http
      .get<RespuestaApi<HistorialApi>>(`${this.url}/pacientes/${pacienteId}`, {
        params: {
          pagina,
          limite,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerAntecedentes(pacienteId: number) {
    return this.http
      .get<RespuestaApi<EstadoAntecedentesApi>>(`${this.url}/pacientes/${pacienteId}/antecedentes`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  actualizarAntecedentes(pacienteId: number, datos: DatosActualizarAntecedentes) {
    return this.http
      .put<RespuestaApi<EstadoAntecedentesApi>>(
        `${this.url}/pacientes/${pacienteId}/antecedentes`,
        datos,
      )
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerAtencionPorId(id: number) {
    return this.http
      .get<RespuestaApi<DetalleAtencionApi>>(`${this.url}/atenciones/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarAtencion(datos: DatosAtencion) {
    return this.http
      .post<RespuestaApi<ResultadoAtencion>>(`${this.url}/atenciones`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  rectificarAtencion(id: number, motivo: string, datosRectificados: Partial<CamposClinicos>) {
    return this.http
      .post<
        RespuestaApi<{
          atencion: AtencionApi;
          rectificacion: RectificacionApi;
        }>
      >(`${this.url}/atenciones/${id}/rectificaciones`, {
        motivo,
        datosRectificados,
      })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
