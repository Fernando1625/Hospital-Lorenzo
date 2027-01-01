import { readFile, stat } from 'node:fs/promises';
import { X509Certificate } from 'node:crypto';
import { extname } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { SignedXml, C14nCanonicalization } from 'xml-crypto';
import { signInvoiceXml, signCreditNoteXml } from 'ec-sri-invoice-signer';

import { AppError } from '../errors/app.error.js';
import { exigirConfiguracionFirmaSri } from '../config/sri.config.js';

const NS_FIRMA = 'http://www.w3.org/2000/09/xmldsig#';
const NS_XADES = 'http://uri.etsi.org/01903/v1.3.2#';

const MAXIMO_XML = 2 * 1024 * 1024;
const MAXIMO_CERTIFICADO = 5 * 1024 * 1024;

const analizarXml = xml => {
    if (
        typeof xml !== 'string' ||
        !xml.trim() ||
        Buffer.byteLength(xml, 'utf8') > MAXIMO_XML ||
        /<!DOCTYPE|<!ENTITY/i.test(xml)
    ) {
        throw new AppError(
            'El contenido XML no es valido para la firma electronica',
            422,
            'XML_FIRMA_INVALIDO'
        );
    }

    try {
        return new DOMParser({
            onError: () => {
                throw new Error('XML invalido');
            }
        }).parseFromString(xml, 'application/xml');
    } catch {
        throw new AppError('No se pudo interpretar el documento XML', 422, 'XML_FIRMA_INVALIDO');
    }
};

const normalizarHuella = valor =>
    String(valor ?? '')
        .replace(/[:\s]/g, '')
        .toUpperCase();

const cargarCertificado = async ruta => {
    if (!['.p12', '.pfx'].includes(extname(ruta).toLowerCase())) {
        throw new AppError(
            'El formato del certificado digital no es compatible',
            503,
            'CERTIFICADO_FORMATO_INVALIDO'
        );
    }

    try {
        const informacion = await stat(ruta);

        if (
            !informacion.isFile() ||
            informacion.size === 0 ||
            informacion.size > MAXIMO_CERTIFICADO
        ) {
            throw new Error('Certificado invalido');
        }

        const contenido = await readFile(ruta);

        if (contenido.length > MAXIMO_CERTIFICADO) {
            contenido.fill(0);
            throw new Error('Certificado demasiado grande');
        }

        return contenido;
    } catch {
        throw new AppError(
            'No se pudo cargar el certificado digital',
            503,
            'CERTIFICADO_NO_DISPONIBLE'
        );
    }
};

const verificarCertificado = (keyInfo, huellaEsperada) => {
    const certificados = Array.from(
        keyInfo.getElementsByTagNameNS(NS_FIRMA, 'X509Certificate')
    ).map(nodo => new X509Certificate(Buffer.from(nodo.textContent.trim(), 'base64')));

    const certificado = certificados.find(
        elemento => normalizarHuella(elemento.fingerprint256) === huellaEsperada
    );

    if (!certificado) {
        throw new AppError(
            'La firma no corresponde al certificado configurado',
            503,
            'CERTIFICADO_NO_COINCIDE'
        );
    }

    const ahora = Date.now();

    if (ahora < certificado.validFromDate.getTime() || ahora > certificado.validToDate.getTime()) {
        throw new AppError(
            'El certificado digital no se encuentra vigente',
            503,
            'CERTIFICADO_NO_VIGENTE'
        );
    }

    if (
        certificado.publicKey.asymmetricKeyType !== 'rsa' ||
        certificado.publicKey.asymmetricKeyDetails.modulusLength < 2048
    ) {
        throw new AppError(
            'El certificado no cumple los requisitos criptograficos',
            503,
            'CERTIFICADO_NO_COMPATIBLE'
        );
    }

    return certificado;
};

