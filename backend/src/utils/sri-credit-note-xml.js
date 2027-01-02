import { DOMParser } from '@xmldom/xmldom';

import { AppError } from '../errors/app.error.js';

import { convertirACentavos, formatearCentavos } from './money.js';

export const VERSION_XML_NOTA_CREDITO = '1.1.0';

const errorXml = () =>
    new AppError(
        'La factura original no es compatible con la nota de credito',
        409,
        'NOTA_CREDITO_XML_INVALIDO'
    );

const analizarXml = xml => {
    if (typeof xml !== 'string' || !xml.trim() || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
        throw errorXml();
    }

    try {
        return new DOMParser({
            onError: () => {
                throw new Error('XML invalido');
            }
        }).parseFromString(xml, 'application/xml');
    } catch {
        throw errorXml();
    }
};

const hijos = (nodo, nombre) =>
    Array.from(nodo?.childNodes ?? []).filter(
        elemento => elemento.nodeType === 1 && elemento.localName === nombre
    );

const hijo = (nodo, nombre) => hijos(nodo, nombre)[0] ?? null;

const valor = (nodo, nombre) => hijo(nodo, nombre)?.textContent.trim() ?? '';

const escapar = contenido =>
    String(contenido ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');

const etiqueta = (nombre, contenido) => `<${nombre}>${escapar(contenido)}</${nombre}>`;

const opcional = (nombre, contenido) => (contenido ? etiqueta(nombre, contenido) : '');

export const extraerFacturaOriginal = comprobante => {
    if (comprobante.estadoTributario !== 'AUTORIZADO' || !comprobante.xmlAutorizado) {
        throw errorXml();
    }

    const autorizacion = analizarXml(comprobante.xmlAutorizado).documentElement;

    if (
        autorizacion.localName !== 'autorizacion' ||
        !['AUTORIZADO', 'AUT'].includes(valor(autorizacion, 'estado')) ||
        valor(autorizacion, 'numeroAutorizacion') !== comprobante.claveAcceso
    ) {
        throw errorXml();
    }

    const raiz = analizarXml(valor(autorizacion, 'comprobante')).documentElement;

    const tributaria = hijo(raiz, 'infoTributaria');
    const informacion = hijo(raiz, 'infoFactura');

    if (
        raiz.localName !== 'factura' ||
        valor(tributaria, 'codDoc') !== '01' ||
        valor(tributaria, 'ambiente') !== '1' ||
        valor(tributaria, 'claveAcceso') !== comprobante.claveAcceso ||
        !['04', '05', '06'].includes(valor(informacion, 'tipoIdentificacionComprador'))
    ) {
        throw errorXml();
    }

    if (
        convertirACentavos(valor(informacion, 'propina') || '0.00') !== 0n ||
        raiz.getElementsByTagName('valorDevolucionIva').length > 0
    ) {
        throw new AppError(
            'La factura requiere un procedimiento especial de acreditacion',
            409,
            'NOTA_CREDITO_REGIMEN_NO_COMPATIBLE'
        );
    }

    const adicionales = hijos(hijo(raiz, 'infoAdicional'), 'campoAdicional');

    const detalles = hijos(hijo(raiz, 'detalles'), 'detalle').map(detalle => ({
        codigoPrincipal: valor(detalle, 'codigoPrincipal'),
        codigoAuxiliar: valor(detalle, 'codigoAuxiliar'),
        descripcion: valor(detalle, 'descripcion'),
        cantidad: Number(valor(detalle, 'cantidad')),
        precioUnitario: valor(detalle, 'precioUnitario'),
        descuento: valor(detalle, 'descuento') || '0.00',
        subtotal: valor(detalle, 'precioTotalSinImpuesto')
    }));

    if (
        !detalles.length ||
        detalles.reduce((total, detalle) => total + convertirACentavos(detalle.descuento), 0n) !==
            convertirACentavos(valor(informacion, 'totalDescuento') || '0.00')
    ) {
        throw errorXml();
    }

    return {
        ruc: valor(tributaria, 'ruc'),
        establecimiento: valor(tributaria, 'estab'),
        puntoEmision: valor(tributaria, 'ptoEmi'),

        numero: [
            valor(tributaria, 'estab'),
            valor(tributaria, 'ptoEmi'),
            valor(tributaria, 'secuencial')
        ].join('-'),

        fechaEmision: valor(informacion, 'fechaEmision'),

        comprador: {
            tipo: valor(informacion, 'tipoIdentificacionComprador'),

            nombre: valor(informacion, 'razonSocialComprador'),

            identificacion: valor(informacion, 'identificacionComprador')
        },

        correo: adicionales
            .find(campo => campo.getAttribute('nombre').toLowerCase() === 'email')
            ?.textContent.trim(),

        proveedor: adicionales
            .find(campo => campo.getAttribute('nombre') === 'RUC Proveedor')
            ?.textContent.trim(),

        detalles
    };
};

export const vincularCodigosOriginales = (detalles, detallesOriginales, facturaOriginal) => {
    if (detallesOriginales.length !== facturaOriginal.detalles.length) {
        throw errorXml();
    }

    const codigos = new Map();

    detallesOriginales.forEach((detalle, indice) => {
        const xml = facturaOriginal.detalles[indice];

        if (
            detalle.descripcion.trim() !== xml.descripcion ||
            Number(detalle.cantidad) !== xml.cantidad ||
            convertirACentavos(detalle.precioUnitario) !== convertirACentavos(xml.precioUnitario) ||
            convertirACentavos(detalle.subtotal) !== convertirACentavos(xml.subtotal) ||
            convertirACentavos(detalle.descuento ?? 0) !== convertirACentavos(xml.descuento ?? 0) ||
            !xml.codigoPrincipal
        ) {
            throw errorXml();
        }

        codigos.set(detalle.id, xml);
    });

    return detalles.map(detalle => {
        const original = codigos.get(detalle.detalleFacturaId);

        if (!original) {
            throw errorXml();
        }

        return {
            ...detalle,
            codigoPrincipal: original.codigoPrincipal,
            codigoAuxiliar: original.codigoAuxiliar
        };
    });
};

export const generarXmlNotaCredito = ({ nota, emisor, original, comprobante, detalles }) => {
    const totales = new Map();

    for (const detalle of detalles) {
        for (const impuesto of detalle.impuestos) {
            const clave = `${impuesto.codigo}:${impuesto.codigoPorcentaje}`;

            const acumulado = totales.get(clave) ?? {
                codigo: impuesto.codigo,
                codigoPorcentaje: impuesto.codigoPorcentaje,
                base: 0n,
                valor: 0n
            };

            acumulado.base += convertirACentavos(impuesto.baseImponible);

            acumulado.valor += convertirACentavos(impuesto.valor);

            totales.set(clave, acumulado);
        }
    }

    const totalImpuestos = Array.from(totales.values())
        .map(
            impuesto =>
                '<totalImpuesto>' +
                etiqueta('codigo', impuesto.codigo) +
                etiqueta('codigoPorcentaje', impuesto.codigoPorcentaje) +
                etiqueta('baseImponible', formatearCentavos(impuesto.base)) +
                etiqueta('valor', formatearCentavos(impuesto.valor)) +
                '</totalImpuesto>'
        )
        .join('');

    const xmlDetalles = detalles
        .map(
            detalle =>
                '<detalle>' +
                etiqueta('codigoInterno', detalle.codigoPrincipal) +
                opcional('codigoAdicional', detalle.codigoAuxiliar) +
                etiqueta('descripcion', detalle.descripcion) +
                etiqueta('cantidad', detalle.cantidad) +
                etiqueta('precioUnitario', detalle.precioUnitario) +
                etiqueta('descuento', detalle.descuento ?? '0.00') +
                etiqueta('precioTotalSinImpuesto', detalle.subtotal) +
                '<impuestos>' +
                detalle.impuestos
                    .map(
                        impuesto =>
                            '<impuesto>' +
                            etiqueta('codigo', impuesto.codigo) +
                            etiqueta('codigoPorcentaje', impuesto.codigoPorcentaje) +
                            etiqueta('tarifa', Number(impuesto.tarifa).toFixed(2)) +
                            etiqueta('baseImponible', impuesto.baseImponible) +
                            etiqueta('valor', impuesto.valor) +
                            '</impuesto>'
                    )
                    .join('') +
                '</impuestos>' +
                '</detalle>'
        )
        .join('');

    const fechaEmision = comprobante.fecha.split('-').reverse().join('/');

    const adicionales = [
        original.correo
            ? `<campoAdicional nombre="Email">${escapar(original.correo)}</campoAdicional>`
            : '',

        original.proveedor
            ? `<campoAdicional nombre="RUC Proveedor">${escapar(original.proveedor)}</campoAdicional>`
            : ''
    ].join('');

    return (
        '<?xml version="1.0" encoding="UTF-8"?>' +
        `<notaCredito id="comprobante" version="${VERSION_XML_NOTA_CREDITO}">` +
        '<infoTributaria>' +
        etiqueta('ambiente', comprobante.ambiente) +
        etiqueta('tipoEmision', '1') +
        etiqueta('razonSocial', emisor.razonSocial) +
        opcional('nombreComercial', emisor.nombreComercial) +
        etiqueta('ruc', emisor.ruc) +
        etiqueta('claveAcceso', comprobante.claveAcceso) +
        etiqueta('codDoc', '04') +
        etiqueta('estab', original.establecimiento) +
        etiqueta('ptoEmi', original.puntoEmision) +
        etiqueta('secuencial', String(comprobante.secuencial).padStart(9, '0')) +
        etiqueta('dirMatriz', emisor.direccionMatriz) +
        '</infoTributaria>' +
        '<infoNotaCredito>' +
        etiqueta('fechaEmision', fechaEmision) +
        opcional('dirEstablecimiento', emisor.direccionEstablecimiento) +
        etiqueta('tipoIdentificacionComprador', original.comprador.tipo) +
        etiqueta('razonSocialComprador', original.comprador.nombre) +
        etiqueta('identificacionComprador', original.comprador.identificacion) +
        opcional('contribuyenteEspecial', emisor.contribuyenteEspecial) +
        etiqueta('obligadoContabilidad', emisor.obligadoContabilidad ? 'SI' : 'NO') +
        etiqueta('codDocModificado', '01') +
        etiqueta('numDocModificado', original.numero) +
        etiqueta('fechaEmisionDocSustento', original.fechaEmision) +
        etiqueta('totalSinImpuestos', nota.subtotal) +
        etiqueta('valorModificacion', nota.total) +
        etiqueta('moneda', 'DOLAR') +
        '<totalConImpuestos>' +
        totalImpuestos +
        '</totalConImpuestos>' +
        etiqueta('motivo', nota.motivo) +
        '</infoNotaCredito>' +
        '<detalles>' +
        xmlDetalles +
        '</detalles>' +
        (adicionales ? `<infoAdicional>${adicionales}</infoAdicional>` : '') +
        '</notaCredito>'
    );
};
