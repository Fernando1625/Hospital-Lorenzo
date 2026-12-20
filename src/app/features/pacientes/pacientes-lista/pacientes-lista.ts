import { Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Subject, timer, switchMap, catchError, finalize, EMPTY } from 'rxjs';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PacientesApiService, EstadoPaciente } from '../../../core/services/pacientes-api';

import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

import { Paciente } from '../../../shared/models/paciente.model';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-pacientes-lista',
  standalone: true,
  imports: [FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './pacientes-lista.html',
  styleUrl: './pacientes-lista.css',
})
export class PacientesLista {
  private readonly pacientesService = inject(PacientesApiService);
  private readonly sesionService = inject(SesionService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly consultas = new Subject<void>();

  readonly pacientes = signal<Paciente[]>([]);
  readonly busqueda = signal('');
  readonly filtroEstado = signal<EstadoPaciente>('todos');

  readonly pagina = signal(1);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);

  readonly cargando = signal(false);
  readonly procesando = signal(false);
  readonly errorCarga = signal('');

  readonly pacienteSeleccionado = signal<Paciente | null>(null);

  readonly puedeGestionar = computed(() => {
    const rol = this.sesionService.usuarioActual()?.rol;

    return rol === 'Administrador' || rol === 'Recepción';
  });

  constructor() {
    this.consultas
      .pipe(
        switchMap(() => {
          this.cargando.set(true);
          this.errorCarga.set('');

          return timer(250).pipe(
            switchMap(() =>
              this.pacientesService.listarPacientes(
                this.busqueda().trim(),
                this.filtroEstado(),
                this.pagina(),
                10,
              ),
            ),

            catchError((error) => {
              this.pacientes.set([]);
              this.total.set(0);
              this.totalPaginas.set(0);

              this.errorCarga.set(mensajeErrorApi(error));

              return EMPTY;
            }),

            finalize(() => this.cargando.set(false)),
          );
        }),

        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((resultado) => {
        this.pacientes.set(resultado.pacientes);

        this.total.set(resultado.paginacion.total);

        this.totalPaginas.set(resultado.paginacion.totalPaginas);

        const ultimaPagina = Math.max(1, resultado.paginacion.totalPaginas);

        if (this.pagina() > ultimaPagina) {
          this.pagina.set(ultimaPagina);
          this.cargarPacientes();
        }
      });

    this.cargarPacientes();
  }

  cargarPacientes(): void {
    this.consultas.next();
  }

  cambiarBusqueda(valor: string): void {
    this.busqueda.set(valor);
    this.pagina.set(1);
    this.cargarPacientes();
  }

  cambiarFiltro(estado: EstadoPaciente): void {
    this.filtroEstado.set(estado);
    this.pagina.set(1);
    this.cargarPacientes();
  }

  cambiarPagina(pagina: number): void {
    if (this.cargando() || pagina < 1 || pagina > this.totalPaginas()) {
      return;
    }

    this.pagina.set(pagina);
    this.cargarPacientes();
  }

  solicitarCambioEstado(paciente: Paciente): void {
    if (this.puedeGestionar() && !this.procesando()) {
      this.pacienteSeleccionado.set(paciente);
    }
  }

  confirmarCambioEstado(): void {
    const paciente = this.pacienteSeleccionado();

    if (!paciente || !this.puedeGestionar() || this.procesando()) {
      return;
    }

    this.pacienteSeleccionado.set(null);
    this.procesando.set(true);

    this.pacientesService
      .cambiarEstadoPaciente(paciente.id, !paciente.estado)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificaciones.exito('Estado del paciente actualizado correctamente.');

          this.cargarPacientes();
        },

        error: (error) => {
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }

  cancelarCambioEstado(): void {
    this.pacienteSeleccionado.set(null);
  }
}
