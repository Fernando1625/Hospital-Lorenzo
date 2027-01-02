import { Component, DestroyRef, computed, inject, signal } from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, expand, forkJoin, of, reduce, switchMap } from 'rxjs';

import {
  AtencionFacturable,
  CompradorFactura,
  DatosFactura,
  FacturasApiService,
  ImpuestoApi,
  PacienteFacturacion,
} from '../../../core/services/facturas-api';

import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

interface ConceptoEditable {
  id: number;
  descripcion: string;
  cantidad: number | null;
  precioUnitario: number | null;
  descuento: number | null;
  impuestoId: number | null;
}

@Component({
  selector: 'app-factura-formulario',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe, RouterLink],
  templateUrl: './facturas-formulario.html',
  styleUrl: './facturas-formulario.css',
})
export class FacturaFormulario {
  private facturasService = inject(FacturasApiService);
  private notificaciones = inject(NotificacionesService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private consultasAtenciones = new Subject<number | null>();

  cargando = signal(true);
  guardando = signal(false);
  cargaCorrecta = signal(false);

  buscandoPacientes = signal(false);
  cargandoAtenciones = signal(false);

  mensajeError = signal('');
  errorAtenciones = signal('');

  pacientes = signal<PacienteFacturacion[]>([]);
  atencionesDisponibles = signal<AtencionFacturable[]>([]);
  impuestos = signal<ImpuestoApi[]>([]);

  hayMasPacientes = signal(false);

  busquedaPaciente = '';
  pacienteId: number | null = null;
  atencionId: number | null = null;

  usarOtroComprador = false;

  comprador: CompradorFactura = {
    nombre: '',
    identificacion: '',
    tipoIdentificacion: 'CEDULA',
    direccion: null,
    correo: null,
  };

  conceptos = signal<ConceptoEditable[]>([
    {
      id: 1,
      descripcion: '',
      cantidad: 1,
      precioUnitario: null,
      descuento: 0,
      impuestoId: null,
    },
  ]);

  private siguienteId = 2;
  private maximoCentavos = 99999999999999n;

  constructor() {
    this.configurarAtenciones();
    this.cargarInformacion();
  }

  cargarInformacion(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    forkJoin({
      pacientes: this.facturasService.listarPacientes(),
      impuestos: this.facturasService.listarImpuestos(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ pacientes, impuestos }) => {
          this.pacientes.set(pacientes.pacientes);
          this.hayMasPacientes.set(pacientes.hayMas);
          this.impuestos.set(impuestos);

          this.cargaCorrecta.set(true);
          this.cargando.set(false);
        },
        error: (error) => {
          this.cargaCorrecta.set(false);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  get pacienteSeleccionado(): PacienteFacturacion | undefined {
    return this.pacientes().find((paciente) => paciente.id === this.pacienteId);
  }

  buscarPacientes(): void {
    if (this.buscandoPacientes()) {
      return;
    }

    this.buscandoPacientes.set(true);

    this.facturasService
      .listarPacientes(this.busquedaPaciente)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          const seleccionado = this.pacienteSeleccionado;

          this.pacientes.set(
            seleccionado && !resultado.pacientes.some((paciente) => paciente.id === seleccionado.id)
              ? [seleccionado, ...resultado.pacientes]
              : resultado.pacientes,
          );

          this.hayMasPacientes.set(resultado.hayMas);
          this.buscandoPacientes.set(false);
        },
        error: (error) => {
          this.buscandoPacientes.set(false);
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }

  cambiarPaciente(): void {
    this.atencionId = null;
    this.consultasAtenciones.next(this.pacienteId);
  }

  private configurarAtenciones(): void {
    this.consultasAtenciones
      .pipe(
        switchMap((pacienteId) => {
          this.atencionesDisponibles.set([]);
          this.errorAtenciones.set('');

          if (pacienteId === null) {
            return of([] as AtencionFacturable[]);
          }

          this.cargandoAtenciones.set(true);

          return this.facturasService.listarAtenciones(pacienteId).pipe(
            expand((resultado) =>
              resultado.hayMas
                ? this.facturasService.listarAtenciones(pacienteId, resultado.pagina + 1)
                : EMPTY,
            ),

            reduce(
              (atenciones, resultado) => [...atenciones, ...resultado.atenciones],
              [] as AtencionFacturable[],
            ),

            catchError((error) => {
              this.errorAtenciones.set(mensajeErrorApi(error));
              return of([] as AtencionFacturable[]);
            }),
          );
        }),

        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((atenciones) => {
        this.atencionesDisponibles.set(atenciones);
        this.cargandoAtenciones.set(false);
      });
  }

  agregarConcepto(): void {
    if (this.conceptos().length >= 100) {
      return;
    }

    this.conceptos.update((conceptos) => [
      ...conceptos,
      {
        id: this.siguienteId++,
        descripcion: '',
        cantidad: 1,
        precioUnitario: null,
        descuento: 0,
        impuestoId: null,
      },
    ]);
  }

  eliminarConcepto(id: number): void {
    if (this.conceptos().length <= 1) {
      return;
    }

    this.conceptos.update((conceptos) => conceptos.filter((concepto) => concepto.id !== id));
  }

  actualizarConcepto(id: number, cambios: Partial<ConceptoEditable>): void {
    this.conceptos.update((conceptos) =>
      conceptos.map((concepto) => (concepto.id === id ? { ...concepto, ...cambios } : concepto)),
    );
  }

  private calcularBruto(concepto: ConceptoEditable): bigint | null {
    const cantidad = concepto.cantidad;
    const precio = concepto.precioUnitario;

    if (
      cantidad === null ||
      precio === null ||
      !Number.isInteger(cantidad) ||
      cantidad < 1 ||
      cantidad > 2147483647 ||
      !Number.isFinite(precio) ||
      precio < 0.01 ||
      precio > 9999999999.99
    ) {
      return null;
    }

    const partes = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/.exec(String(precio));

    if (!partes) {
      return null;
    }

    const centavos = BigInt(partes[1]) * 100n + BigInt((partes[2] ?? '').padEnd(2, '0'));

    const subtotal = BigInt(cantidad) * centavos;

    return subtotal <= this.maximoCentavos ? subtotal : null;
  }

  private calcularDescuento(concepto: ConceptoEditable): bigint | null {
    const importe = concepto.descuento ?? 0;
    const partes = /^(0|[1-9]\d{0,11})(?:\.(\d{1,2}))?$/.exec(String(importe));

    if (!Number.isFinite(importe) || !partes) {
      return null;
    }

    const centavos = BigInt(partes[1]) * 100n + BigInt((partes[2] ?? '').padEnd(2, '0'));

    return centavos <= this.maximoCentavos ? centavos : null;
  }

  private calcularSubtotal(concepto: ConceptoEditable): bigint | null {
    const bruto = this.calcularBruto(concepto);
    const descuento = this.calcularDescuento(concepto);

    return bruto !== null && descuento !== null && descuento < bruto
      ? bruto - descuento
      : null;
  }

  private calcularIva(concepto: ConceptoEditable, subtotal: bigint): bigint | null {
    const impuesto = this.impuestos().find((registro) => registro.id === concepto.impuestoId);

    if (!impuesto) {
      return null;
    }

    const partes = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(String(impuesto.tarifa));

    if (!partes) {
      return null;
    }

    const tarifa = BigInt(partes[1]) * 10000n + BigInt((partes[2] ?? '').padEnd(4, '0'));

    const iva = (subtotal * tarifa + 500000n) / 1000000n;

    return subtotal + iva <= this.maximoCentavos ? iva : null;
  }

  subtotalConcepto(concepto: ConceptoEditable): number {
    return Number(this.calcularSubtotal(concepto) ?? 0n) / 100;
  }

  readonly totales = computed(() => {
    let subtotal = 0n;
    let descuentos = 0n;
    let impuestos = 0n;
    let valido = true;
    let importesCompletos = true;

    for (const concepto of this.conceptos()) {
      const descripcion = concepto.descripcion.trim();
      const base = this.calcularSubtotal(concepto);

      if (!descripcion || descripcion.length > 300) {
        valido = false;
      }

      if (base === null) {
        importesCompletos = false;
        continue;
      }

      subtotal += base;
      descuentos += this.calcularDescuento(concepto) ?? 0n;

      const iva = this.calcularIva(concepto, base);

      if (iva === null) {
        importesCompletos = false;
        continue;
      }

      impuestos += iva;
    }

    const total = subtotal + impuestos;

    const dentroLimite =
      total > 0n && total <= this.maximoCentavos && subtotal + descuentos <= this.maximoCentavos;

    return {
      bruto: Number(subtotal + descuentos) / 100,
      descuento: Number(descuentos) / 100,
      subtotal: Number(subtotal) / 100,
      impuestos: Number(impuestos) / 100,
      total: Number(total) / 100,

      importesCompletos: importesCompletos && dentroLimite,

      valido: valido && importesCompletos && dentroLimite,
    };
  });

  guardarFactura(): void {
    this.mensajeError.set('');

    if (
      this.guardando() ||
      this.cargandoAtenciones() ||
      this.buscandoPacientes() ||
      this.errorAtenciones() ||
      !this.cargaCorrecta()
    ) {
      return;
    }

    if (this.pacienteId === null || !this.pacienteSeleccionado) {
      this.mensajeError.set('Seleccione un paciente activo.');

      return;
    }

    if (
      this.atencionId !== null &&
      !this.atencionesDisponibles().some((atencion) => atencion.id === this.atencionId)
    ) {
      this.mensajeError.set('La atención seleccionada no está disponible.');

      return;
    }

    if (!this.totales().valido) {
      this.mensajeError.set('Complete los conceptos, cantidades, precios, descuentos e impuestos válidos. El descuento debe ser menor que el importe del concepto.');

      return;
    }

    const datos: DatosFactura = {
      pacienteId: this.pacienteId,
      atencionId: this.atencionId,

      detalles: this.conceptos().map((concepto) => ({
        descripcion: concepto.descripcion.trim(),
        cantidad: concepto.cantidad!,
        precioUnitario: concepto.precioUnitario!,
        descuento: concepto.descuento ?? 0,
        impuestoIds: [concepto.impuestoId!],
      })),
    };

    if (this.usarOtroComprador) {
      const nombre = this.comprador.nombre.trim();

      const identificacion = this.comprador.identificacion.trim();

      if (!nombre || !identificacion) {
        this.mensajeError.set('Complete los datos del comprador.');

        return;
      }

      datos.comprador = {
        nombre,
        identificacion,
        tipoIdentificacion: this.comprador.tipoIdentificacion,

        direccion: this.comprador.direccion?.trim() || null,

        correo: this.comprador.correo?.trim() || null,
      };
    }

    this.guardando.set(true);

    this.facturasService
      .registrarFactura(datos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (factura) => {
          this.guardando.set(false);

          this.notificaciones.exito('Factura interna registrada correctamente.');

          this.router.navigate(['/facturacion', factura.id]);
        },

        error: (error) => {
          this.guardando.set(false);
          this.mensajeError.set(mensajeErrorApi(error));
        },
      });
  }
}
