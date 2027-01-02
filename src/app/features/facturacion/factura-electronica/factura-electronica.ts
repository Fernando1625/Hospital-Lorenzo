import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Observable, forkJoin, of, switchMap } from 'rxjs';

import { FacturaApi, FacturasApiService, FormaPagoSri } from '../../../core/services/facturas-api';

import {
  ControlComprobante,
  DatosEmision,
  DatosNotaCredito,
  NotaCreditoApi,
  SriApiService,
  TareaSri,
  TipoTareaSri,
} from '../../../core/services/sri-api';

import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { mensajeErrorApi } from '../../../core/config/api';

type OperacionSri =
  | { tipo: 'emision'; datos: DatosEmision }
  | { tipo: 'nota'; datos: DatosNotaCredito }
  | {
      tipo: 'reintento';
      comprobanteId: number;
      tarea: TipoTareaSri;
      motivo: string;
    };

@Component({
  selector: 'app-factura-electronica',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe, ConfirmDialog],
  templateUrl: './factura-electronica.html',
  styleUrl: '../facturas-detalle/facturas-detalle.css',
})
export class FacturaElectronica {
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  private facturasService = inject(FacturasApiService);
  private sriService = inject(SriApiService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  facturaId = Number(this.route.snapshot.paramMap.get('id'));

  factura = signal<FacturaApi | null>(null);
  notas = signal<NotaCreditoApi[]>([]);
  control = signal<ControlComprobante | null>(null);

  cargando = signal(true);
  cargandoEstado = signal(false);
  guardando = signal(false);
  descargando = signal(false);

  mensajeError = signal('');
  errorEstado = signal('');

  comprobanteSeleccionadoId = signal<number | null>(null);
  operacion = signal<OperacionSri | null>(null);

  notaPendiente = signal<DatosNotaCredito | null>(null);
  clavePendiente = signal('');

  formaPagoSri: FormaPagoSri | null = null;
  plazoDias = 0;
  autorizarCorreoPruebas = false;

  motivoNota = '';
  motivoReintento = '';
  cantidades: Record<number, number | null> = {};

  codigos: {
    detalleId: number;
    descripcion: string;
    codigoPrincipal: string;
    codigoAuxiliar: string;
  }[] = [];

  esAdministrador = computed(() => this.sesionService.usuarioActual()?.rol === 'Administrador');

  estadoCorreo = computed(() => {
    const control = this.control();

    if (control?.correo) {
      return control.correo.estado;
    }

    return control?.eventos.some(
      (evento) => evento.tipoEvento === 'CORREO_OMITIDO_SIN_AUTORIZACION',
    )
      ? 'Omitido: sin autorización'
      : 'Sin envío registrado';
  });

  private get claveAlmacenamiento(): string {
    return `hospital-lorenzo:nota:${this.sesionService.usuarioActual()?.id}:${this.facturaId}`;
  }

  constructor() {
    this.recuperarClave();
    this.cargarPagina();
  }

  private recuperarClave(): void {
    try {
      this.clavePendiente.set(sessionStorage.getItem(this.claveAlmacenamiento) ?? '');
    } catch {
      this.clavePendiente.set('');
    }
  }

  private guardarClave(clave: string): void {
    this.clavePendiente.set(clave);

    try {
      sessionStorage.setItem(this.claveAlmacenamiento, clave);
    } catch {
      // La clave se mantiene en memoria.
    }
  }

  private limpiarClave(): void {
    this.clavePendiente.set('');
    this.notaPendiente.set(null);

    try {
      sessionStorage.removeItem(this.claveAlmacenamiento);
    } catch {
      // La clave ya fue eliminada de la memoria.
    }
  }

  cargarPagina(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    if (!Number.isSafeInteger(this.facturaId) || this.facturaId <= 0) {
      this.mensajeError.set('Identificador de factura inválido.');
      this.cargando.set(false);
      return;
    }

    forkJoin({
      factura: this.facturasService.obtenerFacturaPorId(this.facturaId),

      notas: this.sriService.listarNotasCredito(this.facturaId),
    })
      .pipe(
        switchMap(({ factura, notas }) =>
          forkJoin({
            factura: of(factura),

            notas: notas.length
              ? forkJoin(notas.map((nota) => this.sriService.obtenerNotaCredito(nota.id)))
              : of([] as NotaCreditoApi[]),
          }),
        ),

        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ factura, notas }) => {
          this.factura.set(factura);
          this.notas.set(notas);

          this.codigos = (factura.detalles ?? []).map(
            (detalle) =>
              this.codigos.find((codigo) => codigo.detalleId === detalle.id) ?? {
                detalleId: detalle.id,
                descripcion: detalle.descripcion,
                codigoPrincipal: '',
                codigoAuxiliar: '',
              },
          );

          const pago = factura.pagos?.[0];

          if (pago?.formaPago === 'efectivo') {
            this.formaPagoSri = '01';
          }

          if (pago?.formaPago === 'transferencia') {
            this.formaPagoSri = '20';
          }

          if (factura.estado === 'Pagada') {
            this.plazoDias = 0;
          }

          const notaRegistrada = notas.find(
            (nota) => this.clavePendiente() && nota.claveIdempotencia === this.clavePendiente(),
          );

          if (notaRegistrada) {
            this.limpiarClave();
            this.motivoNota = '';
            this.cantidades = {};
          }

          this.cargando.set(false);

          const seleccionado = this.comprobanteSeleccionadoId() ?? factura.comprobanteId;

          if (seleccionado !== null) {
            this.consultarEstado(seleccionado);
          }
        },

        error: (error) => {
          this.factura.set(null);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  consultarEstado(id: number): void {
    if (this.cargandoEstado()) {
      return;
    }

    this.comprobanteSeleccionadoId.set(id);
    this.cargandoEstado.set(true);
    this.control.set(null);
    this.errorEstado.set('');

    this.sriService
      .consultarComprobante(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (control) => {
          this.control.set(control);
          this.cargandoEstado.set(false);
        },

        error: (error) => {
          this.errorEstado.set(mensajeErrorApi(error));
          this.cargandoEstado.set(false);
        },
      });
  }

  solicitarEmision(): void {
    const factura = this.factura();

    this.mensajeError.set('');

    if (
      !factura ||
      factura.comprobanteId !== null ||
      factura.estado === 'Anulada' ||
      this.guardando()
    ) {
      return;
    }

    if (
      this.formaPagoSri === null ||
      !Number.isInteger(this.plazoDias) ||
      this.plazoDias < 0 ||
      this.plazoDias > 3650 ||
      this.codigos.length === 0 ||
      this.codigos.some(
        (codigo) =>
          !codigo.codigoPrincipal.trim() ||
          codigo.codigoPrincipal.trim().length > 25 ||
          codigo.codigoAuxiliar.trim().length > 25,
      )
    ) {
      this.mensajeError.set('Complete correctamente los datos tributarios.');

      return;
    }

    if (this.autorizarCorreoPruebas && !factura.compradorCorreo?.trim()) {
      this.mensajeError.set('El comprador debe tener un correo registrado.');
      return;
    }

    this.operacion.set({
      tipo: 'emision',

      datos: {
        formaPagoSri: this.formaPagoSri,
        plazoDias: this.plazoDias,
        autorizarCorreoPruebas: this.autorizarCorreoPruebas,

        detalles: this.codigos.map((codigo) => ({
          detalleId: codigo.detalleId,
          codigoPrincipal: codigo.codigoPrincipal.trim(),

          ...(codigo.codigoAuxiliar.trim()
            ? {
                codigoAuxiliar: codigo.codigoAuxiliar.trim(),
              }
            : {}),
        })),
      },
    });
  }

  cantidadDisponible(detalleId: number): number {
    const original = this.factura()?.detalles?.find((detalle) => detalle.id === detalleId);

    const acreditada = this.notas()
      .filter((nota) => nota.estadoTributario !== 'ANULADO')
      .flatMap((nota) => nota.detalles ?? [])
      .filter((detalle) => detalle.detalleFacturaId === detalleId)
      .reduce((total, detalle) => total + Number(detalle.cantidad), 0);

    return Math.max(0, Number(original?.cantidad ?? 0) - acreditada);
  }

  solicitarNotaCredito(): void {
    const factura = this.factura();

    this.mensajeError.set('');

    if (
      !factura ||
      factura.estado === 'Anulada' ||
      factura.estadoTributario !== 'AUTORIZADO' ||
      this.guardando()
    ) {
      return;
    }

    const pendiente = this.notaPendiente();

    if (pendiente) {
      this.operacion.set({
        tipo: 'nota',
        datos: pendiente,
      });

      return;
    }

    const motivo = this.motivoNota.trim();

    if (motivo.length < 10 || motivo.length > 300) {
      this.mensajeError.set('El motivo debe contener entre 10 y 300 caracteres.');

      return;
    }

    const detallesSeleccionados = (factura.detalles ?? [])
      .map((detalle) => ({
        detalleId: detalle.id,
        cantidad: this.cantidades[detalle.id] ?? 0,
      }))
      .filter((detalle) => detalle.cantidad !== 0);

    if (
      detallesSeleccionados.length === 0 ||
      detallesSeleccionados.some(
        (detalle) =>
          !Number.isInteger(detalle.cantidad) ||
          detalle.cantidad < 1 ||
          detalle.cantidad > this.cantidadDisponible(detalle.detalleId),
      )
    ) {
      this.mensajeError.set('Seleccione cantidades disponibles y válidas para acreditar.');

      return;
    }

    let clave = this.clavePendiente();

    if (!clave) {
      if (!globalThis.crypto?.randomUUID) {
        this.mensajeError.set('La emisión requiere un contexto seguro HTTPS o localhost.');

        return;
      }

      clave = globalThis.crypto.randomUUID();
    }

    this.operacion.set({
      tipo: 'nota',

      datos: {
        claveIdempotencia: clave,
        motivo,
        detalles: detallesSeleccionados,
      },
    });
  }

  puedeReintentar(tarea: TareaSri): boolean {
    const control = this.control();

    if (
      !control ||
      !this.esAdministrador() ||
      control.comprobante.ambiente !== 1 ||
      tarea.estado !== 'FALLIDA'
    ) {
      return false;
    }

    const estado = control.comprobante.estadoTributario;

    switch (tarea.tipo) {
      case 'FIRMAR_COMPROBANTE':
        return estado === 'GENERADO';

      case 'ENVIAR_SRI':
        return estado === 'FIRMADO';

      case 'CONSULTAR_AUTORIZACION':
        return ['ENVIADO', 'EN_PROCESAMIENTO'].includes(estado);

      case 'GENERAR_RIDE':
        return (
          estado === 'AUTORIZADO' &&
          control.comprobante.xmlDisponible &&
          !control.comprobante.rideDisponible
        );

      case 'ENVIAR_CORREO':
        return (
          estado === 'AUTORIZADO' &&
          control.comprobante.xmlDisponible &&
          control.comprobante.rideDisponible &&
          (control.correo === null ||
            (control.correo.estado === 'FALLIDO' &&
              [
                'SMTP_RECHAZO_DEFINITIVO',
                'SMTP_RECHAZO_TEMPORAL',
                'SMTP_INTENTOS_AGOTADOS',
              ].includes(control.correo.ultimoError ?? '')))
        );

      default:
        return false;
    }
  }

  solicitarReintento(tarea: TareaSri): void {
    const control = this.control();
    const motivo = this.motivoReintento.trim();

    if (!control || !this.puedeReintentar(tarea) || this.guardando()) {
      return;
    }

    if (motivo.length < 10 || motivo.length > 300) {
      this.mensajeError.set('Ingrese un motivo de reintento entre 10 y 300 caracteres.');

      return;
    }

    this.operacion.set({
      tipo: 'reintento',
      comprobanteId: control.comprobante.id,
      tarea: tarea.tipo,
      motivo,
    });
  }

  cancelarOperacion(): void {
    this.operacion.set(null);
  }

  confirmarOperacion(): void {
    const operacion = this.operacion();

    if (!operacion || this.guardando()) {
      return;
    }

    this.operacion.set(null);
    this.guardando.set(true);
    this.mensajeError.set('');

    let peticion: Observable<unknown>;

    switch (operacion.tipo) {
      case 'emision':
        peticion = this.sriService.emitirFactura(this.facturaId, operacion.datos);
        break;

      case 'nota':
        this.notaPendiente.set(operacion.datos);
        this.guardarClave(operacion.datos.claveIdempotencia);

        peticion = this.sriService.emitirNotaCredito(this.facturaId, operacion.datos);
        break;

      case 'reintento':
        peticion = this.sriService.reintentarComprobante(
          operacion.comprobanteId,
          operacion.tarea,
          operacion.motivo,
        );
        break;
    }

    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.guardando.set(false);

        if (operacion.tipo === 'emision') {
          this.autorizarCorreoPruebas = false;
        }

        if (operacion.tipo === 'nota') {
          this.limpiarClave();
          this.cantidades = {};
          this.motivoNota = '';
        }

        if (operacion.tipo === 'reintento') {
          this.motivoReintento = '';
        }

        this.notificaciones.exito('Operación aceptada. Consulte el estado del procesamiento.');

        this.cargarPagina();
      },

      error: (error) => {
        this.guardando.set(false);
        this.mensajeError.set(mensajeErrorApi(error));

        if (
          operacion.tipo === 'nota' &&
          error instanceof HttpErrorResponse &&
          [404, 409, 422].includes(error.status) &&
          error.error?.codigo !== 'IDEMPOTENCIA_CONFLICTO'
        ) {
          this.limpiarClave();
        }
      },
    });
  }

  descargarDocumento(tipo: 'xml' | 'ride'): void {
    const control = this.control();

    if (!control || this.descargando()) {
      return;
    }

    const comprobante = control.comprobante;

    if (
      comprobante.estadoTributario !== 'AUTORIZADO' ||
      (tipo === 'xml' && !comprobante.xmlDisponible) ||
      (tipo === 'ride' && !comprobante.rideDisponible)
    ) {
      return;
    }

    const peticion =
      comprobante.facturaId !== null
        ? this.sriService.descargarFactura(comprobante.facturaId, tipo)
        : comprobante.notaCreditoId !== null
          ? this.sriService.descargarNotaCredito(comprobante.notaCreditoId, tipo)
          : null;

    if (!peticion) {
      return;
    }

    this.descargando.set(true);

    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (archivo) => {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');

        enlace.href = url;

        enlace.download = `${comprobante.claveAcceso}.${tipo === 'xml' ? 'xml' : 'pdf'}`;

        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        this.descargando.set(false);
      },

      error: (error) => {
        this.descargando.set(false);
        this.notificaciones.error(mensajeErrorApi(error));
      },
    });
  }
}
