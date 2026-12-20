import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  AtencionApi,
  HistorialApiService,
  PacienteHistorial,
} from '../../../core/services/historial-api';

import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-historial-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe],
  templateUrl: './historial-detalle.html',
  styleUrl: './historial-detalle.css',
})
export class HistorialDetalle {
  private route = inject(ActivatedRoute);
  private historialService = inject(HistorialApiService);
  private sesionService = inject(SesionService);

  pacienteId = Number(this.route.snapshot.paramMap.get('id'));

  paciente = signal<PacienteHistorial | null>(null);
  atenciones = signal<AtencionApi[]>([]);

  cargando = signal(true);
  mensajeError = signal('');

  totalAtenciones = signal(0);
  totalPaginas = signal(0);

  pagina = 1;
  limite = 10;

  puedeRegistrar = computed(
    () => this.sesionService.usuarioActual()?.rol === 'Médico' && this.paciente()?.estado === true,
  );

  constructor() {
    this.cargarHistorial();
  }

  cargarHistorial(): void {
    this.mensajeError.set('');

    if (!Number.isSafeInteger(this.pacienteId) || this.pacienteId <= 0) {
      this.mensajeError.set('Identificador de paciente inválido.');
      this.cargando.set(false);
      return;
    }

    this.cargando.set(true);

    this.historialService
      .obtenerHistorialPaciente(this.pacienteId, this.pagina, this.limite)
      .subscribe({
        next: (resultado) => {
          this.paciente.set(resultado.paciente);
          this.atenciones.set(resultado.atenciones);

          this.totalAtenciones.set(resultado.paginacion.total);
          this.totalPaginas.set(resultado.paginacion.totalPaginas);

          this.cargando.set(false);
        },

        error: (error) => {
          this.paciente.set(null);
          this.atenciones.set([]);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas() || this.cargando()) {
      return;
    }

    this.pagina = pagina;
    this.cargarHistorial();
  }
}
