import { Component, inject } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { PacientesService } from '../../../core/services/pacientes';
import { MedicosService } from '../../../core/services/medicos';
import { CitasService } from '../../../core/services/citas';
import { HistorialService } from '../../../core/services/historial';
import { NotificacionesService } from '../../../core/services/notificaciones';

@Component({
  selector: 'app-atencion-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './atencion-formulario.html',
  styleUrl: './atencion-formulario.css'
})
export class AtencionFormulario {

  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  private pacientesService = inject(PacientesService);
  private medicosService = inject(MedicosService);
  private citasService = inject(CitasService);
  private historialService = inject(HistorialService);
  private notificaciones = inject(NotificacionesService);

  mensajeError = '';

  pacienteId = Number(
    this.route.snapshot.paramMap.get('id')
  );

  paciente = this.pacientesService.obtenerPacientePorId(
    this.pacienteId
  );

  citas = this.citasService.citas;
  atenciones = this.historialService.atenciones;

  get citasDisponibles() {
    const citasRegistradas = this.atenciones()
      .map(atencion => atencion.citaId)
      .filter(id => id !== null);

    return this.citas().filter(cita =>
      cita.pacienteId === this.pacienteId &&
      cita.estado === 'En atención' &&
      !citasRegistradas.includes(cita.id)
    );
  }

  formulario = this.fb.group({
    citaId: this.fb.nonNullable.control(
      0,
      [Validators.required, Validators.min(1)]
    ),

    sintomas: this.fb.nonNullable.control(
      '',
      [Validators.required, Validators.maxLength(2000)]
    ),

    diagnostico: this.fb.nonNullable.control(
      '',
      [Validators.required, Validators.maxLength(2000)]
    ),

    tratamiento: this.fb.nonNullable.control(
      '',
      [Validators.required, Validators.maxLength(2000)]
    ),

    observaciones: this.fb.nonNullable.control(
      '',
      Validators.maxLength(2000)
    ),

    temperatura: this.fb.control<number | null>(
      null,
      [Validators.min(25), Validators.max(45)]
    ),

    presionArterial: this.fb.nonNullable.control(
      '',
      Validators.pattern(/^\d{2,3}\/\d{2,3}$/)
    ),

    frecuenciaCardiaca: this.fb.control<number | null>(
      null,
      [Validators.min(20), Validators.max(250)]
    ),

    peso: this.fb.control<number | null>(
      null,
      [Validators.min(0.1), Validators.max(500)]
    ),

    estatura: this.fb.control<number | null>(
      null,
      [Validators.min(0.01), Validators.max(3)]
    )
  });

  get citaSeleccionada() {
    const id = this.formulario.controls.citaId.value;

    return this.citasDisponibles.find(
      cita => cita.id === id
    );
  }

  get medicoSeleccionado() {
    const medicoId = this.citaSeleccionada?.medicoId;

    return medicoId !== undefined
      ? this.medicosService.obtenerMedicoPorId(medicoId)
      : undefined;
  }

  get fechaActual(): string {
    const hoy = new Date();

    return (
      `${hoy.getFullYear()}-` +
      `${String(hoy.getMonth() + 1).padStart(2, '0')}-` +
      `${String(hoy.getDate()).padStart(2, '0')}`
    );
  }

  guardarAtencion(): void {
    this.mensajeError = '';

    if (!this.paciente || !this.paciente.estado) {
      this.mostrarError(
        'El paciente no existe o está inactivo.'
      );
      return;
    }

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();

      this.mostrarError(
        'Complete los campos obligatorios y verifique los signos vitales.'
      );
      return;
    }

    const datos = this.formulario.getRawValue();
    const cita = this.citaSeleccionada;

    if (!cita || !this.medicoSeleccionado) {
      this.mostrarError(
        'Debe seleccionar una cita médica válida.'
      );
      return;
    }

    if (
      !datos.sintomas.trim() ||
      !datos.diagnostico.trim() ||
      !datos.tratamiento.trim()
    ) {
      this.mostrarError(
        'Los síntomas, diagnóstico y tratamiento son obligatorios.'
      );
      return;
    }

    const camposNumericos = [
      datos.temperatura,
      datos.frecuenciaCardiaca,
      datos.peso,
      datos.estatura
    ];

    const valoresInvalidos = camposNumericos.some(
      valor =>
        valor !== null &&
        (!Number.isFinite(valor) || valor <= 0)
    );

    if (valoresInvalidos) {
      this.mostrarError(
        'Las mediciones deben ser números positivos.'
      );
      return;
    }

    const registrado = this.historialService.registrarAtencion({
      pacienteId: this.pacienteId,
      medicoId: cita.medicoId,
      citaId: cita.id,
      fechaAtencion: this.fechaActual,

      sintomas: datos.sintomas.trim(),
      diagnostico: datos.diagnostico.trim(),
      tratamiento: datos.tratamiento.trim(),
      observaciones: datos.observaciones.trim(),

      temperatura: datos.temperatura,
      presionArterial: datos.presionArterial.trim() || null,
      frecuenciaCardiaca: datos.frecuenciaCardiaca,
      peso: datos.peso,
      estatura: datos.estatura
    });

    if (!registrado) {
      this.mostrarError(
        'No se pudo registrar la atención. Revise los datos ingresados.'
      );
      return;
    }

    this.notificaciones.exito(
      'La atención médica fue registrada correctamente.'
    );

    this.router.navigate([
      '/historial',
      this.pacienteId
    ]);
  }

  private mostrarError(mensaje: string): void {
    this.mensajeError = mensaje;
    this.notificaciones.error(mensaje);
  }
}