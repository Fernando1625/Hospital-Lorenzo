import { Component, inject, signal, DestroyRef } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PacientesApiService } from '../../../core/services/pacientes-api';
import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-paciente-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './paciente-formulario.html',
  styleUrl: './paciente-formulario.css',
})
export class PacienteFormulario {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly pacientesService = inject(PacientesApiService);
  private readonly sesionService = inject(SesionService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  modoEdicion = false;
  pacienteId: number | null = null;

  readonly cargando = signal(false);
  readonly procesando = signal(false);
  readonly pacienteNoEncontrado = signal(false);
  readonly mensajeError = signal('');
  readonly errorCarga = signal('');

  readonly fechaMaxima = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  readonly formulario = this.fb.nonNullable.group({
    cedula: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],

    nombres: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    apellidos: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    fechaNacimiento: ['', Validators.required],

    telefono: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],

    correo: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],

    direccion: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(250)]],
  });

  constructor() {
    const rol = this.sesionService.usuarioActual()?.rol;

    if (rol !== 'Administrador' && rol !== 'Recepción') {
      this.errorCarga.set('No tiene permisos para gestionar pacientes.');

      return;
    }

    const parametro = this.route.snapshot.paramMap.get('id');

    if (parametro === null) {
      return;
    }

    this.modoEdicion = true;

    const id = Number(parametro);

    if (!Number.isInteger(id) || id <= 0) {
      this.pacienteNoEncontrado.set(true);
      return;
    }

    this.pacienteId = id;
    this.cargando.set(true);

    this.pacientesService
      .obtenerPacientePorId(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe({
        next: (paciente) => {
          this.formulario.patchValue(paciente);
        },

        error: (error) => {
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.pacienteNoEncontrado.set(true);
          } else {
            this.errorCarga.set(mensajeErrorApi(error));
          }
        },
      });
  }

  guardarPaciente(): void {
    if (this.cargando() || this.procesando() || this.errorCarga() || this.pacienteNoEncontrado()) {
      return;
    }

    this.mensajeError.set('');

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();

      this.mensajeError.set('Revise los campos obligatorios.');

      return;
    }

    const valores = this.formulario.getRawValue();

    if (valores.fechaNacimiento < '1900-01-01' || valores.fechaNacimiento > this.fechaMaxima) {
      this.mensajeError.set('La fecha de nacimiento no es válida.');

      return;
    }

    const datos = {
      cedula: valores.cedula.trim(),
      nombres: valores.nombres.trim(),
      apellidos: valores.apellidos.trim(),
      fechaNacimiento: valores.fechaNacimiento,
      telefono: valores.telefono.trim(),
      correo: valores.correo.trim().toLowerCase(),
      direccion: valores.direccion.trim(),
    };

    if (datos.nombres.length < 2 || datos.apellidos.length < 2 || datos.direccion.length < 3) {
      this.mensajeError.set('Los datos ingresados no son válidos.');

      return;
    }

    const solicitud =
      this.pacienteId !== null
        ? this.pacientesService.actualizarPaciente(this.pacienteId, datos)
        : this.pacientesService.registrarPaciente(datos);

    this.procesando.set(true);

    solicitud
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificaciones.exito('Los datos del paciente se guardaron correctamente.');

          void this.router.navigate(['/pacientes']);
        },

        error: (error) => {
          this.mensajeError.set(mensajeErrorApi(error));
        },
      });
  }
}
