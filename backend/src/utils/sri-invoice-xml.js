import { AppError } from '../errors/app.error.js';

import {
    calcularDetalleConDescuento,
    calcularImpuesto,
    convertirACentavos,
    formatearCentavos,
    sumarCentavos
} from './money.js';

import { formatearFechaSri, validarClaveAcceso } from './sri-access-key.js';

export const VERSION_XML_FACTURA = '2.1.0';

const tiposIdentificacion = Object.freeze({
    RUC: '04',
    CEDULA: '05',
    PASAPORTE: '06'
});

const formasPagoPermitidas = ['01', '16', '19', '20'];

const xmlInvalido = mensaje => new AppError(mensaje, 422, 'XML_FACTURA_INVALIDO');

const escaparXml = valor => {
    const texto = String(valor);

    for (const caracter of texto) {
        const codigo = caracter.codePointAt(0);

        const permitido =
            codigo === 9 ||
            codigo === 10 ||
            codigo === 13 ||
            (codigo >= 32 && codigo <= 0xd7ff) ||
            (codigo >= 0xe000 && codigo <= 0xfffd) ||
            (codigo >= 0x10000 && codigo <= 0x10ffff);

        if (!permitido) {
            throw xmlInvalido('El XML contiene caracteres no permitidos');
        }
    }

    return texto
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
};

const validarTexto = (valor, maximo, campo) => {
    if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > maximo) {
        throw xmlInvalido(`El campo ${campo} no es valido`);
    }

    return valor.trim();
};

const etiqueta = (nombre, valor) => `<${nombre}>${escaparXml(valor)}</${nombre}>`;

const etiquetaOpcional = (nombre, valor, maximo) => {
    if (valor === undefined || valor === null || valor === '') {
        return '';
    }

    return etiqueta(nombre, validarTexto(valor, maximo, nombre));
};

const normalizarTarifa = tarifa => {
    const coincidencia = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(String(tarifa));

    if (!coincidencia) {
        throw xmlInvalido('Tarifa tributaria incorrecta');
    }

    const decimal = coincidencia[2] ?? '';

    if (/[1-9]/.test(decimal.slice(2))) {
        throw xmlInvalido('Precision de tarifa no soportada');
    }

    return `${Number(coincidencia[1])}.${decimal.padEnd(2, '0').slice(0, 2)}`;
};

const validarComprobante = (comprobante, emisor) => {
    const clave = comprobante.claveAcceso;

    if (!validarClaveAcceso(clave)) {
        throw xmlInvalido('La clave de acceso no es valida');
    }

    if (
        clave.slice(0, 8) !== formatearFechaSri(comprobante.fecha) ||
        clave.slice(8, 10) !== '01' ||
        clave.slice(10, 23) !== emisor.ruc ||
        clave.slice(23, 24) !== String(comprobante.ambiente) ||
        clave.slice(24, 27) !== emisor.establecimiento ||
        clave.slice(27, 30) !== emisor.puntoEmision ||
        clave.slice(30, 39) !== String(comprobante.secuencial).padStart(9, '0') ||
        clave.slice(47, 48) !== String(comprobante.tipoEmision)
    ) {
        throw xmlInvalido('La clave de acceso no coincide con el comprobante');
    }
};

const generarInfoTributaria = (emisor, comprobante) => {
    return [
        '<infoTributaria>',
        etiqueta('ambiente', comprobante.ambiente),
        etiqueta('tipoEmision', comprobante.tipoEmision),

        etiqueta('razonSocial', validarTexto(emisor.razonSocial, 300, 'razonSocial')),

        etiquetaOpcional('nombreComercial', emisor.nombreComercial, 300),

        etiqueta('ruc', emisor.ruc),
        etiqueta('claveAcceso', comprobante.claveAcceso),
        etiqueta('codDoc', '01'),
        etiqueta('estab', emisor.establecimiento),
        etiqueta('ptoEmi', emisor.puntoEmision),

        etiqueta('secuencial', String(comprobante.secuencial).padStart(9, '0')),

        etiqueta('dirMatriz', validarTexto(emisor.direccionMatriz, 300, 'dirMatriz')),

        '</infoTributaria>'
    ].join('');
};

