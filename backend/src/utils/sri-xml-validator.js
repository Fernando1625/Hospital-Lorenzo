import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateXML } from 'xmllint-wasm';

import { AppError } from '../errors/app.error.js';

const carpetaEsquemas = fileURLToPath(new URL('../../resources/sri/factura/', import.meta.url));

const nombrePrincipal = 'factura_V2.1.0.xsd';

const cargarEsquemas = async (carpeta, prefijo = '') => {
    const archivos = await readdir(carpeta, {
        withFileTypes: true
    });

    const esquemas = [];

    for (const archivo of archivos) {
        const ruta = join(carpeta, archivo.name);

        const nombre = `${prefijo}${archivo.name}`;

        if (archivo.isDirectory()) {
            esquemas.push(...(await cargarEsquemas(ruta, `${nombre}/`)));
        } else if (archivo.isFile() && archivo.name.toLowerCase().endsWith('.xsd')) {
            esquemas.push({
                fileName: nombre,
                contents: await readFile(ruta, 'utf8')
            });
        }
    }

    return esquemas;
};

export const validarXmlFactura = async xml => {
    if (
        typeof xml !== 'string' ||
        !xml.trim() ||
        Buffer.byteLength(xml, 'utf8') > 2000000 ||
        /<!DOCTYPE|<!ENTITY/i.test(xml)
    ) {
        throw new AppError('El documento XML no es valido', 422, 'XML_INVALIDO');
    }

    let esquemas;

    try {
        esquemas = await cargarEsquemas(carpetaEsquemas);
    } catch {
        throw new AppError(
            'Los esquemas oficiales del SRI no estan disponibles',
            503,
            'ESQUEMA_SRI_NO_DISPONIBLE'
        );
    }

    const principal = esquemas.find(esquema => esquema.fileName === nombrePrincipal);

    if (!principal) {
        throw new AppError(
            'No se encontro el esquema principal de factura',
            503,
            'ESQUEMA_SRI_NO_DISPONIBLE'
        );
    }

    let resultado;

    try {
        resultado = await validateXML({
            xml: [
                {
                    fileName: 'factura.xml',
                    contents: xml
                }
            ],

            schema: [principal],

            preload: esquemas.filter(esquema => esquema.fileName !== nombrePrincipal),

            maxMemoryPages: 1024
        });
    } catch {
        throw new AppError(
            'No fue posible ejecutar la validacion tributaria',
            503,
            'VALIDADOR_XML_NO_DISPONIBLE'
        );
    }

    if (!resultado.valid) {
        throw new AppError(
            'El XML no cumple el esquema oficial de factura',
            422,
            'XML_ESQUEMA_INVALIDO'
        );
    }

    return true;
};
