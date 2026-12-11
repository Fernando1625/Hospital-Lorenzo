import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';

import { FacturasService } from '../../../core/services/facturas';
import { HistorialService } from '../../../core/services/historial';
import { SesionService } from '../../../core/services/sesion';
import { tienePermiso } from '../../../core/config/permisos';
import { NotificacionesService } from '../../../core/services/notificaciones';

import { DetalleFactura, FormaPago, PagoFactura } from '../../../shared/models/factura.model';

@Component({
  selector: 'app-factura-detalle',
  standalone: true,
  imports: [DecimalPipe, FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './facturas-detalle.html',
  styleUrl: './facturas-detalle.css',
})
export class FacturaDetalle {
  private route = inject(ActivatedRoute);
  private facturasService = inject(FacturasService);
  private historialService = inject(HistorialService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  readonly puedeConsultarHistorial = computed(() =>
    tienePermiso(this.sesionService.usuarioActual()?.rol, 'historial'),
  );

  private readonly facturaId = Number(this.route.snapshot.paramMap.get('id'));

  readonly factura = computed(() => {
    if (!Number.isInteger(this.facturaId) || this.facturaId <= 0) {
      return undefined;
    }

    const facturas = this.facturasService.facturas();

    return facturas.find((factura) => factura.id === this.facturaId);
  });

  formaPago: FormaPago = 'Efectivo';
  referencia = '';

  mensajeOperacion = '';
  errorOperacion = '';

  motivoAnulacion = '';
  mostrarConfirmacionAnulacion = false;

  get detalles(): DetalleFactura[] {
    return this.factura()?.detalles ?? [];
  }

  get tieneDetalles(): boolean {
    return this.detalles.length > 0;
  }

  get pagos(): PagoFactura[] {
    return this.factura()?.pagos ?? [];
  }

  get atencionRelacionada() {
    const atencionId = this.factura()?.atencionId;

    if (atencionId == null) {
      return undefined;
    }

    return this.historialService.obtenerAtencionPorId(atencionId);
  }

  get puedeRegistrarPago(): boolean {
    const factura = this.factura();

    return (
      !!factura &&
      factura.estado === 'Pendiente' &&
      (factura.pagos ?? []).length === 0 &&
      Number.isFinite(factura.total) &&
      factura.total > 0
    );
  }

  registrarPago(): void {
    this.mensajeOperacion = '';
    this.errorOperacion = '';

    const factura = this.factura();

    if (!factura || !this.puedeRegistrarPago) {
      this.notificaciones.advertencia('La factura no está disponible para registrar pagos.');
      return;
    }

    if (this.formaPago !== 'Efectivo' && !this.referencia.trim()) {
      this.notificaciones.advertencia('Ingrese la referencia de la operación.');
      return;
    }

    const resultado = this.facturasService.registrarPago({
      facturaId: factura.id,
      formaPago: this.formaPago,
      referencia: this.referencia,
    });

    if (!resultado) {
      this.notificaciones.error('No fue posible registrar el pago. Revise los datos.');
      return;
    }

    this.formaPago = 'Efectivo';
    this.referencia = '';

    this.notificaciones.exito('Pago de demostración registrado correctamente.');
  }

  formatearFecha(fecha: string): string {
    const partes = fecha.split('-');

    if (partes.length !== 3) {
      return fecha;
    }

    const [anio, mes, dia] = partes;

    return `${dia}/${mes}/${anio}`;
  }

  formatearFechaHora(fecha: string): string {
    const [fechaParte, horaParte] = fecha.split(' ');

    return `${this.formatearFecha(fechaParte)} ${horaParte ?? ''}`;
  }

  get puedeAnularFactura(): boolean {
    const factura = this.factura();

    return !!factura && factura.estado === 'Pendiente' && (factura.pagos ?? []).length === 0;
  }

  solicitarAnulacion(): void {
    this.mensajeOperacion = '';
    this.errorOperacion = '';

    if (!this.puedeAnularFactura) {
      this.notificaciones.advertencia('Esta factura no puede anularse.');
      return;
    }

    const motivo = this.motivoAnulacion.trim();

    if (motivo.length < 10 || motivo.length > 300) {
      this.notificaciones.advertencia('El motivo debe contener entre 10 y 300 caracteres.');
      return;
    }

    this.mostrarConfirmacionAnulacion = true;
  }

  confirmarAnulacion(): void {
    this.mostrarConfirmacionAnulacion = false;
    this.mensajeOperacion = '';
    this.errorOperacion = '';

    const factura = this.factura();

    if (!factura || !this.puedeAnularFactura) {
      this.notificaciones.error('El comprobante ya no está disponible para anulación.');
      return;
    }

    const resultado = this.facturasService.anularFactura(factura.id, this.motivoAnulacion);

    if (!resultado) {
      this.notificaciones.error('No fue posible anular la factura.');
      return;
    }

    this.motivoAnulacion = '';

    this.notificaciones.exito('El comprobante fue anulado correctamente.');
  }

  cancelarAnulacion(): void {
    this.mostrarConfirmacionAnulacion = false;
  }
}
