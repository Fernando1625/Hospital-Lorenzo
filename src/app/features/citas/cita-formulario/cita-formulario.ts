import { Component, DestroyRef, inject, signal } from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, forkJoin, map, merge, of, switchMap, timer } from 'rxjs';

import { PacientesApiService } from '../../../core/services/pacientes-api';

import { EspecialidadApi, MedicoApi, MedicosApiService } from '../../../core/services/medicos-api';

import { CitasApiService } from '../../../core/services/citas-api';
import { IntervaloDisponible } from '../../../core/services/horarios-api';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { SesionService } from '../../../core/services/sesion';
import { Paciente } from '../../../shared/models/paciente.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-cita-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './cita-formulario.html',
  styleUrl: './cita-formulario.css',
})
export class CitaFormulario {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  private pacientesService = inject(PacientesApiService);
  private medicosService = inject(MedicosApiService);
  private citasService = inject(CitasApiService);
  private notificaciones = inject(NotificacionesService);
  private sesionService = inject(SesionService);

  private consultasDisponibilidad = new Subject<string>();

  modoEdicion = false;
  citaId: number | null = null;

  cargando = signal(true);
  guardando = signal(false);
  cargaCorrecta = signal(false);

  consultandoDisponibilidad = signal(false);
  buscandoPacientes = signal(false);
  buscandoMedicos = signal(false);

  mensajeError = signal('');
  mensajeDisponibilidad = signal('');

  pacientes = signal<Paciente[]>([]);
  medicos = signal<MedicoApi[]>([]);
  especialidades = signal<EspecialidadApi[]>([]);
  horasDisponibles = signal<IntervaloDisponible[]>([]);

  formulario = this.fb.nonNullable.group({
    pacienteId: [0, [Validators.required, Validators.min(1)]],
    medicoId: [0, [Validators.required, Validators.min(1)]],
    especialidadId: [0, [Validators.required, Validators.min(1)]],
    fecha: ['', Validators.required],
    horaInicio: ['', Validators.required],

    motivo: ['', [Validators.required, Validators.maxLength(300)]],
  });

  constructor() {
    const rol = this.sesionService.usuarioActual()?.rol;

    if (rol !== 'Administrador' && rol !== 'Recepción') {
      this.mensajeError.set('No tiene permisos para registrar o reprogramar citas.');

      this.cargando.set(false);
      return;
    }

    const parametro = this.route.snapshot.paramMap.get('id');

    if (parametro !== null) {
      this.modoEdicion = true;

      const id = Number(parametro);

      if (!Number.isSafeInteger(id) || id <= 0) {
        this.mensajeError.set('Identificador de cita inválido.');
        this.cargando.set(false);
        return;
      }

      this.citaId = id;
    }

    this.configurarDisponibilidad();

    forkJoin({
      pacientes: this.pacientesService.listarPacientes('', 'activo', 1, 30),

      medicos: this.medicosService.listarMedicos('', 'activo', 1, 30),

      especialidades: this.medicosService.listarEspecialidades(),

      cita: this.citaId !== null ? this.citasService.obtenerCitaPorId(this.citaId) : of(null),
    })
      .pipe(
        switchMap((resultado) =>
          forkJoin({
            datos: of(resultado),

            pacienteActual: resultado.cita
              ? this.pacientesService.obtenerPacientePorId(resultado.cita.pacienteId)
              : of(null),

            medicoActual: resultado.cita
              ? this.medicosService.obtenerMedicoPorId(resultado.cita.medicoId)
              : of(null),
          }),
        ),

        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ datos, pacienteActual, medicoActual }) => {
          const cita = datos.cita;

          if (cita && !['Programada', 'Confirmada'].includes(cita.estado)) {
            this.mensajeError.set('La cita no permite reprogramación en su estado actual.');

            this.cargando.set(false);
            return;
          }

          const pacientes = datos.pacientes.pacientes.filter((paciente) => paciente.estado);

          const medicos = datos.medicos.medicos.filter((medico) => medico.estado);

          if (pacienteActual?.estado) {
            this.pacientes.set([
              pacienteActual,
              ...pacientes.filter((paciente) => paciente.id !== pacienteActual.id),
            ]);
          } else {
            this.pacientes.set(pacientes);
          }

          if (medicoActual?.estado) {
            this.medicos.set([
              medicoActual,
              ...medicos.filter((medico) => medico.id !== medicoActual.id),
            ]);
          } else {
            this.medicos.set(medicos);
          }

          this.especialidades.set(
            datos.especialidades.filter((especialidad) => especialidad.estado),
          );

          if (cita) {
            this.formulario.patchValue(
              {
                pacienteId: pacienteActual?.estado ? pacienteActual.id : 0,

                medicoId: medicoActual?.estado ? medicoActual.id : 0,

                especialidadId:
                  medicoActual?.estado && medicoActual.especialidadIds.includes(cita.especialidadId)
                    ? cita.especialidadId
                    : 0,

                fecha: cita.fecha,
                motivo: cita.motivo,
              },
              { emitEvent: false },
            );
          }

          this.cargaCorrecta.set(true);
          this.cargando.set(false);

          if (cita) {
            this.actualizarDisponibilidad(cita.horaInicio);
          }
        },

