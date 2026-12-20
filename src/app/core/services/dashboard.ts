import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { RolUsuario } from '../../shared/models/usuario.model';

interface ResumenPersonas {
  total: number;
  activos: number;
  inactivos: number;
}

interface ResumenCitas {
  total: number;
  programadas: number;
  confirmadas: number;
  enAtencion: number;
  atendidas: number;
  canceladas: number;
  noAsistio: number;
  hoy: number;
}

interface ResumenFacturacion {
  total: number;
  pagadas: number;
  pendientes: number;
  anuladas: number;
  pendientesConciliacion: number;
  montoPendienteBruto: string;
  montoPendienteSinNotasCredito: string;
  montoPendienteConciliacion: string;
  montoPagado: string;
  montoPagadoHoy: string;
  montoPagadoMes: string;
  totalPagos: number;
}

export interface ResumenDashboard {
  rol: RolUsuario;
  zonaHoraria: string;
  generadoEn: string;
  fechaActual: string;
  pacientes?: ResumenPersonas;
  medicos?: ResumenPersonas;
  citas?: ResumenCitas;
  facturacion?: ResumenFacturacion;
  atenciones?: {
    total: number;
    hoy: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly http = inject(HttpClient);

  obtenerResumen(): Observable<ResumenDashboard> {
    return this.http
      .get<RespuestaApi<ResumenDashboard>>(`${API_URL}/dashboard/resumen`)
      .pipe(map((respuesta) => respuesta.datos));
  }
}
