import { rateLimit } from 'express-rate-limit';

const crearLimitador = (ventana, limite, mensaje) => {
    return rateLimit({
        windowMs: ventana,
        limit: limite,
        standardHeaders: 'draft-8',
        legacyHeaders: false,

        handler: (_req, res) => {
            return res.status(429).json({
                exito: false,
                mensaje,
                codigo: 'DEMASIADAS_SOLICITUDES'
            });
        }
    });
};

export const limitarLogin = crearLimitador(
    15 * 60 * 1000,
    10,
    'Demasiados intentos de acceso. Intente nuevamente mas tarde'
);

export const limitarRefresh = crearLimitador(
    60 * 1000,
    30,
    'Demasiadas solicitudes de renovacion de sesion'
);

export const limitarCambioContrasena = crearLimitador(
    15 * 60 * 1000,
    5,
    'Demasiados intentos de cambio de contrasena'
);

export const limitarDisponibilidad = crearLimitador(
    60 * 1000,
    60,
    'Demasiadas solicitudes de disponibilidad'
);

export const limitarAuditoria = crearLimitador(
    60 * 1000,
    60,
    'Demasiadas solicitudes de consulta de auditoria'
);
