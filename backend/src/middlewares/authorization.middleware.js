import { AppError } from '../errors/app.error.js';
import { ROLES } from '../constants/roles.js';

export const autorizarRoles = (...rolesPermitidos) => {
    if (
        rolesPermitidos.length === 0 ||
        rolesPermitidos.some(rol => !Object.values(ROLES).includes(rol))
    ) {
        throw new TypeError('Configuracion de roles incorrecta');
    }

    const permitidos = new Set(rolesPermitidos);

    return (req, _res, next) => {
        const usuario = req.autenticacion?.usuario;

        if (!usuario) {
            throw new AppError('Autenticacion requerida', 401, 'AUTENTICACION_REQUERIDA');
        }

        if (!permitidos.has(usuario.rol)) {
            throw new AppError(
                'No tiene permisos para realizar esta operacion',
                403,
                'ACCESO_DENEGADO'
            );
        }

        return next();
    };
};
