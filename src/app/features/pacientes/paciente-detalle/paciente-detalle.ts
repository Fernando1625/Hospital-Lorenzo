import { Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PacientesApiService } from '../../../core/services/pacientes-api';
import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

import { Paciente } from '../../../shared/models/paciente.model';

@Component({
  selector: 'app-paciente-detalle',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './paciente-detalle.html',
  styleUrl: './paciente-detalle.css',
})
export class PacienteDetalle {
  private readonly route = inject(ActivatedRoute);
  private readonly pacientesService = inject(PacientesApiService);
  private readonly sesionService = inject(SesionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly paciente = signal<Paciente | null>(null);
  readonly cargando = signal(false);
  readonly errorCarga = signal('');

  readonly puedeGestionar = computed(() => {
    const rol = this.sesionService.usuarioActual()?.rol;

    return rol === 'Administrador' || rol === 'Recepción';
  });

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    if (!Number.isInteger(id) || id <= 0) {
      return;
    }

    this.cargando.set(true);

    this.pacientesService
      .obtenerPacientePorId(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe({
        next: (paciente) => this.paciente.set(paciente),

        error: (error) => {
          if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
            this.errorCarga.set(mensajeErrorApi(error));
          }
        },
      });
  }
}
