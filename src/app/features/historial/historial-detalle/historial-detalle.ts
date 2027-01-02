import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  AntecedentesClinicosApi,
  AtencionApi,
  HistorialApiService,
  PacienteHistorial,
} from '../../../core/services/historial-api';

import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-historial-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe, FormsModule],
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

  antecedentesActuales = signal<AntecedentesClinicosApi | null>(null);
  antecedentesCargando = signal(false);
  antecedentesListos = signal(false);
  editandoAntecedentes = signal(false);
  guardandoAntecedentes = signal(false);
  conflictoAntecedentes = signal(false);
  errorAntecedentes = signal('');
  avisoAntecedentes = signal('');

  antecedentesTexto = '';
  alergiasTexto = '';
  motivoCambio = '';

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
          this.cargarAntecedentes();
        },
        error: (error) => {
          this.paciente.set(null);
          this.atenciones.set([]);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  cargarAntecedentes(): void {
    if (!this.paciente() || this.antecedentesCargando() || this.guardandoAntecedentes()) {
      return;
    }

    this.antecedentesCargando.set(true);
    this.antecedentesListos.set(false);
    this.errorAntecedentes.set('');
    this.antecedentesActuales.set(null);

    this.historialService.obtenerAntecedentes(this.pacienteId).subscribe({
      next: (resultado) => {
        this.antecedentesActuales.set(resultado.actual);
        this.antecedentesListos.set(true);
        this.antecedentesCargando.set(false);
      },
      error: (error) => {
        this.errorAntecedentes.set(mensajeErrorApi(error));
        this.antecedentesCargando.set(false);
      },
    });
  }

  editarAntecedentes(): void {
    if (!this.puedeRegistrar() || !this.antecedentesListos() || this.antecedentesCargando()) {
      return;
    }

    const actual = this.antecedentesActuales();

    this.antecedentesTexto = actual?.antecedentes ?? '';
    this.alergiasTexto = actual?.alergias ?? '';
    this.motivoCambio = '';
    this.errorAntecedentes.set('');
    this.avisoAntecedentes.set('');
    this.conflictoAntecedentes.set(false);
    this.editandoAntecedentes.set(true);
  }

  cancelarAntecedentes(): void {
    if (this.guardandoAntecedentes()) {
      return;
    }

    this.editandoAntecedentes.set(false);
    this.errorAntecedentes.set('');
    this.antecedentesTexto = '';
    this.alergiasTexto = '';
    this.motivoCambio = '';

    if (this.conflictoAntecedentes()) {
      this.conflictoAntecedentes.set(false);
      this.cargarAntecedentes();
    }
  }

  guardarAntecedentes(): void {
    if (
      !this.puedeRegistrar() ||
      !this.editandoAntecedentes() ||
      this.guardandoAntecedentes() ||
      this.conflictoAntecedentes()
    ) {
      return;
    }

    const actual = this.antecedentesActuales();
    const antecedentes = this.antecedentesTexto.trim() || null;
    const alergias = this.alergiasTexto.trim() || null;
    const motivo = this.motivoCambio.trim();

    this.errorAntecedentes.set('');

    if (motivo.length < 5 || motivo.length > 500) {
      this.errorAntecedentes.set('Indique una justificación de entre 5 y 500 caracteres.');
      return;
    }

    if ((antecedentes?.length ?? 0) > 2000 || (alergias?.length ?? 0) > 2000) {
      this.errorAntecedentes.set('Cada campo admite hasta 2000 caracteres.');
      return;
    }

    if (antecedentes === (actual?.antecedentes ?? null) && alergias === (actual?.alergias ?? null)) {
      this.errorAntecedentes.set('No se han realizado cambios.');
      return;
    }

    this.guardandoAntecedentes.set(true);

    this.historialService
      .actualizarAntecedentes(this.pacienteId, {
        versionActual: actual?.id ?? null,
        antecedentes,
        alergias,
        motivo,
      })
      .subscribe({
        next: (resultado) => {
          this.antecedentesActuales.set(resultado.actual);
          this.guardandoAntecedentes.set(false);
          this.cancelarAntecedentes();
          this.avisoAntecedentes.set('Antecedentes y alergias actualizados correctamente.');
        },
        error: (error) => {
          this.guardandoAntecedentes.set(false);
          this.errorAntecedentes.set(mensajeErrorApi(error));

          if (
            error instanceof HttpErrorResponse &&
            error.status === 409 &&
            error.error?.codigo === 'ANTECEDENTES_VERSION_DESACTUALIZADA'
          ) {
            this.conflictoAntecedentes.set(true);
          }
        },
      });
  }

  cambiarPagina(pagina: number): void {
    if (
      pagina < 1 ||
      pagina > this.totalPaginas() ||
      this.cargando() ||
      this.editandoAntecedentes() ||
      this.antecedentesCargando()
    ) {
      return;
    }

    this.pagina = pagina;
    this.cargarHistorial();
  }
}