        error: (error) => {
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  get fechaMinima(): string {
    return new Date().toLocaleDateString('sv-SE', {
      timeZone: 'America/Guayaquil',
    });
  }

  get especialidadesDisponibles(): EspecialidadApi[] {
    const medicoId = this.formulario.controls.medicoId.value;

    const medico = this.medicos().find((registro) => registro.id === medicoId);

    if (!medico) {
      return [];
    }

    return this.especialidades().filter((especialidad) =>
      medico.especialidadIds.includes(especialidad.id),
    );
  }

  buscarPacientes(buscar: string): void {
    if (this.buscandoPacientes()) {
      return;
    }

    this.buscandoPacientes.set(true);

    this.pacientesService
      .listarPacientes(buscar.trim(), 'activo', 1, 30)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          const seleccionado = this.pacientes().find(
            (paciente) => paciente.id === this.formulario.controls.pacienteId.value,
          );

          const pacientes = resultado.pacientes.filter((paciente) => paciente.estado);

          this.pacientes.set(
            seleccionado && !pacientes.some((paciente) => paciente.id === seleccionado.id)
              ? [seleccionado, ...pacientes]
              : pacientes,
          );

          this.buscandoPacientes.set(false);
        },

        error: (error) => {
          this.buscandoPacientes.set(false);
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }

  buscarMedicos(buscar: string): void {
    if (this.buscandoMedicos()) {
      return;
    }

    this.buscandoMedicos.set(true);

    this.medicosService
      .listarMedicos(buscar.trim(), 'activo', 1, 30)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resultado) => {
          const seleccionado = this.medicos().find(
            (medico) => medico.id === this.formulario.controls.medicoId.value,
          );

          const medicos = resultado.medicos.filter((medico) => medico.estado);

          this.medicos.set(
            seleccionado && !medicos.some((medico) => medico.id === seleccionado.id)
              ? [seleccionado, ...medicos]
              : medicos,
          );

          this.buscandoMedicos.set(false);
        },

        error: (error) => {
          this.buscandoMedicos.set(false);
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }

  private configurarDisponibilidad(): void {
    this.formulario.controls.medicoId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.formulario.controls.especialidadId.setValue(0);
        this.mensajeError.set('');
        this.actualizarDisponibilidad();
      });

    merge(
      this.formulario.controls.pacienteId.valueChanges,
      this.formulario.controls.fecha.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.mensajeError.set('');
        this.actualizarDisponibilidad();
      });

    this.consultasDisponibilidad
      .pipe(
        switchMap((horaPreferida) => {
          this.horasDisponibles.set([]);
          this.mensajeDisponibilidad.set('');

          this.formulario.controls.horaInicio.setValue('');

          const datos = this.formulario.getRawValue();

          if (datos.medicoId <= 0 || datos.pacienteId <= 0 || !datos.fecha) {
            this.consultandoDisponibilidad.set(false);
            return EMPTY;
          }

          if (datos.fecha < this.fechaMinima) {
            this.mensajeDisponibilidad.set('Seleccione una fecha actual o futura.');

            this.consultandoDisponibilidad.set(false);
            return EMPTY;
          }

          this.consultandoDisponibilidad.set(true);

          return timer(250).pipe(
            switchMap(() =>
              this.citasService.consultarDisponibilidad(
                datos.medicoId,
                datos.pacienteId,
                datos.fecha,
                this.citaId ?? undefined,
              ),
            ),

            map((resultado) => ({
              horarios: resultado.horariosDisponibles,
              horaPreferida,
            })),

            catchError((error) => {
              this.consultandoDisponibilidad.set(false);

              this.mensajeDisponibilidad.set(mensajeErrorApi(error));

              return EMPTY;
            }),
          );
        }),

        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ horarios, horaPreferida }) => {
        this.horasDisponibles.set(horarios);

        if (horaPreferida && horarios.some((horario) => horario.horaInicio === horaPreferida)) {
          this.formulario.controls.horaInicio.setValue(horaPreferida);
        }

        this.consultandoDisponibilidad.set(false);

        if (horarios.length === 0) {
          this.mensajeDisponibilidad.set('No existen horarios disponibles para esta fecha.');
        }
      });
  }

  actualizarDisponibilidad(horaPreferida = ''): void {
    this.consultasDisponibilidad.next(horaPreferida);
  }

  guardarCita(): void {
    this.mensajeError.set('');

    if (
      !this.cargaCorrecta() ||
      this.guardando() ||
      this.consultandoDisponibilidad() ||
      this.buscandoPacientes() ||
      this.buscandoMedicos()
    ) {
      return;
    }

    this.formulario.controls.motivo.setValue(this.formulario.controls.motivo.value.trim());

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const datos = this.formulario.getRawValue();

    if (
      !this.especialidadesDisponibles.some(
        (especialidad) => especialidad.id === datos.especialidadId,
      )
    ) {
      this.mensajeError.set('Seleccione una especialidad válida para el médico.');

      return;
    }

    const horario = this.horasDisponibles().find(
      (intervalo) => intervalo.horaInicio === datos.horaInicio,
    );

    if (!horario) {
      this.mensajeError.set('Seleccione un horario disponible.');

      return;
    }

    const datosCita = {
      ...datos,
      horaFin: horario.horaFin,
    };

    this.guardando.set(true);

    const peticion =
      this.citaId !== null
        ? this.citasService.reprogramarCita(this.citaId, datosCita)
        : this.citasService.registrarCita(datosCita);

    peticion.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito(
          this.modoEdicion ? 'Cita reprogramada correctamente.' : 'Cita registrada correctamente.',
        );

        this.router.navigate(['/citas']);
      },

      error: (error) => {
        this.guardando.set(false);
        this.mensajeError.set(mensajeErrorApi(error));

        this.actualizarDisponibilidad(datos.horaInicio);
      },
    });
  }
}
