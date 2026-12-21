import { HttpErrorResponse } from '@angular/common/http';

export { API_URL } from './api-base';

export interface RespuestaApi<T> {
    exito: boolean;
    mensaje: string;
    datos: T;
}

export const mensajeErrorApi = (error: unknown): string => {
    if (error instanceof HttpErrorResponse) {
        if (error.status === 0) {
            return 'No se pudo establecer conexión con el servidor.';
        }

        if (error.status >= 500) {
            return 'El servicio no se encuentra disponible. Intente nuevamente.';
        }

        if (typeof error.error?.mensaje === 'string') {
            return error.error.mensaje;
        }
    }

    return 'No se pudo completar la operación.';
};