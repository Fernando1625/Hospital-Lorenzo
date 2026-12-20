import { AppError } from '../errors/app.error.js';

export const formaPagoCompatible = (formaPago, formaPagoSri) => {
    const equivalencias = {
        efectivo: ['01'],
        transferencia: ['20'],
        tarjeta: ['16', '19']
    };

    return (
        Object.hasOwn(equivalencias, formaPago) && equivalencias[formaPago].includes(formaPagoSri)
    );
};

export const obtenerFormaPagoSriXml = xml => {
    if (typeof xml !== 'string') {
        throw new AppError(
            'No se pudo verificar la forma de pago tributaria',
            409,
            'FORMA_PAGO_SRI_INVALIDA'
        );
    }

    const coincidencias = [...xml.matchAll(/<pagos><pago><formaPago>(01|16|19|20)<\/formaPago>/g)];

    if (coincidencias.length !== 1) {
        throw new AppError(
            'No se pudo verificar la forma de pago tributaria',
            409,
            'FORMA_PAGO_SRI_INVALIDA'
        );
    }

    return coincidencias[0][1];
};
