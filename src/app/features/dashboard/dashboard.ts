import { Component, computed, inject, signal, DestroyRef } from '@angular/core';

import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { DashboardService, ResumenDashboard } from '../../core/services/dashboard';

import { SesionService } from '../../core/services/sesion';
import { mensajeErrorApi } from '../../core/config/api';

import { ModuloSistema, tienePermiso } from '../../core/config/permisos';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, DecimalPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly dashboardService = inject(DashboardService);
  private readonly sesionService = inject(SesionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly usuarioActual = this.sesionService.usuarioActual;

  readonly resumen = signal<ResumenDashboard | null>(null);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');

  constructor() {
    this.cargarResumen();
  }

  cargarResumen(): void {
    if (this.cargando()) {
      return;
    }

    this.cargando.set(true);
    this.errorCarga.set('');

    this.dashboardService
      .obtenerResumen()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe({
        next: (resumen) => this.resumen.set(resumen),

        error: (error) => {
          this.resumen.set(null);
          this.errorCarga.set(mensajeErrorApi(error));
        },
      });
  }

  puedeAcceder(modulo: ModuloSistema): boolean {
    const usuario = this.usuarioActual();

    return !!usuario && usuario.estado && tienePermiso(usuario.rol, modulo);
  }

  readonly totalPacientes = computed(() => this.resumen()?.pacientes?.total ?? 0);

  readonly pacientesActivos = computed(() => this.resumen()?.pacientes?.activos ?? 0);

  readonly totalMedicos = computed(() => this.resumen()?.medicos?.total ?? 0);

  readonly medicosActivos = computed(() => this.resumen()?.medicos?.activos ?? 0);

  readonly totalCitas = computed(() => this.resumen()?.citas?.total ?? 0);

  readonly citasProgramadas = computed(() => this.resumen()?.citas?.programadas ?? 0);

  readonly citasConfirmadas = computed(() => this.resumen()?.citas?.confirmadas ?? 0);

  readonly citasEnAtencion = computed(() => this.resumen()?.citas?.enAtencion ?? 0);

  readonly citasAtendidas = computed(() => this.resumen()?.citas?.atendidas ?? 0);

  readonly citasCanceladas = computed(() => this.resumen()?.citas?.canceladas ?? 0);

  readonly citasNoAsistio = computed(() => this.resumen()?.citas?.noAsistio ?? 0);

  readonly totalFacturas = computed(() => this.resumen()?.facturacion?.total ?? 0);

  readonly facturasPagadas = computed(() => this.resumen()?.facturacion?.pagadas ?? 0);

  readonly facturasPendientes = computed(() => this.resumen()?.facturacion?.pendientes ?? 0);

  readonly facturasAnuladas = computed(() => this.resumen()?.facturacion?.anuladas ?? 0);

  readonly montoPagado = computed(() => this.resumen()?.facturacion?.montoPagado ?? '0.00');

  readonly montoPendiente = computed(
    () => this.resumen()?.facturacion?.montoPendienteBruto ?? '0.00',
  );
}
