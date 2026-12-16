import { AppError } from '../errors/app.error.js';
import { transformarErrorPostgreSQL } from '../database/database.error.js';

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

    const errorControlado = transformarErrorPostgreSQL(error);

    if (
        errorControlado instanceof AppError &&
        Number.isInteger(errorControlado.estadoHttp) &&
        errorControlado.estadoHttp >= 400 &&
        errorControlado.estadoHttp < 500
    ) {
        return res.status(errorControlado.estadoHttp).json({
            exito: false,
            mensaje: errorControlado.message,
            codigo: errorControlado.codigo
        });
    }

    if (errorControlado instanceof AppError && errorControlado.estadoHttp === 503) {
        console.error('[SERVICIO_NO_DISPONIBLE] Error de disponibilidad');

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
