import { Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { UsuariosService } from '../../../core/services/usuarios';
import { NotificacionesService } from '../../../core/services/notificaciones';

import { mensajeErrorApi } from '../../../core/config/api';

import { Usuario, RolUsuario } from '../../../shared/models/usuario.model';

import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-usuarios-lista',
  standalone: true,
  imports: [FormsModule, RouterLink, ConfirmDialog],
  templateUrl: './usuarios-lista.html',
  styleUrl: './usuarios-lista.css',
})
export class UsuariosLista {
  private readonly usuariosService = inject(UsuariosService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly usuarios = signal<Usuario[]>([]);
  readonly roles = signal<RolUsuario[]>([]);

  readonly cargando = signal(false);
  readonly procesando = signal(false);
  readonly errorCarga = signal('');

  readonly busqueda = signal('');
  readonly filtroRol = signal('todos');
  readonly filtroEstado = signal('todos');

  readonly usuarioSeleccionado = signal<Usuario | null>(null);

  constructor() {
    this.cargarUsuarios();
  }

  cargarUsuarios(): void {
    if (this.cargando()) {
      return;
    }

    this.cargando.set(true);
    this.errorCarga.set('');

    forkJoin({
      usuarios: this.usuariosService.listarTodos(),
      roles: this.usuariosService.listarRoles(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe({
        next: (resultado) => {
          this.usuarios.set(resultado.usuarios);
          this.roles.set(resultado.roles);
        },

        error: (error) => {
          this.usuarios.set([]);
          this.errorCarga.set(mensajeErrorApi(error));
        },
      });
  }

  readonly usuariosFiltrados = computed(() => {
    const texto = this.busqueda().toLowerCase().trim();

    return this.usuarios().filter((usuario) => {
      const nombre = `${usuario.nombres} ${usuario.apellidos}`.toLowerCase();

      const coincideBusqueda =
        nombre.includes(texto) ||
        usuario.nombreUsuario.toLowerCase().includes(texto) ||
        usuario.correo.toLowerCase().includes(texto);

      const coincideRol = this.filtroRol() === 'todos' || usuario.rol === this.filtroRol();

      const coincideEstado =
        this.filtroEstado() === 'todos' ||
        (this.filtroEstado() === 'activos' && usuario.estado) ||
        (this.filtroEstado() === 'inactivos' && !usuario.estado);

      return coincideBusqueda && coincideRol && coincideEstado;
    });
  });

  readonly totalUsuarios = computed(() => this.usuarios().length);

  readonly usuariosActivos = computed(
    () => this.usuarios().filter((usuario) => usuario.estado).length,
  );

  readonly usuariosInactivos = computed(
    () => this.usuarios().filter((usuario) => !usuario.estado).length,
  );

  solicitarCambioEstado(usuario: Usuario): void {
    if (!this.procesando()) {
      this.usuarioSeleccionado.set(usuario);
    }
  }

  confirmarCambioEstado(): void {
    const usuario = this.usuarioSeleccionado();

    if (!usuario || this.procesando()) {
      return;
    }

    this.usuarioSeleccionado.set(null);
    this.procesando.set(true);

    this.usuariosService
      .cambiarEstadoUsuario(usuario.id, !usuario.estado)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: (actualizado) => {
          this.usuarios.update((usuarios) =>
            usuarios.map((registro) => (registro.id === actualizado.id ? actualizado : registro)),
          );

          this.notificaciones.exito('Estado del usuario actualizado correctamente.');
        },

        error: (error) => {
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }

  cancelarCambioEstado(): void {
    this.usuarioSeleccionado.set(null);
  }
}
