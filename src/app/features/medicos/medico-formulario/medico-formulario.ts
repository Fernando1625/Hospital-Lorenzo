import { Component, inject, signal, computed } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';

import { EspecialidadApi, MedicosApiService } from '../../../core/services/medicos-api';

import { NotificacionesService } from '../../../core/services/notificaciones';
import { UsuariosService } from '../../../core/services/usuarios';
import { SesionService } from '../../../core/services/sesion';
import { Usuario } from '../../../shared/models/usuario.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-medico-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './medico-formulario.html',
  styleUrl: './medico-formulario.css',
})
export class MedicoFormulario {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  private medicosService = inject(MedicosApiService);
  private usuariosService = inject(UsuariosService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  medicoId: number | null = null;
  modoEdicion = false;

  cargando = signal(true);
  guardando = signal(false);
  vinculando = signal(false);
  cargaCorrecta = signal(false);

  mensajeError = signal('');
  errorUsuarios = signal('');

  especialidadesDisponibles = signal<EspecialidadApi[]>([]);
  usuariosMedicos = signal<Usuario[]>([]);
  usuarioVinculado = signal<number | null>(null);

  usuarioSeleccionado = new FormControl<number | null>(null);

  esAdministrador = computed(() => this.sesionService.usuarioActual()?.rol === 'Administrador');

  formulario = this.fb.nonNullable.group({
    cedula: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],

    nombres: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    apellidos: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    telefono: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],

    correo: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],

    especialidadIds: this.fb.nonNullable.control<number[]>([], Validators.required),
  });

  constructor() {
    const parametro = this.route.snapshot.paramMap.get('id');

    if (parametro !== null) {
      this.modoEdicion = true;

      const id = Number(parametro);

      if (!Number.isSafeInteger(id) || id <= 0) {
        this.mensajeError.set('Identificador de médico inválido.');
        this.cargando.set(false);
        return;
      }

      this.medicoId = id;
    }

    forkJoin({
      especialidades: this.medicosService.listarEspecialidades(),

      medico:
        this.medicoId !== null ? this.medicosService.obtenerMedicoPorId(this.medicoId) : of(null),
    }).subscribe({
      next: ({ especialidades, medico }) => {
        this.especialidadesDisponibles.set(
          especialidades.filter((especialidad) => especialidad.estado),
        );

        if (medico) {
          this.formulario.patchValue({
            cedula: medico.cedula,
            nombres: medico.nombres,
            apellidos: medico.apellidos,
            telefono: medico.telefono,
            correo: medico.correo,
            especialidadIds: medico.especialidadIds,
          });

          this.usuarioVinculado.set(medico.usuarioId);
          this.usuarioSeleccionado.setValue(medico.usuarioId);

          if (this.esAdministrador()) {
            this.cargarUsuarios();
          }
        }

        this.cargaCorrecta.set(true);
        this.cargando.set(false);
      },

      error: (error) => {
        this.mensajeError.set(mensajeErrorApi(error));
        this.cargando.set(false);
      },
    });
  }

  cargarUsuarios(): void {
    this.errorUsuarios.set('');

    this.usuariosService.listarTodos().subscribe({
      next: (usuarios) => {
        this.usuariosMedicos.set(
          usuarios.filter(
            (usuario) =>
              usuario.rol === 'Médico' &&
              (usuario.estado || usuario.id === this.usuarioVinculado()),
          ),
        );
      },

      error: (error) => {
        this.errorUsuarios.set(mensajeErrorApi(error));
      },
    });
  }

  cambiarEspecialidad(id: number, seleccionado: boolean): void {
    const control = this.formulario.controls.especialidadIds;
    const actuales = control.value;

    control.setValue(
      seleccionado
        ? [...new Set([...actuales, id])]
        : actuales.filter((especialidadId) => especialidadId !== id),
    );

    control.markAsDirty();
    control.markAsTouched();
  }

  guardarMedico(): void {
    this.mensajeError.set('');

    if (!this.cargaCorrecta() || this.guardando() || this.vinculando()) {
      return;
    }

    const actuales = this.formulario.getRawValue();

    this.formulario.patchValue({
      cedula: actuales.cedula.trim(),
      nombres: actuales.nombres.trim(),
      apellidos: actuales.apellidos.trim(),
      telefono: actuales.telefono.trim(),
      correo: actuales.correo.trim(),
    });

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.guardando.set(true);

    const datos = this.formulario.getRawValue();

    const peticion =
      this.medicoId !== null
        ? this.medicosService.actualizarMedico(this.medicoId, datos)
        : this.medicosService.registrarMedico(datos);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito('Los datos del médico se guardaron correctamente.');

        this.router.navigate(['/medicos']);
      },

      error: (error) => {
        this.guardando.set(false);
        this.mensajeError.set(mensajeErrorApi(error));
      },
    });
  }

  vincularUsuario(): void {
    if (
      !this.esAdministrador() ||
      this.medicoId === null ||
      this.errorUsuarios() ||
      this.vinculando() ||
      this.guardando()
    ) {
      return;
    }

    this.vinculando.set(true);

    this.medicosService.vincularUsuario(this.medicoId, this.usuarioSeleccionado.value).subscribe({
      next: (medico) => {
        this.usuarioVinculado.set(medico.usuarioId);
        this.usuarioSeleccionado.setValue(medico.usuarioId);

        this.vinculando.set(false);

        this.notificaciones.exito('Vinculación del usuario actualizada correctamente.');

        this.cargarUsuarios();
      },

      error: (error) => {
        this.vinculando.set(false);
        this.notificaciones.error(mensajeErrorApi(error));
      },
    });
  }
}
