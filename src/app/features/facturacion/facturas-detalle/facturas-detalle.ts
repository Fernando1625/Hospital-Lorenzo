import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';

import {
  DatosPago,
  FacturaApi,
  FacturasApiService,
  FormaPagoApi,
} from '../../../core/services/facturas-api';

import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

type OperacionFactura = { tipo: 'pago'; datos: DatosPago } | { tipo: 'anulacion'; motivo: string };

@Component({
  selector: 'app-factura-detalle',
  standalone: true,
  imports: [DecimalPipe, DatePipe, FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './facturas-detalle.html',
  styleUrl: './facturas-detalle.css',
})
export class FacturaDetalle {
  private route = inject(ActivatedRoute);
  private facturasService = inject(FacturasApiService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  facturaId = Number(this.route.snapshot.paramMap.get('id'));

  factura = signal<FacturaApi | null>(null);

  cargando = signal(true);
  guardando = signal(false);

  mensajeError = signal('');
  errorOperacion = signal('');

  formaPago: FormaPagoApi = 'efectivo';
  tipoTarjeta: '16' | '19' | null = null;

  referencia = '';
  motivoAnulacion = '';

  operacion = signal<OperacionFactura | null>(null);

  esAdministrador = computed(() => this.sesionService.usuarioActual()?.rol === 'Administrador');

  puedeRegistrarPago = computed(() => {
  const factura = this.factura();

  return (
    factura !== null &&
    factura.estado === 'Pendiente' &&
    factura.requiereConciliacionFinanciera === false &&
    (factura.pagos ?? []).length === 0 &&
    Number(factura.total) > 0
  );
});

  puedeAnularFactura = computed(() => {
    const factura = this.factura();

    return (
      this.esAdministrador() &&
      factura !== null &&
      factura.estado === 'Pendiente' &&
      factura.comprobanteId === null &&
      (factura.pagos ?? []).length === 0
    );
  });

  subtotalSinDescuento(factura: FacturaApi): number {
    return Number(factura.subtotal) + Number(factura.descuento ?? 0);
  }

  constructor() {
    this.cargarFactura();
  }

  cargarFactura(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    if (!Number.isSafeInteger(this.facturaId) || this.facturaId <= 0) {
      this.mensajeError.set('Identificador de factura inválido.');
      this.cargando.set(false);
      return;
    }

    this.facturasService.obtenerFacturaPorId(this.facturaId).subscribe({
      next: (factura) => {
        this.factura.set(factura);
        this.cargando.set(false);
      },

      error: (error) => {
        this.factura.set(null);
        this.mensajeError.set(mensajeErrorApi(error));
        this.cargando.set(false);
      },
    });
  }

  cambiarFormaPago(): void {
    this.referencia = '';
    this.tipoTarjeta = null;
    this.errorOperacion.set('');
  }

  nombreFormaPago(forma: FormaPagoApi): string {
    const nombres: Record<FormaPagoApi, string> = {
      efectivo: 'Efectivo',
      transferencia: 'Transferencia',
      tarjeta: 'Tarjeta',
    };

    return nombres[forma];
  }

  solicitarPago(): void {
    this.errorOperacion.set('');

    const factura = this.factura();

    if (!factura || !this.puedeRegistrarPago() || this.guardando()) {
      return;
    }

    const referencia = this.referencia.trim();

    if (this.formaPago !== 'efectivo' && (!referencia || referencia.length > 80)) {
      this.errorOperacion.set('Ingrese una referencia de pago válida.');

      return;
    }

    if (this.formaPago === 'tarjeta' && /\d(?:[ -]?\d){12}/.test(referencia)) {
      this.errorOperacion.set('Ingrese la referencia de autorización, no el número de tarjeta.');

      return;
    }

    const datos: DatosPago = {
      formaPago: this.formaPago,

      referencia: this.formaPago === 'efectivo' ? null : referencia,
    };

    if (factura.comprobanteId !== null) {
      if (this.formaPago === 'efectivo') {
        datos.formaPagoSri = '01';
      }

      if (this.formaPago === 'transferencia') {
        datos.formaPagoSri = '20';
      }

      if (this.formaPago === 'tarjeta') {
        if (this.tipoTarjeta === null) {
          this.errorOperacion.set('Seleccione el tipo de tarjeta declarado en el comprobante.');

          return;
        }

        datos.formaPagoSri = this.tipoTarjeta;
      }
    }

    this.operacion.set({
      tipo: 'pago',
      datos,
    });
  }

  solicitarAnulacion(): void {
    this.errorOperacion.set('');

    if (!this.puedeAnularFactura() || this.guardando()) {
      return;
    }

    const motivo = this.motivoAnulacion.trim();

    if (motivo.length < 10 || motivo.length > 300) {
      this.errorOperacion.set('El motivo debe contener entre 10 y 300 caracteres.');

      return;
    }

    this.operacion.set({
      tipo: 'anulacion',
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
    this.errorOperacion.set('');

    const peticion: Observable<unknown> =
      operacion.tipo === 'pago'
        ? this.facturasService.registrarPago(this.facturaId, operacion.datos)
        : this.facturasService.anularFactura(this.facturaId, operacion.motivo);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito(
          operacion.tipo === 'pago'
            ? 'Pago registrado correctamente.'
            : 'Factura interna anulada correctamente.',
        );

        this.referencia = '';
        this.motivoAnulacion = '';
        this.tipoTarjeta = null;

        this.cargarFactura();
      },

      error: (error) => {
        this.guardando.set(false);
        this.errorOperacion.set(mensajeErrorApi(error));
      },
    });
  }
}
