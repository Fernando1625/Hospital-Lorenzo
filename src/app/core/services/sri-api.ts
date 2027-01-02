import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { FormaPagoSri } from './facturas-api';

export type TipoTareaSri =
  'FIRMAR_COMPROBANTE' | 'ENVIAR_SRI' | 'CONSULTAR_AUTORIZACION' | 'GENERAR_RIDE' | 'ENVIAR_CORREO';

export interface ComprobanteApi {
  id: number;
  facturaId: number | null;
  notaCreditoId: number | null;
  tipoComprobante: string;
  ambiente: number;
  secuencial: number;
  claveAcceso: string;
  estadoTributario: string;
  numeroAutorizacion: string | null;
  fechaAutorizacion: string | null;
  fechaEmision: string;
}

export interface TareaSri {
  id: number;
  tipo: TipoTareaSri;
  estado: string;
  intentos: number;
  maxIntentos: number;
  ultimoError: string | null;
}

export interface ControlComprobante {
  comprobante: ComprobanteApi & {
    xmlDisponible: boolean;
    rideDisponible: boolean;
    estadoFinanciero: string;
  };

  tareas: TareaSri[];

  eventos: {
    id: number;
    tipoEvento: string;
    codigoRespuesta: string | null;
    fechaEvento: string;
  }[];

  correo: {
    id: number;
    estado: string;
    intentos: number;
    fechaEnvio: string | null;
    ultimoError: string | null;
  } | null;
}

export interface DatosEmision {
  formaPagoSri: FormaPagoSri;
  plazoDias: number;
  autorizarCorreoPruebas?: boolean;

  detalles: {
    detalleId: number;
    codigoPrincipal: string;
    codigoAuxiliar?: string;
  }[];
}

export interface DatosNotaCredito {
  claveIdempotencia: string;
  motivo: string;

  detalles: {
    detalleId: number;
    cantidad: number;
  }[];
}

export interface NotaCreditoApi {
  id: number;
  facturaId: number;
  motivo: string;
  fechaEmision: string;
  subtotal: string;
  descuento?: string;
  impuestos: string;
  total: string;
  claveIdempotencia: string;

  comprobanteId: number | null;
  claveAcceso: string | null;
  estadoTributario: string | null;
  numeroAutorizacion: string | null;
  rideDisponible: boolean;

  detalles?: {
    id: number;
    detalleFacturaId: number;
    descripcion: string;
    cantidad: number;
    precioUnitario: string;
    descuento?: string;
    subtotal: string;
  }[];
}

@Injectable({
  providedIn: 'root',
})
export class SriApiService {
  private http = inject(HttpClient);

  emitirFactura(facturaId: number, datos: DatosEmision) {
    return this.http
      .post<RespuestaApi<ComprobanteApi>>(
        `${API_URL}/facturas/${facturaId}/comprobante/emitir`,
        datos,
      )
      .pipe(map((respuesta) => respuesta.datos));
  }

  consultarComprobante(id: number) {
    return this.http
      .get<RespuestaApi<ControlComprobante>>(`${API_URL}/comprobantes/${id}/estado`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  reintentarComprobante(id: number, tipo: TipoTareaSri, motivo: string) {
    return this.http
      .post<RespuestaApi<unknown>>(`${API_URL}/comprobantes/${id}/reintentar`, { tipo, motivo })
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarNotasCredito(facturaId: number) {
    return this.http
      .get<RespuestaApi<NotaCreditoApi[]>>(`${API_URL}/facturas/${facturaId}/notas-credito`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerNotaCredito(id: number) {
    return this.http
      .get<RespuestaApi<NotaCreditoApi>>(`${API_URL}/notas-credito/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  emitirNotaCredito(facturaId: number, datos: DatosNotaCredito) {
    return this.http
      .post<RespuestaApi<NotaCreditoApi>>(`${API_URL}/facturas/${facturaId}/notas-credito`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  descargarFactura(id: number, tipo: 'xml' | 'ride') {
    return this.http.get(`${API_URL}/facturas/${id}/comprobante/${tipo}`, { responseType: 'blob' });
  }

  descargarNotaCredito(id: number, tipo: 'xml' | 'ride') {
    return this.http.get(`${API_URL}/notas-credito/${id}/${tipo}`, { responseType: 'blob' });
  }
}
