import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, forkJoin, startWith, switchMap, timer } from 'rxjs';

import {
  FacturaApi,
  FacturasApiService,
  ResumenFacturacion,
} from '../../../core/services/facturas-api';

import { EstadoFactura } from '../../../shared/models/factura.model';
import { mensajeErrorApi } from '../../../core/config/api';

const fechaValida = (fecha: string): boolean => {
  if (!fecha) {
    return true;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha.startsWith('0000-')) {
    return false;
  }

  const instante = new Date(`${fecha}T00:00:00Z`);
  return !Number.isNaN(instante.getTime()) && instante.toISOString().slice(0, 10) === fecha;
};

@Component({
  selector: 'app-facturas-lista',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe, RouterLink],
  templateUrl: './facturas-lista.html',
  styleUrl: './facturas-lista.css',
})
export class FacturasLista {
  private facturasService = inject(FacturasApiService);

  private consultas = new Subject<void>();

  busqueda = '';
  filtroEstado: EstadoFactura | 'todos' = 'todos';
  fechaDesde = '';
  fechaHasta = '';

  pagina = 1;
  limite = 10;

  facturas = signal<FacturaApi[]>([]);
  resumen = signal<ResumenFacturacion | null>(null);

  totalRegistros = signal(0);
  totalPaginas = signal(0);

  cargando = signal(true);
  mensajeError = signal('');
  errorRango = signal('');

  readonly estados: EstadoFactura[] = ['Pendiente', 'Pagada', 'Anulada'];

  constructor() {
    this.consultas
      .pipe(
        startWith(undefined),

        switchMap(() => {
          this.cargando.set(true);
          this.mensajeError.set('');
          this.errorRango.set('');

          if (!fechaValida(this.fechaDesde) || !fechaValida(this.fechaHasta)) {
            this.errorRango.set('Ingrese fechas de calendario válidas.');
          } else if (this.fechaDesde && this.fechaHasta && this.fechaDesde > this.fechaHasta) {
            this.errorRango.set('La fecha hasta no puede ser anterior a la fecha desde.');
          }

          if (this.errorRango()) {
            this.facturas.set([]);
            this.totalRegistros.set(0);
            this.totalPaginas.set(0);
            this.cargando.set(false);
            return EMPTY;
          }

          return timer(250).pipe(
            switchMap(() =>
              forkJoin({
                listado: this.facturasService.listarFacturas(
                  this.busqueda,
                  this.filtroEstado,
                  this.pagina,
                  this.limite,
                  this.fechaDesde,
                  this.fechaHasta,
                ),

                resumen: this.facturasService.obtenerResumen(),
              }),
            ),

            catchError((error) => {
              this.facturas.set([]);
              this.resumen.set(null);
              this.totalRegistros.set(0);
              this.totalPaginas.set(0);
              this.mensajeError.set(mensajeErrorApi(error));
              this.cargando.set(false);

              return EMPTY;
            }),
          );
        }),

        takeUntilDestroyed(),
      )
      .subscribe(({ listado, resumen }) => {
        const ultimaPagina = Math.max(listado.paginacion.totalPaginas, 1);

        if (this.pagina > ultimaPagina) {
          this.pagina = ultimaPagina;
          this.cargarFacturas();
          return;
        }

        this.facturas.set(listado.facturas);
        this.resumen.set(resumen);

        this.totalRegistros.set(listado.paginacion.total);
        this.totalPaginas.set(listado.paginacion.totalPaginas);

        this.cargando.set(false);
      });
  }

  cargarFacturas(): void {
    this.consultas.next();
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargarFacturas();
  }

  limpiarFiltros(): void {
    this.busqueda = '';
    this.filtroEstado = 'todos';
    this.fechaDesde = '';
    this.fechaHasta = '';
    this.aplicarFiltros();
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }

    this.pagina = pagina;
    this.cargarFacturas();
  }
}
