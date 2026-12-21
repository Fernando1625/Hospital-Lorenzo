import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

import { C14nCanonicalization } from 'xml-crypto';

import { AppError } from '../errors/app.error.js';
import { exigirConfiguracionSri } from '../config/sri.config.js';

const URL_BASE = 'https://celcer.sri.gob.ec/comprobantes-electronicos-ws';

const NS_SOAP = 'http://schemas.xmlsoap.org/soap/envelope/';
const NS_RECEPCION = 'http://ec.gob.sri.ws.recepcion';
const NS_AUTORIZACION = 'http://ec.gob.sri.ws.autorizacion';
const NS_FIRMA = 'http://www.w3.org/2000/09/xmldsig#';

const MAXIMO_COMPROBANTE = 320000;
const MAXIMO_RESPUESTA = 4 * 1024 * 1024;

const respuestaInvalida = () =>
    new AppError(
        'El SRI devolvio una respuesta invalida o inesperada',
        502,
        'SRI_RESPUESTA_INVALIDA'
    );

const analizarXml = xml => {
    if (typeof xml !== 'string' || !xml.trim() || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
        throw respuestaInvalida();
    }

    try {
        return new DOMParser({
            onError: () => {
                throw new Error('XML invalido');
            }
        }).parseFromString(xml, 'application/xml');
    } catch {
        throw respuestaInvalida();
    }
};

const hijos = (nodo, nombre) =>
    Array.from(nodo?.childNodes ?? []).filter(
        elemento => elemento.nodeType === 1 && elemento.localName === nombre
    );

const hijo = (nodo, nombre) => hijos(nodo, nombre)[0] ?? null;

const valor = (nodo, nombre) => hijo(nodo, nombre)?.textContent.trim() ?? '';

const validarClave = claveAcceso => {
    if (
        typeof claveAcceso !== 'string' ||
        !/^\d{49}$/.test(claveAcceso) ||
        claveAcceso[23] !== '1'
    ) {
        throw new AppError(
            'La clave de acceso no corresponde al ambiente de pruebas',
            422,
            'SRI_CLAVE_ACCESO_INVALIDA'
        );
    }
};

const extraerMensajes = nodo =>
    hijos(hijo(nodo, 'mensajes'), 'mensaje').map(mensaje => ({
        identificador: valor(mensaje, 'identificador').slice(0, 20),
        mensaje: valor(mensaje, 'mensaje').slice(0, 500),
        informacionAdicional: valor(mensaje, 'informacionAdicional').slice(0, 2000),
        tipo: valor(mensaje, 'tipo').slice(0, 30)
    }));

