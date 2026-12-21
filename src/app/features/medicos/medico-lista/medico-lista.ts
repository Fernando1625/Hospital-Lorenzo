import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, forkJoin, startWith, switchMap, timer } from 'rxjs';

import { EstadoMedico, MedicoApi, MedicosApiService } from '../../../core/services/medicos-api';

import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-medicos-lista',
  standalone: true,
  imports: [FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './medico-lista.html',
  styleUrl: './medico-lista.css',
})
export class MedicosLista {
  private medicosService = inject(MedicosApiService);
  private notificaciones = inject(NotificacionesService);

  private consultas = new Subject<void>();

  busqueda = '';
  filtroEstado: EstadoMedico = 'todos';

  pagina = 1;
  limite = 10;

  medicos = signal<MedicoApi[]>([]);

  totalRegistros = signal(0);
  totalPaginas = signal(0);

  totalMedicos = signal<number | null>(null);
  medicosActivos = signal<number | null>(null);
  medicosInactivos = signal<number | null>(null);

  cargando = signal(true);
  guardando = signal(false);
  mensajeError = signal('');

  medicoSeleccionado = signal<MedicoApi | null>(null);

  constructor() {
    this.consultas
      .pipe(
        startWith(undefined),

        switchMap(() => {
          this.cargando.set(true);
          this.mensajeError.set('');

          return timer(250).pipe(
            switchMap(() =>
              forkJoin({
                listado: this.medicosService.listarMedicos(
                  this.busqueda,
                  this.filtroEstado,
                  this.pagina,
                  this.limite,
                ),

                activos: this.medicosService.listarMedicos('', 'activo', 1, 1),

                inactivos: this.medicosService.listarMedicos('', 'inactivo', 1, 1),
              }),
            ),

            catchError((error) => {
              this.mensajeError.set(mensajeErrorApi(error));
              this.medicos.set([]);
              this.totalRegistros.set(0);
              this.totalPaginas.set(0);
              this.totalMedicos.set(null);
              this.medicosActivos.set(null);
              this.medicosInactivos.set(null);
              this.cargando.set(false);

              return EMPTY;
            }),
          );
        }),

        takeUntilDestroyed(),
      )
      .subscribe(({ listado, activos, inactivos }) => {
        const ultimaPagina = Math.max(listado.paginacion.totalPaginas, 1);

        if (this.pagina > ultimaPagina) {
          this.pagina = ultimaPagina;
          this.cargarMedicos();
          return;
        }

        this.medicos.set(listado.medicos);
        this.totalRegistros.set(listado.paginacion.total);
        this.totalPaginas.set(listado.paginacion.totalPaginas);

        this.medicosActivos.set(activos.paginacion.total);
        this.medicosInactivos.set(inactivos.paginacion.total);

        this.totalMedicos.set(activos.paginacion.total + inactivos.paginacion.total);

        this.cargando.set(false);
      });
  }

  cargarMedicos(): void {
    this.consultas.next();
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargarMedicos();
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }

    this.pagina = pagina;
    this.cargarMedicos();
  }

  solicitarCambioEstado(medico: MedicoApi): void {
    this.medicoSeleccionado.set(medico);
  }

  cancelarCambioEstado(): void {
    this.medicoSeleccionado.set(null);
  }

  confirmarCambioEstado(): void {
    const medico = this.medicoSeleccionado();

    if (!medico || this.guardando()) {
      return;
    }

    this.guardando.set(true);
    this.medicoSeleccionado.set(null);

    this.medicosService.cambiarEstadoMedico(medico.id, !medico.estado).subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito('Estado del médico actualizado correctamente.');

        this.cargarMedicos();
      },

      error: (error) => {
        this.guardando.set(false);
        this.notificaciones.error(mensajeErrorApi(error));
      },
    });
  }
}
