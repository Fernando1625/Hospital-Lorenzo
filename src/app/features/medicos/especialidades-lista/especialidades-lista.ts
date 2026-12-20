import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { EspecialidadApi, MedicosApiService } from '../../../core/services/medicos-api';

import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-especialidades-lista',
  standalone: true,
  imports: [FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './especialidades-lista.html',
  styleUrl: '../medico-lista/medico-lista.css',
})
export class EspecialidadesLista {
  private medicosService = inject(MedicosApiService);
  private sesionService = inject(SesionService);
  private notificaciones = inject(NotificacionesService);

  especialidades = signal<EspecialidadApi[]>([]);

  cargando = signal(true);
  guardando = signal(false);
  mensajeError = signal('');

  especialidadEditando = signal<number | null>(null);
  especialidadSeleccionada = signal<EspecialidadApi | null>(null);

  nombre = '';

  esAdministrador = computed(() => this.sesionService.usuarioActual()?.rol === 'Administrador');

  constructor() {
    this.cargarEspecialidades();
  }

  cargarEspecialidades(): void {
    this.cargando.set(true);
    this.mensajeError.set('');

    this.medicosService.listarEspecialidades().subscribe({
      next: (especialidades) => {
        this.especialidades.set(especialidades);
        this.cargando.set(false);
      },

      error: (error) => {
        this.especialidades.set([]);
        this.mensajeError.set(mensajeErrorApi(error));
        this.cargando.set(false);
      },
    });
  }

  editarEspecialidad(especialidad: EspecialidadApi): void {
    if (!this.esAdministrador() || this.guardando()) {
      return;
    }

    this.especialidadEditando.set(especialidad.id);
    this.nombre = especialidad.nombre;
    this.mensajeError.set('');
  }

  cancelarEdicion(): void {
    this.especialidadEditando.set(null);
    this.nombre = '';
    this.mensajeError.set('');
  }

  guardarEspecialidad(): void {
    if (!this.esAdministrador() || this.guardando() || this.cargando()) {
      return;
    }

    const nombre = this.nombre.trim();

    if (nombre.length < 2 || nombre.length > 100) {
      this.mensajeError.set('Ingrese un nombre entre 2 y 100 caracteres.');

      return;
    }

    this.guardando.set(true);
    this.mensajeError.set('');

    const id = this.especialidadEditando();

    const peticion =
      id !== null
        ? this.medicosService.actualizarEspecialidad(id, nombre)
        : this.medicosService.registrarEspecialidad(nombre);

    peticion.subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito(
          id !== null
            ? 'Especialidad actualizada correctamente.'
            : 'Especialidad registrada correctamente.',
        );

        this.cancelarEdicion();
        this.cargarEspecialidades();
      },

      error: (error) => {
        this.guardando.set(false);
        this.mensajeError.set(mensajeErrorApi(error));
      },
    });
  }

  solicitarCambioEstado(especialidad: EspecialidadApi): void {
    if (!this.esAdministrador() || this.guardando()) {
      return;
    }

    this.especialidadSeleccionada.set(especialidad);
  }

  cancelarCambioEstado(): void {
    this.especialidadSeleccionada.set(null);
  }

  confirmarCambioEstado(): void {
    const especialidad = this.especialidadSeleccionada();

    if (!especialidad || this.guardando() || !this.esAdministrador()) {
      return;
    }

    this.especialidadSeleccionada.set(null);
    this.guardando.set(true);

    this.medicosService.cambiarEstadoEspecialidad(especialidad.id, !especialidad.estado).subscribe({
      next: () => {
        this.guardando.set(false);

        this.notificaciones.exito('Estado de la especialidad actualizado correctamente.');

        this.cargarEspecialidades();
      },

      error: (error) => {
        this.guardando.set(false);
        this.notificaciones.error(mensajeErrorApi(error));
      },
    });
  }
}