const verificarFirma = (xmlOriginal, xmlFirmado, huellaEsperada) => {
    const documentoOriginal = analizarXml(xmlOriginal);
    const documentoFirmado = analizarXml(xmlFirmado);

    const firmas = documentoFirmado.getElementsByTagNameNS(NS_FIRMA, 'Signature');

    if (firmas.length !== 1 || firmas[0].parentNode !== documentoFirmado.documentElement) {
        throw new Error('Estructura de firma invalida');
    }

    const firma = firmas[0];

    const keyInfo = firma.getElementsByTagNameNS(NS_FIRMA, 'KeyInfo')[0];

    const propiedades = firma.getElementsByTagNameNS(NS_XADES, 'SignedProperties')[0];

    if (!keyInfo || !propiedades) {
        throw new Error('Propiedades de firma incompletas');
    }

    const certificado = verificarCertificado(keyInfo, huellaEsperada);

    const signedInfo = firma.getElementsByTagNameNS(NS_FIRMA, 'SignedInfo')[0];

    if (!signedInfo) {
        throw new Error('SignedInfo no disponible');
    }

    const referencias = Array.from(signedInfo.getElementsByTagNameNS(NS_FIRMA, 'Reference')).map(
        nodo => nodo.getAttribute('URI')
    );

    const idKeyInfo = keyInfo.getAttribute('Id');
    const idPropiedades = propiedades.getAttribute('Id');

    if (
        !idKeyInfo ||
        !idPropiedades ||
        !referencias.includes('#comprobante') ||
        !referencias.includes(`#${idKeyInfo}`) ||
        !referencias.includes(`#${idPropiedades}`)
    ) {
        throw new Error('Referencias de firma incompletas');
    }

    const verificador = new SignedXml({
        publicCert: certificado.toString(),
        getCertFromKeyInfo: () => null
    });

    verificador.loadSignature(firma);

    if (!verificador.checkSignature(xmlFirmado)) {
        throw new Error('Firma criptografica invalida');
    }

    firma.parentNode.removeChild(firma);

    const canonicalizador = new C14nCanonicalization();

    if (
        canonicalizador.process(documentoOriginal.documentElement) !==
        canonicalizador.process(documentoFirmado.documentElement)
    ) {
        throw new Error('El contenido original del XML fue modificado');
    }
};

export const firmarComprobanteXml = async xml => {
    const configuracion = exigirConfiguracionFirmaSri();

    const huellaEsperada = normalizarHuella(process.env.SRI_CERTIFICADO_HUELLA_SHA256);

    if (!/^[A-F0-9]{64}$/.test(huellaEsperada)) {
        throw new AppError(
            'La huella SHA-256 del certificado no esta configurada',
            503,
            'CERTIFICADO_HUELLA_INVALIDA'
        );
    }

    const documento = analizarXml(xml);
    const raiz = documento.documentElement;

    const firmadores = {
        factura: signInvoiceXml,
        notaCredito: signCreditNoteXml
    };

    const firmador = Object.hasOwn(firmadores, raiz.nodeName) ? firmadores[raiz.nodeName] : null;

    if (!firmador || raiz.getAttribute('id') !== 'comprobante') {
        throw new AppError(
            'El tipo de comprobante no es compatible con la firma',
            422,
            'COMPROBANTE_FIRMA_INVALIDO'
        );
    }

    if (documento.getElementsByTagNameNS(NS_FIRMA, 'Signature').length > 0) {
        throw new AppError(
            'El comprobante ya contiene una firma electronica',
            409,
            'COMPROBANTE_YA_FIRMADO'
        );
    }

    const certificado = await cargarCertificado(configuracion.SRI_CERTIFICADO_RUTA);

    try {
        const xmlFirmado = firmador(xml, certificado, {
            pkcs12Password: configuracion.SRI_CERTIFICADO_CLAVE
        });

        verificarFirma(xml, xmlFirmado, huellaEsperada);

        return xmlFirmado;
    } catch (error) {
        if (error instanceof AppError) {
            throw error;
        }

        throw new AppError(
            'No se pudo firmar o verificar el comprobante electronico',
            503,
            'FIRMA_ELECTRONICA_FALLIDA'
        );
    } finally {
        certificado.fill(0);
    }
};
