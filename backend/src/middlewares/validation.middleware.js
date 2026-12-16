import { AppError } from '../errors/app.error.js';

export const validarBody = esquema => {
    return (req, _res, next) => {
        const resultado = esquema.safeParse(req.body);

        if (!resultado.success) {
            return next(new AppError('Los datos enviados no son validos', 422, 'DATOS_INVALIDOS'));
        }

        req.datosValidados = resultado.data;

        return next();
    };
};
