import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';

import {
  CamposClinicos,
  DetalleAtencionApi,
  HistorialApiService,
} from '../../../core/services/historial-api';

import { CitaApi, CitasApiService } from '../../../core/services/citas-api';

import { PacientesApiService } from '../../../core/services/pacientes-api';
import { Paciente } from '../../../shared/models/paciente.model';
import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-atencion-detalle',
  standalone: true,
  imports: [RouterLink, DatePipe, ReactiveFormsModule],
  templateUrl: './atencion-detalle.html',
  styleUrl: './atencion-detalle.css',
})
export class AtencionDetalle {
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  private historialService = inject(HistorialApiService);
  private pacientesService = inject(PacientesApiService);
  private citasService = inject(CitasApiService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  pacienteId = Number(this.route.snapshot.paramMap.get('id'));

  atencionId = Number(this.route.snapshot.paramMap.get('atencionId'));

  detalle = signal<DetalleAtencionApi | null>(null);
  paciente = signal<Paciente | null>(null);
  cita = signal<CitaApi | null>(null);

  cargando = signal(true);
  rectificando = signal(false);
  mostrarFormulario = signal(false);

  mensajeError = signal('');
  errorRectificacion = signal('');

  atencion = computed(() => this.detalle()?.atencion ?? null);

  rectificaciones = computed(() => this.detalle()?.rectificaciones ?? []);

  puedeRectificar = computed(() => {
    const atencion = this.atencion();
    const cita = this.cita();

    return (
      this.sesionService.usuarioActual()?.rol === 'Médico' &&
      atencion !== null &&
      cita !== null &&
      cita.medicoId === atencion.medicoId
    );
  });

  camposClinicos: {
    clave: keyof CamposClinicos;
    etiqueta: string;
  }[] = [
    { clave: 'sintomas', etiqueta: 'Síntomas' },
    { clave: 'diagnostico', etiqueta: 'Diagnóstico' },
    { clave: 'tratamiento', etiqueta: 'Tratamiento' },
    { clave: 'observaciones', etiqueta: 'Observaciones' },
    { clave: 'temperatura', etiqueta: 'Temperatura (°C)' },
    { clave: 'presionArterial', etiqueta: 'Presión arterial (mmHg)' },
    { clave: 'frecuenciaCardiaca', etiqueta: 'Frecuencia cardíaca (lpm)' },
    { clave: 'peso', etiqueta: 'Peso (kg)' },
    { clave: 'estatura', etiqueta: 'Estatura (m)' },
  ];

  formulario = this.fb.nonNullable.group({
    campo: this.fb.nonNullable.control<keyof CamposClinicos>('sintomas'),

    valor: ['', Validators.maxLength(2000)],

    motivo: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  constructor() {
    this.cargarAtencion();
  }

  cargarAtencion(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    if (
      !Number.isSafeInteger(this.pacienteId) ||
      !Number.isSafeInteger(this.atencionId) ||
      this.pacienteId <= 0 ||
      this.atencionId <= 0
    ) {
      this.mensajeError.set('Identificadores inválidos.');
      this.cargando.set(false);
      return;
    }

    this.historialService
      .obtenerAtencionPorId(this.atencionId)
      .pipe(
        switchMap((detalle) => {
          const atencion = detalle.atencion;

          if (atencion.pacienteId !== this.pacienteId) {
            return of({
              detalle: null,
              paciente: null,
              cita: null,
            });
          }

          return forkJoin({
            detalle: of(detalle),

            paciente: this.pacientesService
              .obtenerPacientePorId(this.pacienteId)
              .pipe(catchError(() => of(null))),

            cita:
              atencion.citaId !== null
                ? this.citasService
                    .obtenerCitaPorId(atencion.citaId)
                    .pipe(catchError(() => of(null)))
                : of(null),
          });
        }),
      )
      .subscribe({
        next: ({ detalle, paciente, cita }) => {
          if (!detalle) {
            this.mensajeError.set('La atención no corresponde a este paciente.');
          }

          this.detalle.set(detalle);
          this.paciente.set(paciente);
          this.cita.set(cita);

          this.cargando.set(false);
        },

        error: (error) => {
          this.detalle.set(null);
          this.mensajeError.set(mensajeErrorApi(error));
          this.cargando.set(false);
        },
      });
  }

  mostrarMedicion(valor: string | number | null | undefined, unidad = ''): string {
    if (valor == null || valor === '') {
      return 'No registrado';
    }

    return `${valor}${unidad ? ' ' + unidad : ''}`;
  }

  obtenerCambios(datos: Partial<CamposClinicos>) {
    return Object.entries(datos).map(([campo, valor]) => ({
      etiqueta: this.camposClinicos.find((registro) => registro.clave === campo)?.etiqueta ?? campo,

      valor: this.mostrarMedicion(valor),
    }));
  }

  iniciarRectificacion(): void {
    if (!this.puedeRectificar()) {
      return;
    }

    this.formulario.reset({
      campo: 'sintomas',
      valor: '',
      motivo: '',
    });

    this.cargarValorActual();
    this.errorRectificacion.set('');
    this.mostrarFormulario.set(true);
  }

  cargarValorActual(): void {
    const campo = this.formulario.controls.campo.value;
    const valor = this.atencion()?.[campo];

    this.formulario.controls.valor.setValue(valor == null ? '' : String(valor));
  }

  cancelarRectificacion(): void {
    this.mostrarFormulario.set(false);
    this.errorRectificacion.set('');
  }

  guardarRectificacion(): void {
    const atencion = this.atencion();

    this.errorRectificacion.set('');

    if (!atencion || !this.puedeRectificar() || this.rectificando()) {
      return;
    }

    const datos = this.formulario.getRawValue();

    const motivo = datos.motivo.trim();
    const nuevoValor = datos.valor.trim();

    if (this.formulario.invalid || !motivo) {
      this.errorRectificacion.set('Debe indicar el motivo de la rectificación.');

      return;
    }

    const camposObligatorios: (keyof CamposClinicos)[] = ['sintomas', 'diagnostico', 'tratamiento'];

    if (camposObligatorios.includes(datos.campo) && !nuevoValor) {
      this.errorRectificacion.set('Este campo no puede quedar vacío.');

      return;
    }

    const camposNumericos: (keyof CamposClinicos)[] = [
      'temperatura',
      'frecuenciaCardiaca',
      'peso',
      'estatura',
    ];

    let valor: string | number | null = nuevoValor || null;

    if (camposNumericos.includes(datos.campo) && nuevoValor) {
      if (!/^\d+(\.\d+)?$/.test(nuevoValor)) {
        this.errorRectificacion.set('Ingrese una medición numérica válida.');

        return;
      }

      valor = Number(nuevoValor);

      if (!Number.isFinite(valor)) {
        this.errorRectificacion.set('Valor numérico inválido.');
        return;
      }
    }

    if (atencion[datos.campo] === valor) {
      this.errorRectificacion.set('La rectificación debe contener un cambio.');

      return;
    }

    const datosRectificados = {
      [datos.campo]: valor,
    } as Partial<CamposClinicos>;

    this.rectificando.set(true);

    this.historialService.rectificarAtencion(atencion.id, motivo, datosRectificados).subscribe({
      next: (resultado) => {
        this.detalle.update((actual) =>
          actual
            ? {
                ...actual,
                atencion: resultado.atencion,
                rectificaciones: [...actual.rectificaciones, resultado.rectificacion],
              }
            : actual,
        );

        this.rectificando.set(false);
        this.cancelarRectificacion();

        this.notificaciones.exito('Rectificación registrada correctamente.');
      },

      error: (error) => {
        this.rectificando.set(false);
        this.errorRectificacion.set(mensajeErrorApi(error));
      },
    });
  }
}
