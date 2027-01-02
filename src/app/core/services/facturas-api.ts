import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';

import { API_URL, RespuestaApi } from '../config/api';
import { EstadoFactura } from '../../shared/models/factura.model';

export type FormaPagoApi = 'efectivo' | 'transferencia' | 'tarjeta';

export type FormaPagoSri = '01' | '16' | '19' | '20';

export interface PacienteFacturacion {
  id: number;
  cedula: string;
  nombres: string;
  apellidos: string;
}

export interface AtencionFacturable {
  id: number;
  pacienteId: number;
  citaId: number | null;
  fechaAtencion: string;
}

export interface ImpuestoApi {
  id: number;
  nombre: string;
  codigo: string;
  codigoPorcentaje: string;
  tarifa: string;
}

export interface ImpuestoDetalle {
  id: number;
  impuestoId: number;
  codigo: string;
  codigoPorcentaje: string;
  tarifa: string;
  baseImponible: string;
  valor: string;
}

export interface DetalleFacturaApi {
  id: number;
  facturaId: number;
  descripcion: string;
  cantidad: number;
  precioUnitario: string;
  descuento?: string;
  subtotal: string;
  impuestos: ImpuestoDetalle[];
}

export interface PagoApi {
  id: number;
  facturaId: number;
  fechaPago: string;
  formaPago: FormaPagoApi;
  referencia: string | null;
  monto: string;
}

export interface FacturaApi {
  id: number;
  numero: string;

  pacienteId: number;
  pacienteNombre: string;
  pacienteCedula: string;
  atencionId: number | null;

  compradorNombre: string;
  compradorIdentificacion: string;
  compradorTipoIdentificacion: string;
  compradorDireccion: string | null;
  compradorCorreo: string | null;

  fechaEmision: string;
  descripcion: string;

  subtotal: string;
  descuento?: string;
  impuestos: string;
  total: string;

  estado: EstadoFactura;

  requiereConciliacionFinanciera?: boolean;

  motivoAnulacion: string | null;
  fechaAnulacion: string | null;

  comprobanteId: number | null;
  estadoTributario: string | null;
  ambiente: string | null;
  secuencial: string | null;
  claveAcceso: string | null;
  numeroAutorizacion: string | null;
  fechaAutorizacion: string | null;

  detalles?: DetalleFacturaApi[];
  pagos?: PagoApi[];
}

export interface CompradorFactura {
  nombre: string;
  identificacion: string;
  tipoIdentificacion: 'CEDULA' | 'RUC' | 'PASAPORTE';
  direccion: string | null;
  correo: string | null;
}

export interface DatosFactura {
  pacienteId: number;
  atencionId: number | null;
  comprador?: CompradorFactura;

  detalles: {
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    descuento?: number;
    impuestoIds: number[];
  }[];
}

export interface ListadoFacturas {
  facturas: FacturaApi[];

  paginacion: {
    pagina: number;
    limite: number;
    total: number;
    totalPaginas: number;
  };
}

export interface ResumenFacturacion {
  total: number;
  pagadas: number;
  pendientes: number;
  anuladas: number;
  montoPagado: string;
  montoPendienteBruto: string;
  montoPendienteSinNotasCredito: string;
  montoPendienteConciliacion: string;
}

export interface DatosPago {
  formaPago: FormaPagoApi;
  referencia: string | null;
  formaPagoSri?: FormaPagoSri;
}

@Injectable({
  providedIn: 'root',
})
export class FacturasApiService {
  private http = inject(HttpClient);
  private url = `${API_URL}/facturas`;

  listarFacturas(
    buscar = '',
    estado: EstadoFactura | 'todos' = 'todos',
    pagina = 1,
    limite = 10,
    fechaDesde = '',
    fechaHasta = '',
  ) {
    return this.http
      .get<RespuestaApi<ListadoFacturas>>(this.url, {
        params: {
          buscar: buscar.trim(),
          estado,
          pagina,
          limite,
          ...(fechaDesde ? { fechaDesde } : {}),
          ...(fechaHasta ? { fechaHasta } : {}),
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  obtenerResumen() {
    return this.http
      .get<RespuestaApi<{ facturacion: ResumenFacturacion }>>(`${API_URL}/dashboard/resumen`)
      .pipe(map((respuesta) => respuesta.datos.facturacion));
  }

  obtenerFacturaPorId(id: number) {
    return this.http
      .get<RespuestaApi<FacturaApi>>(`${this.url}/${id}`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarPacientes(buscar = '', pagina = 1, limite = 30) {
    return this.http
      .get<
        RespuestaApi<{
          pacientes: PacienteFacturacion[];
          pagina: number;
          hayMas: boolean;
        }>
      >(`${this.url}/contexto/pacientes`, {
        params: {
          buscar: buscar.trim(),
          pagina,
          limite,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarAtenciones(pacienteId: number, pagina = 1) {
    return this.http
      .get<
        RespuestaApi<{
          atenciones: AtencionFacturable[];
          pagina: number;
          hayMas: boolean;
        }>
      >(`${this.url}/contexto/pacientes/${pacienteId}/atenciones`, {
        params: {
          pagina,
          limite: 100,
        },
      })
      .pipe(map((respuesta) => respuesta.datos));
  }

  listarImpuestos() {
    return this.http
      .get<RespuestaApi<ImpuestoApi[]>>(`${this.url}/impuestos`)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarFactura(datos: DatosFactura) {
    return this.http
      .post<RespuestaApi<FacturaApi>>(this.url, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  registrarPago(id: number, datos: DatosPago) {
    return this.http
      .post<
        RespuestaApi<{
          factura: { id: number; estado: EstadoFactura };
          pago: PagoApi;
        }>
      >(`${this.url}/${id}/pagos`, datos)
      .pipe(map((respuesta) => respuesta.datos));
  }

  anularFactura(id: number, motivo: string) {
    return this.http
      .patch<
        RespuestaApi<{
          id: number;
          estado: EstadoFactura;
          motivoAnulacion: string;
          fechaAnulacion: string;
        }>
      >(`${this.url}/${id}/anular`, { motivo })
      .pipe(map((respuesta) => respuesta.datos));
  }
}
