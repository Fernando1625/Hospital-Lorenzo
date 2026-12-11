import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { SesionService } from '../services/sesion';
import { tienePermiso } from '../config/permisos';

export const roleGuard: CanActivateFn = (route) => {

  const sesionService = inject(SesionService);
  const router = inject(Router);

  const usuario = sesionService.usuarioActual();

  if (!usuario || !usuario.estado) {
    sesionService.cerrarSesion();
    return router.createUrlTree(['/login']);
  }

  const modulo = route.url[0]?.path ?? '';

  if (!tienePermiso(usuario.rol, modulo)) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};