import { AppError } from '../errors/app.error.js';

const validar = (esquema, origen, destino) => {
    return (req, _res, next) => {
        const resultado = esquema.safeParse(req[origen]);

        if (!resultado.success) {
            return next(new AppError('Los datos enviados no son validos', 422, 'DATOS_INVALIDOS'));
        }

        req[destino] = resultado.data;

        return next();
    };
};

export const validarBody = esquema => {
    return validar(esquema, 'body', 'datosValidados');
};

export const validarParams = esquema => {
    return validar(esquema, 'params', 'parametrosValidados');
};

export const validarQuery = esquema => {
    return validar(esquema, 'query', 'consultaValidada');
};
