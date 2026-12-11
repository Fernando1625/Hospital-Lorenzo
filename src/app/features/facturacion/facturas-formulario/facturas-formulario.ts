import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import { PacientesService } from '../../../core/services/pacientes';
import { FacturasService } from '../../../core/services/facturas';
import { HistorialService } from '../../../core/services/historial';
import { NotificacionesService } from '../../../core/services/notificaciones';

interface ConceptoEditable {
  id: number;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
}

@Component({
  selector: 'app-factura-formulario',
  standalone: true,
  imports: [FormsModule, DecimalPipe, RouterLink],
  templateUrl: './facturas-formulario.html',
  styleUrl: './facturas-formulario.css',
})
export class FacturaFormulario {
  private pacientesService = inject(PacientesService);
  private facturasService = inject(FacturasService);
  private historialService = inject(HistorialService);
  private notificaciones = inject(NotificacionesService);
  private router = inject(Router);

  readonly pacientes = this.pacientesService.pacientes;

  pacienteId: number | null = null;
  atencionId: number | null = null;

  readonly conceptos = signal<ConceptoEditable[]>([
    {
      id: 1,
      descripcion: '',
      cantidad: 1,
      precioUnitario: 0,
    },
  ]);

  private siguienteId = 2;

  mensajeError = '';

  get pacientesActivos() {
    return this.pacientes().filter((paciente) => paciente.estado);
  }

  get pacienteSeleccionado() {
    if (this.pacienteId === null) {
      return undefined;
    }

    return this.pacientesService.obtenerPacientePorId(this.pacienteId);
  }

  get atencionesDisponibles() {
    if (this.pacienteId === null) {
      return [];
    }

    const atencionesFacturadas = new Set(
      this.facturasService
        .facturas()
        .map((factura) => factura.atencionId)
        .filter((id): id is number => id != null),
    );

    return this.historialService
      .atenciones()
      .filter(
        (atencion) =>
          atencion.pacienteId === this.pacienteId && !atencionesFacturadas.has(atencion.id),
      )
      .sort((a, b) => b.fechaAtencion.localeCompare(a.fechaAtencion));
  }

  cambiarPaciente(): void {
    this.atencionId = null;
  }

  formatearFecha(fecha: string): string {
    const [anio, mes, dia] = fecha.split('-');

    if (!anio || !mes || !dia) {
      return fecha;
    }

    return `${dia}/${mes}/${anio}`;
  }

  agregarConcepto(): void {
    this.conceptos.update((conceptos) => [
      ...conceptos,
      {
        id: this.siguienteId++,
        descripcion: '',
        cantidad: 1,
        precioUnitario: 0,
      },
    ]);
  }

  eliminarConcepto(id: number): void {
    if (this.conceptos().length <= 1) {
      return;
    }

    this.conceptos.update((conceptos) => conceptos.filter((concepto) => concepto.id !== id));
  }

  actualizarDescripcion(id: number, valor: string): void {
    this.conceptos.update((conceptos) =>
      conceptos.map((concepto) =>
        concepto.id === id ? { ...concepto, descripcion: valor } : concepto,
      ),
    );
  }

  actualizarCantidad(id: number, evento: Event): void {
    const campo = evento.target as HTMLInputElement;

    const cantidad = Number.isFinite(campo.valueAsNumber) ? campo.valueAsNumber : 0;

    this.conceptos.update((conceptos) =>
      conceptos.map((concepto) => (concepto.id === id ? { ...concepto, cantidad } : concepto)),
    );
  }

  actualizarPrecio(id: number, evento: Event): void {
    const campo = evento.target as HTMLInputElement;

    const precioUnitario = Number.isFinite(campo.valueAsNumber) ? campo.valueAsNumber : 0;

    this.conceptos.update((conceptos) =>
      conceptos.map((concepto) =>
        concepto.id === id ? { ...concepto, precioUnitario } : concepto,
      ),
    );
  }

  calcularSubtotal(concepto: ConceptoEditable): number {
    const cantidad = concepto.cantidad;
    const precio = concepto.precioUnitario;

    if (!Number.isInteger(cantidad) || !Number.isFinite(precio) || cantidad <= 0 || precio <= 0) {
      return 0;
    }

    const precioCentavos = Math.round(precio * 100);

    return (cantidad * precioCentavos) / 100;
  }

  readonly subtotalGeneral = computed(() => {
    const centavos = this.conceptos().reduce(
      (total, concepto) => total + Math.round(this.calcularSubtotal(concepto) * 100),
      0,
    );

    return centavos / 100;
  });

  readonly totalGeneral = computed(() => this.subtotalGeneral());

  guardarFactura(): void {
    this.mensajeError = '';

    if (
      this.pacienteId === null ||
      !this.pacienteSeleccionado ||
      !this.pacienteSeleccionado.estado
    ) {
      this.mostrarError('Seleccione un paciente activo.');
      return;
    }

    if (
      this.atencionId !== null &&
      !this.atencionesDisponibles.some((atencion) => atencion.id === this.atencionId)
    ) {
      this.mostrarError('La atención seleccionada no está disponible para este paciente.');
      return;
    }

    const conceptosValidos = this.conceptos().every(
      (concepto) =>
        concepto.descripcion.trim().length > 0 &&
        Number.isInteger(concepto.cantidad) &&
        concepto.cantidad > 0 &&
        Number.isFinite(concepto.precioUnitario) &&
        concepto.precioUnitario > 0 &&
        Number.isSafeInteger(Math.round(concepto.precioUnitario * 100)) &&
        Math.abs(concepto.precioUnitario * 100 - Math.round(concepto.precioUnitario * 100)) <
          0.000001 &&
        Number.isSafeInteger(concepto.cantidad * Math.round(concepto.precioUnitario * 100)),
    );

    if (!conceptosValidos) {
      this.mostrarError(
        'Complete todos los conceptos con cantidades enteras positivas y precios válidos.',
      );
      return;
    }

    const registrado = this.facturasService.registrarFactura({
      pacienteId: this.pacienteId,
      atencionId: this.atencionId,

      detalles: this.conceptos().map((concepto) => ({
        descripcion: concepto.descripcion.trim(),
        cantidad: concepto.cantidad,
        precioUnitario: concepto.precioUnitario,
      })),
    });

    if (!registrado) {
      this.mostrarError('No se pudo registrar el comprobante. Revise los datos ingresados.');
      return;
    }

    this.notificaciones.exito('La factura fue registrada correctamente.');

    this.router.navigate(['/facturacion']);
  }

  private mostrarError(mensaje: string): void {
    this.mensajeError = mensaje;
    this.notificaciones.error(mensaje);
  }
}
