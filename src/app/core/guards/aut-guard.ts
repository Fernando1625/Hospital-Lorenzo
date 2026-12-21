import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { SesionService } from '../services/sesion';

export const autGuard: CanActivateFn = () => {
    const sesionService = inject(SesionService);
    const router = inject(Router);

    if (!sesionService.sesionIniciada()) {
        return router.createUrlTree(['/login']);
    }

    return true;
};