const crearEnvelope = (namespace, operacion, contenido) =>
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<soap:Envelope xmlns:soap="${NS_SOAP}" xmlns:sri="${namespace}">` +
    '<soap:Header/>' +
    '<soap:Body>' +
    `<sri:${operacion}>${contenido}</sri:${operacion}>` +
    '</soap:Body>' +
    '</soap:Envelope>';

const leerRespuesta = async respuesta => {
    const partes = [];
    let total = 0;

    if (!respuesta.body) {
        throw respuestaInvalida();
    }

    for await (const parte of respuesta.body) {
        total += parte.length;

        if (total > MAXIMO_RESPUESTA) {
            throw new AppError(
                'La respuesta del SRI supera el limite permitido',
                502,
                'SRI_RESPUESTA_EXCESIVA'
            );
        }

        partes.push(Buffer.from(parte));
    }

    return Buffer.concat(partes).toString('utf8');
};

const ejecutarSoap = async ({ servicio, namespace, operacion, etiquetaRespuesta, contenido }) => {
    const configuracion = exigirConfiguracionSri();

    if (configuracion.SRI_AMBIENTE !== 1) {
        throw new AppError(
            'El ambiente de produccion no esta habilitado',
            503,
            'SRI_AMBIENTE_NO_PERMITIDO'
        );
    }

    try {
        const respuesta = await fetch(`${URL_BASE}/${servicio}`, {
            method: 'POST',
            redirect: 'error',
            headers: {
                'Content-Type': 'text/xml; charset=UTF-8',
                SOAPAction: '""',
                Accept: 'text/xml, application/xml'
            },
            body: crearEnvelope(namespace, operacion, contenido),
            signal: AbortSignal.timeout(configuracion.SRI_TIMEOUT_MS)
        });

        if (!respuesta.ok) {
            throw new AppError(
                `El servicio del SRI respondio con HTTP ${respuesta.status}`,
                502,
                'SRI_ERROR_HTTP'
            );
        }

        const xml = await leerRespuesta(respuesta);
        const documento = analizarXml(xml);
        const envelope = documento.documentElement;

        if (envelope.localName !== 'Envelope' || envelope.namespaceURI !== NS_SOAP) {
            throw respuestaInvalida();
        }

        const body = hijo(envelope, 'Body');

        if (!body || body.namespaceURI !== NS_SOAP || hijo(body, 'Fault')) {
            throw respuestaInvalida();
        }

        const operacionRespuesta = hijo(body, `${operacion}Response`);

        if (!operacionRespuesta || operacionRespuesta.namespaceURI !== namespace) {
            throw respuestaInvalida();
        }

        const resultado = hijo(operacionRespuesta, etiquetaRespuesta);

        if (!resultado) {
            throw respuestaInvalida();
        }

        return resultado;
    } catch (error) {
        if (error instanceof AppError) {
            throw error;
        }

        if (error.name === 'TimeoutError' || error.name === 'AbortError') {
            throw new AppError(
                'El SRI no respondio dentro del tiempo establecido',
                504,
                'SRI_TIEMPO_AGOTADO'
            );
        }

        throw new AppError(
            'No se pudo establecer comunicacion con el SRI',
            503,
            'SRI_NO_DISPONIBLE'
        );
    }
};

const validarXmlFirmado = (xmlFirmado, claveAcceso) => {
    validarClave(claveAcceso);

    if (
        typeof xmlFirmado !== 'string' ||
        Buffer.byteLength(xmlFirmado, 'utf8') > MAXIMO_COMPROBANTE
    ) {
        throw new AppError(
            'El comprobante supera el limite permitido o es invalido',
            422,
            'SRI_XML_INVALIDO'
        );
    }

    const documento = analizarXml(xmlFirmado);
    const raiz = documento.documentElement;
    const informacion = hijo(raiz, 'infoTributaria');

    const firmas = documento.getElementsByTagNameNS(NS_FIRMA, 'Signature');

    if (
        !['factura', 'notaCredito'].includes(raiz.localName) ||
        valor(informacion, 'claveAcceso') !== claveAcceso ||
        valor(informacion, 'ambiente') !== '1' ||
        firmas.length !== 1 ||
        firmas[0].parentNode !== raiz
    ) {
        throw new AppError(
            'El comprobante firmado no corresponde a la emision solicitada',
            422,
            'SRI_COMPROBANTE_INVALIDO'
        );
    }

    return documento;
};

export const enviarComprobanteSri = async (xmlFirmado, claveAcceso) => {
    validarXmlFirmado(xmlFirmado, claveAcceso);

    const base64 = Buffer.from(xmlFirmado, 'utf8').toString('base64');

    const resultado = await ejecutarSoap({
        servicio: 'RecepcionComprobantesOffline',
        namespace: NS_RECEPCION,
        operacion: 'validarComprobante',
        etiquetaRespuesta: 'RespuestaRecepcionComprobante',
        contenido: `<xml>${base64}</xml>`
    });

    const estado = valor(resultado, 'estado');

    if (!['RECIBIDA', 'DEVUELTA'].includes(estado)) {
        throw respuestaInvalida();
    }

    const comprobantes = hijos(hijo(resultado, 'comprobantes'), 'comprobante');

    if (comprobantes.some(comprobante => valor(comprobante, 'claveAcceso') !== claveAcceso)) {
        throw respuestaInvalida();
    }

    const mensajes = comprobantes.flatMap(extraerMensajes);

    const requiereConsulta = mensajes.some(mensaje =>
        ['43', '45', '70'].includes(mensaje.identificador)
    );

    const errorTemporal = mensajes.some(mensaje => mensaje.identificador === '50');

    return {
        estado,
        mensajes,
        requiereConsulta,
        errorTemporal
    };
};

export const consultarAutorizacionSri = async (claveAcceso, xmlFirmadoEsperado) => {
    const documentoEsperado = validarXmlFirmado(xmlFirmadoEsperado, claveAcceso);

    const resultado = await ejecutarSoap({
        servicio: 'AutorizacionComprobantesOffline',
        namespace: NS_AUTORIZACION,
        operacion: 'autorizacionComprobante',
        etiquetaRespuesta: 'RespuestaAutorizacionComprobante',
        contenido: `<claveAccesoComprobante>${claveAcceso}` + '</claveAccesoComprobante>'
    });

    if (valor(resultado, 'claveAccesoConsultada') !== claveAcceso) {
        throw respuestaInvalida();
    }

    const cantidad = valor(resultado, 'numeroComprobantes');

    const autorizaciones = hijos(hijo(resultado, 'autorizaciones'), 'autorizacion');

    if (!/^\d+$/.test(cantidad)) {
        throw respuestaInvalida();
    }

    if (Number(cantidad) === 0 && autorizaciones.length === 0) {
        return {
            estado: 'SIN_RESULTADO',
            mensajes: extraerMensajes(resultado)
        };
    }

    if (Number(cantidad) !== 1 || autorizaciones.length !== 1) {
        throw respuestaInvalida();
    }

    const autorizacion = autorizaciones[0];
    const estado = valor(autorizacion, 'estado');
    const mensajes = extraerMensajes(autorizacion);

    if (['EN PROCESAMIENTO', 'PPR'].includes(estado)) {
        return {
            estado: 'EN_PROCESAMIENTO',
            mensajes
        };
    }

    if (['NO AUTORIZADO', 'NAT'].includes(estado)) {
        return {
            estado: 'NO_AUTORIZADO',
            mensajes
        };
    }

    if (!['AUTORIZADO', 'AUT'].includes(estado)) {
        throw respuestaInvalida();
    }

    const numeroAutorizacion = valor(autorizacion, 'numeroAutorizacion');

    const fechaOriginal = valor(autorizacion, 'fechaAutorizacion');

    const fechaAutorizacion = new Date(fechaOriginal);
    const ambiente = valor(autorizacion, 'ambiente');

    if (
        numeroAutorizacion !== claveAcceso ||
        Number.isNaN(fechaAutorizacion.getTime()) ||
        !/(Z|[+-]\d{2}:\d{2})$/.test(fechaOriginal) ||
        ambiente !== 'PRUEBAS'
    ) {
        throw respuestaInvalida();
    }

    const xmlComprobante = valor(autorizacion, 'comprobante');

    const documentoAutorizado = validarXmlFirmado(xmlComprobante, claveAcceso);

    const canonicalizador = new C14nCanonicalization();

    if (
        canonicalizador.process(documentoEsperado.documentElement) !==
        canonicalizador.process(documentoAutorizado.documentElement)
    ) {
        throw new AppError(
            'El comprobante autorizado no coincide con el XML enviado',
            502,
            'SRI_COMPROBANTE_NO_COINCIDE'
        );
    }

    const xmlAutorizado =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        new XMLSerializer().serializeToString(autorizacion);

    return {
        estado: 'AUTORIZADO',
        numeroAutorizacion,
        fechaAutorizacion: fechaAutorizacion.toISOString(),
        xmlAutorizado,
        mensajes
    };
};
