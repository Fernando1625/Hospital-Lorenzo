import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SesionService } from '../services/sesion';
import { UsuariosService } from '../services/usuarios';

export const autGuard: CanActivateFn = (route, state) => {
  const sesionService = inject(SesionService);
  const usuariosService = inject(UsuariosService);
  const router = inject(Router);

  const sesion = sesionService.usuarioActual();

  if (!sesion) {
    return router.createUrlTree(['/login']);
  }

  const usuario = usuariosService.obtenerUsuarioPorId(sesion.id);

  if (!usuario || !usuario.estado) {
    sesionService.cerrarSesion();
    return router.createUrlTree(['/login']);
  }

  return true;
};