const procesarDetalles = detalles => {
    if (!Array.isArray(detalles) || detalles.length === 0 || detalles.length > 100) {
        throw xmlInvalido('La factura debe contener detalles');
    }

    const grupos = new Map();

    let subtotalGeneral = 0n;
    let descuentosGenerales = 0n;
    let impuestosGenerales = 0n;

    const xmlDetalles = detalles
        .map(detalle => {
            const { subtotal, descuento } = calcularDetalleConDescuento(
                detalle.cantidad,
                detalle.precioUnitario,
                detalle.descuento ?? 0
            );

            if (
                subtotal !== convertirACentavos(detalle.subtotal) ||
                !Array.isArray(detalle.impuestos) ||
                detalle.impuestos.length !== 1
            ) {
                throw xmlInvalido('El detalle contiene importes incorrectos');
            }

            const impuesto = detalle.impuestos[0];

            if (impuesto.codigo !== '2' || !/^\d{1,4}$/.test(impuesto.codigoPorcentaje)) {
                throw xmlInvalido('Impuesto no soportado');
            }

            const tarifa = normalizarTarifa(impuesto.tarifa);

            const valor = calcularImpuesto(subtotal, tarifa);

            if (
                subtotal !== convertirACentavos(impuesto.baseImponible) ||
                valor !== convertirACentavos(impuesto.valor)
            ) {
                throw xmlInvalido('Los importes tributarios no coinciden');
            }

            subtotalGeneral = sumarCentavos(subtotalGeneral, subtotal);
            descuentosGenerales = sumarCentavos(descuentosGenerales, descuento);

            impuestosGenerales = sumarCentavos(impuestosGenerales, valor);

            const clave = `${impuesto.codigo}:${impuesto.codigoPorcentaje}`;

            const grupo = grupos.get(clave) ?? {
                codigo: impuesto.codigo,
                codigoPorcentaje: impuesto.codigoPorcentaje,
                tarifa,
                base: 0n,
                valor: 0n
            };

            if (grupo.tarifa !== tarifa) {
                throw xmlInvalido('Tarifas tributarias inconsistentes');
            }

            grupo.base = sumarCentavos(grupo.base, subtotal);

            grupo.valor = sumarCentavos(grupo.valor, valor);

            grupos.set(clave, grupo);

            return [
                '<detalle>',

                etiqueta(
                    'codigoPrincipal',
                    validarTexto(detalle.codigoPrincipal, 25, 'codigoPrincipal')
                ),

                etiquetaOpcional('codigoAuxiliar', detalle.codigoAuxiliar, 25),

                etiqueta('descripcion', validarTexto(detalle.descripcion, 300, 'descripcion')),

                etiqueta('cantidad', detalle.cantidad),

                etiqueta(
                    'precioUnitario',
                    formatearCentavos(convertirACentavos(detalle.precioUnitario))
                ),

                etiqueta('descuento', formatearCentavos(descuento)),

                etiqueta('precioTotalSinImpuesto', formatearCentavos(subtotal)),

                '<impuestos>',
                '<impuesto>',
                etiqueta('codigo', impuesto.codigo),

                etiqueta('codigoPorcentaje', impuesto.codigoPorcentaje),

                etiqueta('tarifa', tarifa),
                etiqueta('baseImponible', formatearCentavos(subtotal)),
                etiqueta('valor', formatearCentavos(valor)),
                '</impuesto>',
                '</impuestos>',
                '</detalle>'
            ].join('');
        })
        .join('');

    const xmlImpuestos = [...grupos.values()]
        .map(grupo =>
            [
                '<totalImpuesto>',
                etiqueta('codigo', grupo.codigo),
                etiqueta('codigoPorcentaje', grupo.codigoPorcentaje),
                etiqueta('baseImponible', formatearCentavos(grupo.base)),
                etiqueta('valor', formatearCentavos(grupo.valor)),
                '</totalImpuesto>'
            ].join('')
        )
        .join('');

    return {
        xmlDetalles,
        xmlImpuestos,
        subtotalGeneral,
        descuentosGenerales,
        impuestosGenerales
    };
};

