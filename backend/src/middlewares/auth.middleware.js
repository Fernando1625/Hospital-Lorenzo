import { AppError } from '../errors/app.error.js';

import { obtenerUsuarioAutenticado } from '../services/auth.service.js';

export const autenticar = async (req, _res, next) => {
    const autorizacion = req.get('Authorization');

    if (!autorizacion) {
        throw new AppError('Autenticacion requerida', 401, 'AUTENTICACION_REQUERIDA');
    }

    const coincidencia = /^Bearer ([^\s]+)$/i.exec(autorizacion);

    if (!coincidencia) {
        throw new AppError('Formato de autorizacion invalido', 401, 'TOKEN_INVALIDO');
    }

    const accessToken = coincidencia[1];

    req.autenticacion = await obtenerUsuarioAutenticado(accessToken);

    return next();
};
