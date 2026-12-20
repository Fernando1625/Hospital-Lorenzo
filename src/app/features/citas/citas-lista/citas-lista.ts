import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, forkJoin, startWith, switchMap, timer } from 'rxjs';

import { CambioEstadoCita, CitaApi, CitasApiService } from '../../../core/services/citas-api';

import { EstadoCita } from '../../../shared/models/cita.model';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-citas-lista',
  standalone: true,
  imports: [FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './citas-lista.html',
  styleUrl: './citas-lista.css',
})
export class CitasLista {
  private citasService = inject(CitasApiService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  private consultas = new Subject<void>();

  busqueda = '';
  filtroEstado: EstadoCita | 'todos' = 'todos';
  filtroFecha = '';

  pagina = 1;
  limite = 10;

  citas = signal<CitaApi[]>([]);

  totalRegistros = signal(0);
  totalPaginas = signal(0);

  totalCitas = signal<number | null>(null);
  programadas = signal<number | null>(null);
  confirmadas = signal<number | null>(null);
  canceladas = signal<number | null>(null);

  cargando = signal(true);
  guardando = signal(false);
  mensajeError = signal('');

  operacion = signal<{
    cita: CitaApi;
    estado: CambioEstadoCita;
  } | null>(null);

  rol = computed(() => this.sesionService.usuarioActual()?.rol);

  puedeGestionar = computed(() => this.rol() === 'Administrador' || this.rol() === 'Recepción');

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
                listado: this.citasService.listarCitas({
                  buscar: this.busqueda,
                  estado: this.filtroEstado,
                  fecha: this.filtroFecha,
                  pagina: this.pagina,
                  limite: this.limite,
                }),

                total: this.citasService.listarCitas({
                  limite: 1,
                }),

                programadas: this.citasService.listarCitas({
                  estado: 'Programada',
                  limite: 1,
                }),

                confirmadas: this.citasService.listarCitas({
                  estado: 'Confirmada',
                  limite: 1,
                }),

                canceladas: this.citasService.listarCitas({
                  estado: 'Cancelada',
                  limite: 1,
                }),
              }),
            ),

            catchError((error) => {
              this.mensajeError.set(mensajeErrorApi(error));

              this.citas.set([]);
              this.totalRegistros.set(0);
              this.totalPaginas.set(0);

              this.totalCitas.set(null);
              this.programadas.set(null);
              this.confirmadas.set(null);
              this.canceladas.set(null);

              this.cargando.set(false);

              return EMPTY;
            }),
          );
        }),

        takeUntilDestroyed(),
      )
      .subscribe((resultado) => {
        const listado = resultado.listado;

        const ultimaPagina = Math.max(listado.paginacion.totalPaginas, 1);

        if (this.pagina > ultimaPagina) {
          this.pagina = ultimaPagina;
          this.cargarCitas();
          return;
        }

        this.citas.set(listado.citas);
        this.totalRegistros.set(listado.paginacion.total);
        this.totalPaginas.set(listado.paginacion.totalPaginas);

        this.totalCitas.set(resultado.total.paginacion.total);
        this.programadas.set(resultado.programadas.paginacion.total);
        this.confirmadas.set(resultado.confirmadas.paginacion.total);
        this.canceladas.set(resultado.canceladas.paginacion.total);

        this.cargando.set(false);
      });
  }

  cargarCitas(): void {
    this.consultas.next();
  }

  aplicarFiltros(): void {
    this.pagina = 1;
    this.cargarCitas();
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }

    this.pagina = pagina;
    this.cargarCitas();
  }

  puedeModificar(cita: CitaApi): boolean {
    return this.puedeGestionar() && ['Programada', 'Confirmada'].includes(cita.estado);
  }

  estadosPermitidos(cita: CitaApi): CambioEstadoCita[] {
    const estados: CambioEstadoCita[] = [];

    if (cita.estado === 'Programada' && this.puedeGestionar()) {
      estados.push('Confirmada');
    }

    if (['Programada', 'Confirmada'].includes(cita.estado)) {
      if (this.puedeGestionar()) {
        estados.push('Cancelada');
      }

      if (this.rol() === 'Administrador' || this.rol() === 'Recepción' || this.rol() === 'Médico') {
        estados.push('No asistió');
      }
    }

    if (
      cita.estado === 'Confirmada' &&
      (this.rol() === 'Administrador' || this.rol() === 'Médico')
    ) {
      estados.push('En atención');
    }

    return estados;
  }

  textoAccion(estado: CambioEstadoCita): string {
    const textos: Record<CambioEstadoCita, string> = {
      Confirmada: 'Confirmar cita',
      'En atención': 'Iniciar atención',
      Cancelada: 'Cancelar cita',
      'No asistió': 'Registrar inasistencia',
    };

    return textos[estado];
  }

  claseEstado(estado: EstadoCita): string {
    const clases: Record<EstadoCita, string> = {
      Programada: 'programada',
      Confirmada: 'confirmada',
      'En atención': 'en-atencion',
      Atendida: 'atendida',
      Cancelada: 'cancelada',
      'No asistió': 'no-asistio',
    };

    return clases[estado];
  }

  solicitarCambio(cita: CitaApi, estado: CambioEstadoCita): void {
    if (!this.estadosPermitidos(cita).includes(estado)) {
      return;
    }

    this.operacion.set({ cita, estado });
  }

  cancelarOperacion(): void {
    this.operacion.set(null);
  }

  confirmarOperacion(): void {
    const operacion = this.operacion();

    if (!operacion || this.guardando()) {
      return;
    }

    this.guardando.set(true);
    this.operacion.set(null);

    this.citasService.cambiarEstadoCita(operacion.cita.id, operacion.estado).subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito(
          `La cita N.º ${operacion.cita.id} cambió al estado ${operacion.estado}.`,
        );

        this.cargarCitas();
      },

      error: (error) => {
        this.guardando.set(false);
        this.notificaciones.error(mensajeErrorApi(error));
      },
    });
  }
}
