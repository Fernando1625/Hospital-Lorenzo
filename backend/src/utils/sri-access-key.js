import { randomInt } from 'node:crypto';

import { AppError } from '../errors/app.error.js';

const claveInvalida = () =>
    new AppError('Los datos de la clave de acceso no son validos', 422, 'CLAVE_ACCESO_INVALIDA');

export const formatearFechaSri = fecha => {
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        throw claveInvalida();
    }

    const instante = new Date(`${fecha}T00:00:00.000Z`);

    if (Number.isNaN(instante.getTime()) || instante.toISOString().slice(0, 10) !== fecha) {
        throw claveInvalida();
    }

    const [anio, mes, dia] = fecha.split('-');

    return `${dia}${mes}${anio}`;
};

export const calcularDigitoVerificador = cadena => {
    if (typeof cadena !== 'string' || !/^\d{1,48}$/.test(cadena)) {
        throw claveInvalida();
    }

    let suma = 0;
    let factor = 2;

    for (let indice = cadena.length - 1; indice >= 0; indice--) {
        suma += Number(cadena[indice]) * factor;

        factor = factor === 7 ? 2 : factor + 1;
    }

    const resultado = 11 - (suma % 11);

    if (resultado === 11) {
        return '0';
    }

    if (resultado === 10) {
        return '1';
    }

    return String(resultado);
};

export const generarCodigoNumerico = () => String(randomInt(0, 100000000)).padStart(8, '0');

export const generarClaveAcceso = ({
    fechaEmision,
    tipoComprobante,
    ruc,
    ambiente,
    establecimiento,
    puntoEmision,
    secuencial,
    codigoNumerico = generarCodigoNumerico(),
    tipoEmision = 1
}) => {
    if (
        !['01', '04'].includes(tipoComprobante) ||
        typeof ruc !== 'string' ||
        !/^\d{13}$/.test(ruc) ||
        ![1, 2].includes(ambiente) ||
        typeof establecimiento !== 'string' ||
        !/^\d{3}$/.test(establecimiento) ||
        typeof puntoEmision !== 'string' ||
        !/^\d{3}$/.test(puntoEmision) ||
        !Number.isInteger(secuencial) ||
        secuencial < 1 ||
        secuencial > 999999999 ||
        typeof codigoNumerico !== 'string' ||
        !/^\d{8}$/.test(codigoNumerico) ||
        tipoEmision !== 1
    ) {
        throw claveInvalida();
    }

    const fecha = formatearFechaSri(fechaEmision);

    const numeroSecuencial = String(secuencial).padStart(9, '0');

    const base =
        fecha +
        tipoComprobante +
        ruc +
        ambiente +
        establecimiento +
        puntoEmision +
        numeroSecuencial +
        codigoNumerico +
        tipoEmision;

    return base + calcularDigitoVerificador(base);
};

export const validarClaveAcceso = clave => {
    if (typeof clave !== 'string' || !/^\d{49}$/.test(clave)) {
        return false;
    }

    const fecha = `${clave.slice(4, 8)}-${clave.slice(2, 4)}-${clave.slice(0, 2)}`;

    try {
        const reconstruida = generarClaveAcceso({
            fechaEmision: fecha,
            tipoComprobante: clave.slice(8, 10),
            ruc: clave.slice(10, 23),
            ambiente: Number(clave.slice(23, 24)),
            establecimiento: clave.slice(24, 27),
            puntoEmision: clave.slice(27, 30),
            secuencial: Number(clave.slice(30, 39)),
            codigoNumerico: clave.slice(39, 47),
            tipoEmision: Number(clave.slice(47, 48))
        });

        return reconstruida === clave;
    } catch {
        return false;
    }
};
