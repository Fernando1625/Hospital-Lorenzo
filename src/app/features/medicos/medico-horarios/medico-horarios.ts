import { Component, DestroyRef, inject, signal } from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { MedicoApi, MedicosApiService } from '../../../core/services/medicos-api';

import { HorariosApiService } from '../../../core/services/horarios-api';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { Horario } from '../../../shared/models/horario.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-medico-horarios',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialog],
  templateUrl: './medico-horarios.html',
  styleUrl: './medico-horarios.css',
})
export class MedicoHorarios {
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  private medicosService = inject(MedicosApiService);
  private horariosService = inject(HorariosApiService);
  private notificaciones = inject(NotificacionesService);

  medicoId = Number(this.route.snapshot.paramMap.get('id'));

  medico = signal<MedicoApi | null>(null);
  horarios = signal<Horario[]>([]);

  cargando = signal(true);
  guardando = signal(false);
  mensajeError = signal('');

  horarioEditando = signal<number | null>(null);
  horarioSeleccionado = signal<Horario | null>(null);

  dias = [
    { id: 1, nombre: 'Lunes' },
    { id: 2, nombre: 'Martes' },
    { id: 3, nombre: 'Miércoles' },
    { id: 4, nombre: 'Jueves' },
    { id: 5, nombre: 'Viernes' },
    { id: 6, nombre: 'Sábado' },
    { id: 7, nombre: 'Domingo' },
  ];

  formulario = this.fb.nonNullable.group({
    diaSemana: [1, [Validators.required, Validators.min(1), Validators.max(7)]],

    horaInicio: ['08:00', [Validators.required, Validators.pattern(/^([01]\d|2[0-3]):[0-5]\d$/)]],

    horaFin: ['12:00', [Validators.required, Validators.pattern(/^([01]\d|2[0-3]):[0-5]\d$/)]],
  });

  constructor() {
    this.cargarHorarios();
  }

  cargarHorarios(): void {
    this.mensajeError.set('');

    if (!Number.isSafeInteger(this.medicoId) || this.medicoId <= 0) {
      this.mensajeError.set('Identificador de médico inválido.');
      this.cargando.set(false);
      return;
    }

    this.cargando.set(true);

    forkJoin({
      medico: this.medicosService.obtenerMedicoPorId(this.medicoId),
      horarios: this.horariosService.listarHorarios(this.medicoId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ medico, horarios }) => {
          this.medico.set(medico);
          this.horarios.set(horarios);
          this.cargando.set(false);
        },

        error: (error) => {
          this.medico.set(null);
          this.horarios.set([]);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  nombreDia(numero: number): string {
    return this.dias.find((dia) => dia.id === numero)?.nombre ?? '';
  }

  editarHorario(horario: Horario): void {
    if (!this.medico()?.estado || this.guardando()) {
      return;
    }

    this.horarioEditando.set(horario.id);
    this.mensajeError.set('');

    this.formulario.patchValue({
      diaSemana: horario.diaSemana,
      horaInicio: horario.horaInicio,
      horaFin: horario.horaFin,
    });
  }

  cancelarEdicion(): void {
    this.horarioEditando.set(null);
    this.mensajeError.set('');

    this.formulario.reset({
      diaSemana: 1,
      horaInicio: '08:00',
      horaFin: '12:00',
    });
  }

  guardarHorario(): void {
    this.mensajeError.set('');

    if (this.cargando() || this.guardando() || !this.medico()?.estado) {
      return;
    }

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const datos = this.formulario.getRawValue();

    if (datos.horaInicio >= datos.horaFin) {
      this.mensajeError.set('La hora de finalización debe ser posterior a la hora de inicio.');

      return;
    }

    this.guardando.set(true);

    const id = this.horarioEditando();

    const peticion =
      id !== null
        ? this.horariosService.actualizarHorario(id, datos)
        : this.horariosService.registrarHorario(this.medicoId, datos);

    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito(
          id !== null ? 'Horario actualizado correctamente.' : 'Horario registrado correctamente.',
        );

        this.cancelarEdicion();
        this.cargarHorarios();
      },

      error: (error) => {
        this.guardando.set(false);
        this.mensajeError.set(mensajeErrorApi(error));
      },
    });
  }

  solicitarEliminacion(horario: Horario): void {
    this.horarioSeleccionado.set(horario);
  }

  cancelarEliminacion(): void {
    this.horarioSeleccionado.set(null);
  }

  confirmarEliminacion(): void {
    const horario = this.horarioSeleccionado();

    if (!horario || this.guardando() || this.cargando()) {
      return;
    }

    this.guardando.set(true);
    this.horarioSeleccionado.set(null);

    this.horariosService
      .eliminarHorario(horario.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.guardando.set(false);

          if (this.horarioEditando() === horario.id) {
            this.cancelarEdicion();
          }

          this.notificaciones.exito('Horario eliminado correctamente.');

          this.cargarHorarios();
        },

        error: (error) => {
          this.guardando.set(false);
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }
}
