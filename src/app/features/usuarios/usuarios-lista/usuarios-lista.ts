import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { UsuariosService } from '../../../core/services/usuarios';
import { NotificacionesService } from '../../../core/services/notificaciones';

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
  private usuariosService = inject(UsuariosService);
  private notificaciones = inject(NotificacionesService);

  readonly usuarios = this.usuariosService.usuarios;

  busqueda = signal('');
  filtroRol = signal('todos');
  filtroEstado = signal('todos');

  roles: RolUsuario[] = ['Administrador', 'Médico', 'Recepción', 'Facturación'];

  readonly usuariosFiltrados = computed(() => {
    const texto = this.busqueda().toLowerCase().trim();

    return this.usuarios().filter((usuario) => {
      const nombreCompleto = `${usuario.nombres} ${usuario.apellidos}`.toLowerCase();

      const coincideBusqueda =
        nombreCompleto.includes(texto) ||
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

  usuarioSeleccionado = signal<Usuario | null>(null);

  solicitarCambioEstado(usuario: Usuario): void {
    if (usuario.estado && this.usuariosService.esUltimoAdministradorActivo(usuario.id)) {
      this.notificaciones.advertencia('No es posible desactivar al último administrador activo.');

      return;
    }

    this.usuarioSeleccionado.set(usuario);
  }

  confirmarCambioEstado(): void {
    const seleccionado = this.usuarioSeleccionado();

    if (!seleccionado) {
      return;
    }

    const usuario = this.usuariosService.obtenerUsuarioPorId(seleccionado.id);

    if (!usuario) {
      this.notificaciones.error('El usuario no existe.');

      this.usuarioSeleccionado.set(null);
      return;
    }

    const estabaActivo = usuario.estado;

    const resultado = this.usuariosService.cambiarEstadoUsuario(usuario.id);

    if (resultado) {
      this.notificaciones.exito(
        `El usuario ${usuario.nombreUsuario} fue ` +
          `${estabaActivo ? 'desactivado' : 'activado'} correctamente.`,
      );
    } else {
      this.notificaciones.error('No fue posible cambiar el estado del usuario.');
    }

    this.usuarioSeleccionado.set(null);
  }

  cancelarCambioEstado(): void {
    this.usuarioSeleccionado.set(null);
  }
}
