import { Component, DestroyRef, inject, signal } from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, expand, forkJoin, reduce } from 'rxjs';

import { PacientesApiService } from '../../../core/services/pacientes-api';

import { CitaApi, CitasApiService } from '../../../core/services/citas-api';

import { DatosAtencion, HistorialApiService } from '../../../core/services/historial-api';

import { NotificacionesService } from '../../../core/services/notificaciones';
import { SesionService } from '../../../core/services/sesion';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { Paciente } from '../../../shared/models/paciente.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-atencion-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialog],
  templateUrl: './atencion-formulario.html',
  styleUrl: './atencion-formulario.css',
})
export class AtencionFormulario {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private pacientesService = inject(PacientesApiService);
  private citasService = inject(CitasApiService);
  private historialService = inject(HistorialApiService);
  private notificaciones = inject(NotificacionesService);
  private sesionService = inject(SesionService);

  pacienteId = Number(this.route.snapshot.paramMap.get('id'));

  paciente = signal<Paciente | null>(null);
  citasDisponibles = signal<CitaApi[]>([]);

  cargando = signal(true);
  guardando = signal(false);
  mensajeError = signal('');

  atencionPendiente = signal<DatosAtencion | null>(null);

  formulario = this.fb.group({
    citaId: this.fb.nonNullable.control(0, [Validators.required, Validators.min(1)]),

    sintomas: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(2000)]),

    diagnostico: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(2000)]),

    tratamiento: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(2000)]),

    observaciones: this.fb.nonNullable.control('', Validators.maxLength(2000)),

    temperatura: this.fb.control<number | null>(null, [Validators.min(25), Validators.max(45)]),

    presionArterial: this.fb.nonNullable.control('', Validators.pattern(/^\d{2,3}\/\d{2,3}$/)),

    frecuenciaCardiaca: this.fb.control<number | null>(null, [
      Validators.min(20),
      Validators.max(250),
      Validators.pattern(/^\d+$/),
    ]),

    peso: this.fb.control<number | null>(null, [Validators.min(0.01), Validators.max(500)]),

    estatura: this.fb.control<number | null>(null, [Validators.min(0.001), Validators.max(3)]),
  });

  constructor() {
    if (this.sesionService.usuarioActual()?.rol !== 'Médico') {
      this.mensajeError.set('Solo un médico puede registrar atenciones clínicas.');

      this.cargando.set(false);
      return;
    }

    if (!Number.isSafeInteger(this.pacienteId) || this.pacienteId <= 0) {
      this.mensajeError.set('Identificador de paciente inválido.');
      this.cargando.set(false);
      return;
    }

    this.cargarInformacion();
  }

  cargarInformacion(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    const consultarCitas = (pagina: number) =>
      this.citasService.listarCitas({
        pacienteId: this.pacienteId,
        estado: 'En atención',
        pagina,
        limite: 100,
      });

    const citas = consultarCitas(1).pipe(
      expand((resultado) =>
        resultado.paginacion.pagina < resultado.paginacion.totalPaginas
          ? consultarCitas(resultado.paginacion.pagina + 1)
          : EMPTY,
      ),

      reduce((registros, resultado) => [...registros, ...resultado.citas], [] as CitaApi[]),
    );

    forkJoin({
      paciente: this.pacientesService.obtenerPacientePorId(this.pacienteId),

      citas,
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ paciente, citas }) => {
          this.paciente.set(paciente);
          this.citasDisponibles.set(citas);

          if (citas.length === 1) {
            this.formulario.controls.citaId.setValue(citas[0].id);
          }

          this.cargando.set(false);
        },

        error: (error) => {
          this.paciente.set(null);
          this.citasDisponibles.set([]);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  get citaSeleccionada(): CitaApi | undefined {
    const id = this.formulario.controls.citaId.value;

    return this.citasDisponibles().find((cita) => cita.id === id);
  }

  guardarAtencion(): void {
    this.mensajeError.set('');

    if (
      !this.paciente()?.estado ||
      this.guardando() ||
      this.cargando() ||
      this.sesionService.usuarioActual()?.rol !== 'Médico'
    ) {
      return;
    }

    const actuales = this.formulario.getRawValue();

    this.formulario.patchValue({
      sintomas: actuales.sintomas.trim(),
      diagnostico: actuales.diagnostico.trim(),
      tratamiento: actuales.tratamiento.trim(),
      observaciones: actuales.observaciones.trim(),
      presionArterial: actuales.presionArterial.trim(),
    });

    if (this.formulario.invalid || !this.citaSeleccionada) {
      this.formulario.markAllAsTouched();

      this.mensajeError.set('Complete los campos obligatorios y verifique las mediciones.');

      return;
    }

    const datos = this.formulario.getRawValue();

    const mediciones = [datos.temperatura, datos.frecuenciaCardiaca, datos.peso, datos.estatura];

    if (mediciones.some((valor) => valor !== null && !Number.isFinite(valor))) {
      this.mensajeError.set('Las mediciones ingresadas no son válidas.');
      return;
    }

    this.atencionPendiente.set({
      ...datos,
      observaciones: datos.observaciones || null,
      presionArterial: datos.presionArterial || null,
    });
  }

  cancelarRegistro(): void {
    this.atencionPendiente.set(null);
  }

  confirmarRegistro(): void {
    const datos = this.atencionPendiente();

    if (!datos || this.guardando()) {
      return;
    }

    this.atencionPendiente.set(null);
    this.guardando.set(true);

    this.historialService
      .registrarAtencion(datos)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          this.guardando.set(false);

          this.notificaciones.exito('Atención registrada y cita finalizada correctamente.');

          this.router.navigate([
            '/historial',
            this.pacienteId,
            'atenciones',
            resultado.atencion.id,
          ]);
        },

        error: (error) => {
          this.guardando.set(false);
          this.mensajeError.set(mensajeErrorApi(error));
        },
      });
  }
}
