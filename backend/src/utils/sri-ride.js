import { PDFDocument } from 'pdfkit';
import bwipjs from 'bwip-js';
import { DOMParser } from '@xmldom/xmldom';

import { AppError } from '../errors/app.error.js';

const MARGEN = 36;
const COLOR_PRINCIPAL = '#173B50';
const COLOR_SECUNDARIO = '#F1F5F8';

const FORMAS_PAGO = {
    '01': 'Sin utilizacion del sistema financiero',
    16: 'Tarjeta de debito',
    19: 'Tarjeta de credito',
    20: 'Otros con utilizacion del sistema financiero'
};

const errorRide = () =>
    new AppError(
        'El comprobante no contiene informacion valida para generar el RIDE',
        422,
        'RIDE_COMPROBANTE_INVALIDO'
    );

const analizarXml = xml => {
    if (
        typeof xml !== 'string' ||
        !xml.trim() ||
        Buffer.byteLength(xml, 'utf8') > 4 * 1024 * 1024 ||
        /<!DOCTYPE|<!ENTITY/i.test(xml)
    ) {
        throw errorRide();
    }

    try {
        return new DOMParser({
            onError: () => {
                throw new Error('XML invalido');
            }
        }).parseFromString(xml, 'application/xml');
    } catch {
        throw errorRide();
    }
};

const hijos = (nodo, nombre) =>
    Array.from(nodo?.childNodes ?? []).filter(
        elemento => elemento.nodeType === 1 && elemento.localName === nombre
    );

const hijo = (nodo, nombre) => hijos(nodo, nombre)[0] ?? null;

const valor = (nodo, nombre) => hijo(nodo, nombre)?.textContent.trim() ?? '';

const obligatorio = (nodo, nombre) => {
    const contenido = valor(nodo, nombre);

    if (!contenido) {
        throw errorRide();
    }

    return contenido;
};

const dinero = cantidad => (cantidad ? `$ ${cantidad}` : '-');

const formatearFecha = fecha => {
    const momento = new Date(fecha);

    if (Number.isNaN(momento.getTime())) {
        throw errorRide();
    }

    return new Intl.DateTimeFormat('es-EC', {
        dateStyle: 'short',
        timeStyle: 'medium',
        timeZone: 'America/Guayaquil',
        hour12: false
    }).format(momento);
};

const obtenerDatos = comprobante => {
    if (comprobante.estadoTributario !== 'AUTORIZADO' || !comprobante.xmlAutorizado) {
        throw errorRide();
    }

    const autorizacion = analizarXml(comprobante.xmlAutorizado).documentElement;

    const numeroAutorizacion = obligatorio(autorizacion, 'numeroAutorizacion');

    if (
        autorizacion.localName !== 'autorizacion' ||
        !['AUTORIZADO', 'AUT'].includes(valor(autorizacion, 'estado')) ||
        numeroAutorizacion !== comprobante.claveAcceso ||
        !/^\d{49}$/.test(numeroAutorizacion) ||
        valor(autorizacion, 'ambiente') !== 'PRUEBAS'
    ) {
        throw errorRide();
    }

    const xml = obligatorio(autorizacion, 'comprobante');
    const raiz = analizarXml(xml).documentElement;

    const esFactura = raiz.localName === 'factura';
    const esNotaCredito = raiz.localName === 'notaCredito';

    if (!esFactura && !esNotaCredito) {
        throw errorRide();
    }

    const tributaria = hijo(raiz, 'infoTributaria');

    const informacion = hijo(raiz, esFactura ? 'infoFactura' : 'infoNotaCredito');

    const detalles = hijos(hijo(raiz, 'detalles'), 'detalle');

    if (
        !tributaria ||
        !informacion ||
        detalles.length === 0 ||
        obligatorio(tributaria, 'claveAcceso') !== numeroAutorizacion ||
        valor(tributaria, 'ambiente') !== '1'
    ) {
        throw errorRide();
    }

    return {
        raiz,
        esFactura,
        tributaria,
        informacion,
        detalles,
        numeroAutorizacion,
        claveAcceso: numeroAutorizacion,

        numeroComprobante: [
            obligatorio(tributaria, 'estab'),
            obligatorio(tributaria, 'ptoEmi'),
            obligatorio(tributaria, 'secuencial')
        ].join('-'),

        fechaAutorizacion: formatearFecha(obligatorio(autorizacion, 'fechaAutorizacion')),

        titulo: esFactura ? 'FACTURA' : 'NOTA DE CRÉDITO'
    };
};

