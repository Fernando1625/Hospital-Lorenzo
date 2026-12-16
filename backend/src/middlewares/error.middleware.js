import { AppError } from '../errors/app.error.js';

export const manejarError = (error, _req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error?.type === 'entity.parse.failed') {
        return res.status(400).json({
            exito: false,
            mensaje: 'El contenido JSON es incorrecto',
            codigo: 'JSON_INVALIDO'
        });
    }

    if (error?.type === 'entity.too.large') {
        return res.status(413).json({
            exito: false,
            mensaje: 'La solicitud supera el tamaño permitido',
            codigo: 'SOLICITUD_DEMASIADO_GRANDE'
        });
    }

    if (error?.type === 'encoding.unsupported' || error?.type === 'charset.unsupported') {
        return res.status(415).json({
            exito: false,
            mensaje: 'Codificacion no admitida',
            codigo: 'CODIFICACION_NO_ADMITIDA'
        });
    }

    if (
        error instanceof AppError &&
        Number.isInteger(error.estadoHttp) &&
        error.estadoHttp >= 400 &&
        error.estadoHttp < 500
    ) {
        return res.status(error.estadoHttp).json({
            exito: false,
            mensaje: error.message,
            codigo: error.codigo
        });
    }

    if (error instanceof AppError && error.estadoHttp === 503) {
        return res.status(503).json({
            exito: false,
            mensaje: 'Servicio temporalmente no disponible',
            codigo: 'SERVICIO_NO_DISPONIBLE'
        });
    }

    console.error('[ERROR_INTERNO] Error inesperado durante una solicitud');

    return res.status(500).json({
        exito: false,
        mensaje: 'Ha ocurrido un error interno en el servidor',
        codigo: 'ERROR_INTERNO'
    });
};
