import { AppError } from '../errors/app.error.js';

const erroresPostgreSQL = new Map([
    [
        '23505',
        [409, 'REGISTRO_DUPLICADO', 'El registro ya existe']
    ],
    [
        '23503',
        [409, 'REFERENCIA_INVALIDA', 'Existe un conflicto con registros relacionados']
    ],
    [
        '23514',
        [422, 'RESTRICCION_INCUMPLIDA', 'Los datos incumplen una restriccion de integridad']
    ],
    [
        '23502',
        [422, 'CAMPO_OBLIGATORIO', 'Falta un dato obligatorio']
    ],
    [
        '23P01',
        [409, 'CONFLICTO_EXCLUSION', 'Existe un conflicto con otro registro']
    ],
    [
        '22P02',
        [400, 'FORMATO_INVALIDO', 'El formato de los datos es incorrecto']
    ],
    [
        '22001',
        [422, 'LONGITUD_EXCEDIDA', 'Un dato supera la longitud permitida']
    ],
    [
        '22003',
        [422, 'VALOR_FUERA_DE_RANGO', 'Un valor numerico esta fuera del rango permitido']
    ],
    [
        '40001',
        [409, 'CONFLICTO_TRANSACCION', 'Existe un conflicto entre transacciones']
    ],
    [
        '40P01',
        [409, 'CONFLICTO_CONCURRENCIA', 'Existe un conflicto de concurrencia']
    ],
    [
        '42501',
        [500, 'ERROR_INTERNO', 'Ha ocurrido un error interno en el servidor']
    ]
]);

const erroresDisponibilidad = new Set([
    '53300',
    '57P01',
    '57P02',
    '57P03',
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'EPIPE'
]);

export const transformarErrorPostgreSQL = error => {
    if (error instanceof AppError) {
        return error;
    }

    const codigo = error?.code;

    if (typeof codigo !== 'string') {
        return error;
    }

    if (
        erroresDisponibilidad.has(codigo)
        || /^08[A-Z0-9]{3}$/.test(codigo)
    ) {
        return new AppError(
            'Servicio temporalmente no disponible',
            503,
            'SERVICIO_NO_DISPONIBLE'
        );
    }

    const configuracion = erroresPostgreSQL.get(codigo);

    if (!configuracion) {
        return error;
    }

    const [estadoHttp, codigoAplicacion, mensaje] = configuracion;

    return new AppError(mensaje, estadoHttp, codigoAplicacion);
};