const renderizarRide = (doc, datos, codigoBarras) => {
    const {
        raiz,
        esFactura,
        tributaria,
        informacion,
        detalles,
        numeroAutorizacion,
        claveAcceso,
        numeroComprobante,
        fechaAutorizacion,
        titulo
    } = datos;

    const ancho = doc.page.width - MARGEN * 2;
    let y = MARGEN;

    const nuevaPagina = () => {
        doc.addPage();

        doc.font('Helvetica-Bold')
            .fontSize(11)
            .fillColor(COLOR_PRINCIPAL)
            .text(`${titulo} ${numeroComprobante}`, MARGEN, MARGEN);

        y = MARGEN + 28;
    };

    const asegurarEspacio = altura => {
        if (y + altura > doc.page.height - 48) {
            nuevaPagina();
        }

        if (y + altura > doc.page.height - 48) {
            throw errorRide();
        }
    };

    const escribir = (
        texto,
        { tamano = 9, negrita = false, color = '#24313A', align = 'left' } = {}
    ) => {
        doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(tamano)
            .fillColor(color);

        const altura = doc.heightOfString(texto, {
            width: ancho,
            align
        });

        asegurarEspacio(altura + 5);

        doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(tamano)
            .fillColor(color)
            .text(texto, MARGEN, y, {
                width: ancho,
                align
            });

        y += altura + 5;
    };

    const campo = (etiqueta, contenido) => {
        if (contenido) {
            escribir(`${etiqueta}: ${contenido}`);
        }
    };

    const seccion = texto => {
        asegurarEspacio(42);

        doc.rect(MARGEN, y, ancho, 23).fill(COLOR_PRINCIPAL);

        doc.font('Helvetica-Bold')
            .fontSize(10)
            .fillColor('#FFFFFF')
            .text(texto, MARGEN + 8, y + 6);

        y += 30;
    };

    const tabla = (encabezados, filas, proporciones) => {
        const anchos = proporciones.map(proporcion => ancho * proporcion);

        const calcularAltura = (celdas, encabezado) => {
            doc.font(encabezado ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);

            return Math.max(
                24,
                ...celdas.map(
                    (celda, indice) =>
                        doc.heightOfString(String(celda), {
                            width: anchos[indice] - 10
                        }) + 12
                )
            );
        };

        const dibujarFila = (celdas, encabezado = false) => {
            const altura = calcularAltura(celdas, encabezado);

            let x = MARGEN;

            celdas.forEach((celda, indice) => {
                const anchoCelda = anchos[indice];

                doc.rect(x, y, anchoCelda, altura).fillAndStroke(
                    encabezado ? COLOR_SECUNDARIO : '#FFFFFF',
                    '#CBD5DF'
                );

                doc.font(encabezado ? 'Helvetica-Bold' : 'Helvetica')
                    .fontSize(8)
                    .fillColor('#24313A')
                    .text(String(celda), x + 5, y + 6, {
                        width: anchoCelda - 10
                    });

                x += anchoCelda;
            });

            y += altura;
        };

        const alturaEncabezado = calcularAltura(encabezados, true);

        const alturaPrimeraFila = filas.length ? calcularAltura(filas[0], false) : 0;

        asegurarEspacio(alturaEncabezado + alturaPrimeraFila);

        dibujarFila(encabezados, true);

        for (const fila of filas) {
            const altura = calcularAltura(fila, false);

            if (y + altura > doc.page.height - 48) {
                nuevaPagina();

                asegurarEspacio(alturaEncabezado + altura);
                dibujarFila(encabezados, true);
            }

            dibujarFila(fila);
        }

        y += 14;
    };

    escribir(obligatorio(tributaria, 'razonSocial'), {
        tamano: 17,
        negrita: true,
        color: COLOR_PRINCIPAL
    });

    campo('Nombre comercial', valor(tributaria, 'nombreComercial'));

    campo('RUC', obligatorio(tributaria, 'ruc'));

    campo('Dirección matriz', obligatorio(tributaria, 'dirMatriz'));

    campo('Dirección establecimiento', valor(informacion, 'dirEstablecimiento'));

    campo('Obligado a llevar contabilidad', valor(informacion, 'obligadoContabilidad'));

    campo('Contribuyente especial', valor(informacion, 'contribuyenteEspecial'));

    campo('Agente de retención', valor(tributaria, 'agenteRetencion'));

    campo('Régimen', valor(tributaria, 'contribuyenteRimpe'));

    y += 10;

    escribir(`${titulo} N.º ${numeroComprobante}`, {
        tamano: 16,
        negrita: true,
        color: COLOR_PRINCIPAL
    });

    campo('Número de autorización', numeroAutorizacion);
    campo('Fecha y hora de autorización', fechaAutorizacion);
    campo('Ambiente', 'PRUEBAS');
    campo('Emisión', 'NORMAL');

    escribir('DOCUMENTO DE PRUEBAS SIN VALIDEZ TRIBUTARIA', {
        tamano: 10,
        negrita: true,
        color: '#A13B30'
    });

    escribir('CLAVE DE ACCESO', {
        negrita: true,
        align: 'center'
    });

    asegurarEspacio(85);

    doc.image(codigoBarras, MARGEN, y, {
        fit: [ancho, 55],
        align: 'center'
    });

    y += 60;

    escribir(claveAcceso, {
        tamano: 9,
        align: 'center'
    });

    y += 10;

    seccion('DATOS DEL COMPRADOR');

    campo('Razón social / Nombres y apellidos', obligatorio(informacion, 'razonSocialComprador'));

    campo('Identificación', obligatorio(informacion, 'identificacionComprador'));

    campo('Dirección', valor(informacion, 'direccionComprador'));

    campo('Fecha de emisión', obligatorio(informacion, 'fechaEmision'));

    if (!esFactura) {
        campo('Comprobante modificado', obligatorio(informacion, 'numDocModificado'));

        campo(
            'Fecha del comprobante original',
            obligatorio(informacion, 'fechaEmisionDocSustento')
        );

        campo('Motivo', obligatorio(informacion, 'motivo'));
    }

    y += 10;

    seccion('DETALLES DEL COMPROBANTE');

    tabla(
        ['Código', 'Descripción', 'Cant.', 'Precio unit.', 'Descuento', 'Subtotal'],
        detalles.map(detalle => [
            valor(detalle, 'codigoPrincipal') || valor(detalle, 'codigoInterno'),
            obligatorio(detalle, 'descripcion'),
            obligatorio(detalle, 'cantidad'),
            dinero(obligatorio(detalle, 'precioUnitario')),
            dinero(valor(detalle, 'descuento') || '0.00'),
            dinero(obligatorio(detalle, 'precioTotalSinImpuesto'))
        ]),
        [0.12, 0.36, 0.08, 0.15, 0.13, 0.16]
    );

    const impuestos = hijos(hijo(informacion, 'totalConImpuestos'), 'totalImpuesto');

    const impuestosDetalle = detalles.flatMap(detalle =>
        hijos(hijo(detalle, 'impuestos'), 'impuesto')
    );

    if (impuestos.length) {
        seccion('DESGLOSE DE IMPUESTOS');

        tabla(
            ['Impuesto', 'Tarifa', 'Base imponible', 'Valor'],
            impuestos.map(impuesto => {
                const codigo = obligatorio(impuesto, 'codigo');

                const porcentaje = obligatorio(impuesto, 'codigoPorcentaje');

                const detalleImpuesto = impuestosDetalle.find(
                    elemento =>
                        valor(elemento, 'codigo') === codigo &&
                        valor(elemento, 'codigoPorcentaje') === porcentaje
                );

                const tarifa = valor(detalleImpuesto, 'tarifa');

                return [
                    codigo === '2' ? 'IVA' : `Código ${codigo}`,
                    tarifa ? `${tarifa}%` : `Código ${porcentaje}`,
                    dinero(obligatorio(impuesto, 'baseImponible')),
                    dinero(obligatorio(impuesto, 'valor'))
                ];
            }),
            [0.25, 0.2, 0.3, 0.25]
        );
    }

    seccion('VALORES TOTALES');

    campo('Subtotal sin impuestos', dinero(obligatorio(informacion, 'totalSinImpuestos')));

    if (esFactura) {
        campo('Total descuento', dinero(obligatorio(informacion, 'totalDescuento')));

        campo('Propina', dinero(valor(informacion, 'propina') || '0.00'));
    }

    impuestos.forEach(impuesto => {
        campo(
            `Impuesto código ${valor(impuesto, 'codigoPorcentaje')}`,
            dinero(obligatorio(impuesto, 'valor'))
        );
    });

    const total = obligatorio(informacion, esFactura ? 'importeTotal' : 'valorModificacion');

    escribir(`VALOR TOTAL: ${dinero(total)}`, {
        tamano: 14,
        negrita: true,
        color: COLOR_PRINCIPAL,
        align: 'right'
    });

    const pagos = hijos(hijo(informacion, 'pagos'), 'pago');

    if (pagos.length) {
        y += 12;

        seccion('FORMAS DE PAGO');

        tabla(
            ['Forma de pago', 'Total', 'Plazo', 'Unidad'],
            pagos.map(pago => [
                FORMAS_PAGO[valor(pago, 'formaPago')] || valor(pago, 'formaPago'),
                dinero(obligatorio(pago, 'total')),
                valor(pago, 'plazo') || '-',
                valor(pago, 'unidadTiempo') || '-'
            ]),
            [0.5, 0.2, 0.15, 0.15]
        );
    }

    const adicionales = hijos(hijo(raiz, 'infoAdicional'), 'campoAdicional');

    if (adicionales.length) {
        seccion('INFORMACIÓN ADICIONAL');

        for (const adicional of adicionales) {
            campo(adicional.getAttribute('nombre'), adicional.textContent.trim());
        }
    }

    const paginas = doc.bufferedPageRange();

    for (let pagina = paginas.start; pagina < paginas.start + paginas.count; pagina++) {
        doc.switchToPage(pagina);

        doc.page.margins.bottom = 0;

        doc.font('Helvetica')
            .fontSize(8)
            .fillColor('#657582')
            .text(
                `Hospital-Lorenzo | Página ${pagina + 1} de ${paginas.count}`,
                MARGEN,
                doc.page.height - 25,
                {
                    width: ancho,
                    align: 'center',
                    lineBreak: false
                }
            );
    }
};

export const generarRidePdf = async comprobante => {
    const datos = obtenerDatos(comprobante);

    try {
        const codigoBarras = await bwipjs.toBuffer({
            bcid: 'code128',
            text: datos.claveAcceso,
            scale: 3,
            height: 12,
            paddingwidth: 10,
            includetext: false
        });

        return await new Promise((resolve, reject) => {
            const doc = new PDFDocument({
                size: 'A4',
                margin: MARGEN,
                bufferPages: true,
                info: {
                    Title: `${datos.titulo} ${datos.numeroComprobante}`,
                    Author: 'Hospital-Lorenzo',
                    Subject: 'Representacion impresa del comprobante electronico'
                }
            });

            const fragmentos = [];

            doc.on('data', fragmento => {
                fragmentos.push(fragmento);
            });

            doc.on('end', () => {
                resolve(Buffer.concat(fragmentos));
            });

            doc.on('error', reject);

            try {
                renderizarRide(doc, datos, codigoBarras);

                doc.end();
            } catch (error) {
                doc.destroy();
                reject(error);
            }
        });
    } catch {
        throw new AppError('No se pudo generar el documento RIDE', 500, 'RIDE_GENERACION_FALLIDA');
    }
};