const generarPago = (pago, total) => {
    if (!formasPagoPermitidas.includes(pago.formaPagoSri)) {
        throw xmlInvalido('Forma de pago tributaria incorrecta');
    }

    const plazo = pago.plazoDias ?? 0;

    if (!Number.isInteger(plazo) || plazo < 0 || plazo > 3650) {
        throw xmlInvalido('Plazo de pago incorrecto');
    }

    return [
        '<pagos>',
        '<pago>',
        etiqueta('formaPago', pago.formaPagoSri),
        etiqueta('total', formatearCentavos(total)),
        plazo > 0 ? etiqueta('plazo', plazo) : '',
        plazo > 0 ? etiqueta('unidadTiempo', 'dias') : '',
        '</pago>',
        '</pagos>'
    ].join('');
};

export const generarXmlFactura = ({ factura, emisor, comprobante, detalles, pago }) => {
    validarComprobante(comprobante, emisor);

    if (!Object.hasOwn(tiposIdentificacion, factura.compradorTipoIdentificacion)) {
        throw xmlInvalido('Tipo de identificacion no soportado');
    }

    const tipoIdentificacion = tiposIdentificacion[factura.compradorTipoIdentificacion];

    const resultado = procesarDetalles(detalles);

    const total = sumarCentavos(resultado.subtotalGeneral, resultado.impuestosGenerales);

    if (
        resultado.subtotalGeneral !== convertirACentavos(factura.subtotal) ||
        resultado.descuentosGenerales !== convertirACentavos(factura.descuento ?? 0) ||
        resultado.impuestosGenerales !== convertirACentavos(factura.impuestos) ||
        total !== convertirACentavos(factura.total)
    ) {
        throw xmlInvalido('Los totales del XML no coinciden con la factura');
    }

    const [anio, mes, dia] = comprobante.fecha.split('-');

    const infoFactura = [
        '<infoFactura>',

        etiqueta('fechaEmision', `${dia}/${mes}/${anio}`),

        etiqueta(
            'dirEstablecimiento',
            validarTexto(emisor.direccionEstablecimiento, 300, 'dirEstablecimiento')
        ),

        etiquetaOpcional('contribuyenteEspecial', emisor.contribuyenteEspecial, 20),

        etiqueta('obligadoContabilidad', emisor.obligadoContabilidad ? 'SI' : 'NO'),

        etiqueta('tipoIdentificacionComprador', tipoIdentificacion),

        etiqueta(
            'razonSocialComprador',
            validarTexto(factura.compradorNombre, 200, 'razonSocialComprador')
        ),

        etiqueta(
            'identificacionComprador',
            validarTexto(factura.compradorIdentificacion, 20, 'identificacionComprador')
        ),

        etiquetaOpcional('direccionComprador', factura.compradorDireccion, 300),

        etiqueta('totalSinImpuestos', formatearCentavos(resultado.subtotalGeneral)),

        etiqueta('totalDescuento', formatearCentavos(resultado.descuentosGenerales)),

        '<totalConImpuestos>',
        resultado.xmlImpuestos,
        '</totalConImpuestos>',

        etiqueta('propina', '0.00'),
        etiqueta('importeTotal', formatearCentavos(total)),
        etiqueta('moneda', 'DOLAR'),

        generarPago(pago, total),

        '</infoFactura>'
    ].join('');

    const infoAdicional = factura.compradorCorreo
        ? [
              '<infoAdicional>',
              '<campoAdicional nombre="Email">',
              escaparXml(validarTexto(factura.compradorCorreo, 254, 'correo')),
              '</campoAdicional>',
              '</infoAdicional>'
          ].join('')
        : '';

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<factura id="comprobante" version="${VERSION_XML_FACTURA}">`,
        generarInfoTributaria(emisor, comprobante),
        infoFactura,
        '<detalles>',
        resultado.xmlDetalles,
        '</detalles>',
        infoAdicional,
        '</factura>'
    ].join('');
};
