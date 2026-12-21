import { readdir, readFile } from 'node:fs/promises';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateXML } from 'xmllint-wasm';

import { AppError } from '../errors/app.error.js';

const DIRECTORIO = fileURLToPath(new URL('../../resources/sri/nota-credito/', import.meta.url));

const listarEsquemas = async directorio => {
    const entradas = await readdir(directorio, {
        withFileTypes: true
    });

    const archivos = [];

    for (const entrada of entradas) {
        const ruta = join(directorio, entrada.name);

        if (entrada.isDirectory()) {
            archivos.push(...(await listarEsquemas(ruta)));
        } else if (entrada.isFile() && entrada.name.toLowerCase().endsWith('.xsd')) {
            archivos.push(ruta);
        }
    }

    return archivos;
};

export const validarXmlNotaCredito = async xml => {
    if (
        typeof xml !== 'string' ||
        !xml.trim() ||
        Buffer.byteLength(xml, 'utf8') > 320000 ||
        /<!DOCTYPE|<!ENTITY/i.test(xml)
    ) {
        throw new AppError(
            'El XML de la nota de credito es invalido',
            422,
            'NOTA_CREDITO_XML_INVALIDO'
        );
    }

    let resultado;

    try {
        const archivos = await listarEsquemas(DIRECTORIO);

        const rutaPrincipal = archivos.find(
            archivo => basename(archivo).toLowerCase() === 'notacredito_v1.1.0.xsd'
        );

        if (!rutaPrincipal) {
            throw new Error('Esquema principal no disponible');
        }

        const cargar = async ruta => ({
            fileName: relative(DIRECTORIO, ruta).replaceAll('\\', '/'),

            contents: await readFile(ruta, 'utf8')
        });

        resultado = await validateXML({
            xml: [
                {
                    fileName: 'notaCredito.xml',
                    contents: xml
                }
            ],

            schema: [await cargar(rutaPrincipal)],

            preload: await Promise.all(archivos.filter(ruta => ruta !== rutaPrincipal).map(cargar))
        });
    } catch {
        throw new AppError(
            'No se pudo validar el esquema oficial de nota de credito',
            503,
            'NOTA_CREDITO_XSD_NO_DISPONIBLE'
        );
    }

    if (!resultado.valid) {
        throw new AppError(
            'La nota de credito no cumple el esquema XSD del SRI',
            422,
            'NOTA_CREDITO_XSD_INVALIDO'
        );
    }

    return true;
};
