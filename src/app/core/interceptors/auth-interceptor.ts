import { inject } from '@angular/core';

import {
    HttpErrorResponse,
    HttpInterceptorFn
} from '@angular/common/http';

import {
    catchError,
    switchMap,
    throwError,
    of
} from 'rxjs';

import { API_URL } from '../config/api';
import { SesionService } from '../services/sesion';

export const authInterceptor: HttpInterceptorFn = (
    req,
    next
) => {
    if (!req.url.startsWith(`${API_URL}/`)) {
        return next(req);
    }

    const rutasPublicas = [
        `${API_URL}/auth/login`,
        `${API_URL}/auth/refresh`,
        `${API_URL}/health`,
        `${API_URL}/health/ready`
    ];

    if (rutasPublicas.includes(req.url)) {
        return next(req);
    }

    const sesion = inject(SesionService);

    const token = sesion.obtenerAccessToken();

    if (!token) {
        return next(req);
    }

    const version = sesion.obtenerVersion();

    const autorizar = (accessToken: string) =>
        req.clone({
            setHeaders: {
                Authorization: `Bearer ${accessToken}`
            }
        });

    return next(autorizar(token)).pipe(
        catchError(error => {
            if (
                !(error instanceof HttpErrorResponse) ||
                error.status !== 401 ||
                (req.url === `${API_URL}/auth/change-password` &&
                    req.method === 'POST' &&
                    error.error?.codigo === 'CREDENCIALES_INVALIDAS') ||
                sesion.obtenerVersion() !== version
            ) {
                return throwError(() => error);
            }

            const tokenActual = sesion.obtenerAccessToken();

            if (!tokenActual) {
                return throwError(() => error);
            }

            const renovacion =
                tokenActual !== token
                    ? of(tokenActual)
                    : sesion.renovarSesion();

            return renovacion.pipe(
                switchMap(nuevoToken => {
                    if (sesion.obtenerVersion() !== version) {
                        return throwError(
                            () => new Error('Sesión finalizada')
                        );
                    }

                    return next(autorizar(nuevoToken));
                }),

                catchError(errorRenovacion => {
                    if (
                        errorRenovacion instanceof HttpErrorResponse &&
                        errorRenovacion.status === 401 &&
                        !(req.url === `${API_URL}/auth/change-password` &&
                            req.method === 'POST' &&
                            errorRenovacion.error?.codigo === 'CREDENCIALES_INVALIDAS') &&
                        sesion.obtenerVersion() === version
                    ) {
                        sesion.cerrarSesion();
                    }

                    return throwError(() => errorRenovacion);
                })
            );
        })
    );
};