import { AppError } from '../errors/app.error.js';

export const rutaNoEncontrada = (_req, _res, next) => {
    next(new AppError('Ruta no encontrada', 404, 'RUTA_NO_ENCONTRADA'));
};
