import { Injectable, computed, signal, inject } from '@angular/core';

import { Usuario } from '../../shared/models/usuario.model';
import { UsuariosService } from './usuarios';

@Injectable({
  providedIn: 'root'
})
export class SesionService {

  private usuariosService = inject(UsuariosService);

  private usuarioIdSignal = signal<number | null>(null);

  readonly usuarioActual = computed<Usuario | null>(() => {

    const usuarioId = this.usuarioIdSignal();

    if (usuarioId === null) {
      return null;
    }

    const usuario =
      this.usuariosService.obtenerUsuarioPorId(usuarioId);

    if (!usuario || !usuario.estado) {
      return null;
    }

    return usuario;
  });

  readonly sesionIniciada = computed(() =>
    this.usuarioActual() !== null
  );

  iniciarSesion(usuario: Usuario): void {

    const usuarioRegistrado =
      this.usuariosService.obtenerUsuarioPorId(usuario.id);

    if (!usuarioRegistrado || !usuarioRegistrado.estado) {
      this.cerrarSesion();
      return;
    }

    this.usuarioIdSignal.set(usuarioRegistrado.id);
  }

  cerrarSesion(): void {
    this.usuarioIdSignal.set(null);
  }
}