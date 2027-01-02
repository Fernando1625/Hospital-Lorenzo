import { createHash } from 'node:crypto';

import { AppError } from '../errors/app.error.js';
import { ROLES } from '../constants/roles.js';
import { ejecutarTransaccion } from '../database/transaction.js';
import { exigirConfiguracionSri } from '../config/sri.config.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { bloquearAdministracion } from '../repositories/user.repository.js';

import {
    buscarFactura,
    bloquearFactura,
    obtenerMomentoEmision
} from '../repositories/billing.repository.js';

import {
    buscarPuntoEmisionActivo,
    reservarSecuencial,
    bloquearComprobante,
    crearComprobante,
    obtenerDocumentosAutorizados,
    registrarEvento
} from '../repositories/sri.repository.js';

import { encolarTarea } from '../repositories/task.repository.js';

import * as repositorio from '../repositories/credit-note.repository.js';

import { calcularNotaCredito } from '../utils/credit-note-money.js';
import { convertirACentavos } from '../utils/money.js';

import { generarClaveAcceso } from '../utils/sri-access-key.js';

import {
    VERSION_XML_NOTA_CREDITO,
    extraerFacturaOriginal,
    vincularCodigosOriginales,
    generarXmlNotaCredito
} from '../utils/sri-credit-note-xml.js';

import { validarXmlNotaCredito } from '../utils/sri-credit-note-validator.js';

const autorizarOperacion = async (usuarioId, sesionId, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!usuario || !usuario.estado || !sesion) {
        throw new AppError('La sesion no se encuentra activa', 401, 'SESION_INVALIDA');
    }

    if (![ROLES.ADMINISTRADOR, ROLES.FACTURACION].includes(usuario.rol)) {
        throw new AppError(
            'No tiene permisos para gestionar notas de credito',
            403,
            'ACCESO_DENEGADO'
        );
    }
};

const generarHuellaSolicitud = (facturaId, datos) => {
    const detalles = [...datos.detalles]
        .sort((a, b) => a.detalleId - b.detalleId)
        .map(detalle => ({
            detalleId: detalle.detalleId,
            cantidad: detalle.cantidad
        }));

    return createHash('sha256')
        .update(
            JSON.stringify({
                facturaId,
                motivo: datos.motivo,
                detalles
            })
        )
        .digest('hex');
};

const notaPublica = nota => {
    const resultado = { ...nota };

    delete resultado.huellaSolicitud;

    return resultado;
};

export const emitirNotaCredito = async (facturaId, datos, usuarioId, sesionId) =>
    ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await autorizarOperacion(usuarioId, sesionId, cliente);

        const huellaSolicitud = generarHuellaSolicitud(facturaId, datos);

        const existente = await repositorio.buscarNotaCreditoPorClave(
            datos.claveIdempotencia,
            cliente
        );

        if (existente) {
            if (
                existente.facturaId !== facturaId ||
                existente.huellaSolicitud !== huellaSolicitud
            ) {
                throw new AppError(
                    'La clave de idempotencia pertenece a otra solicitud',
                    409,
                    'IDEMPOTENCIA_CONFLICTO'
                );
            }

            return {
                creada: false,
                notaCredito: notaPublica(existente)
            };
        }

        const configuracion = exigirConfiguracionSri();

        const factura = await bloquearFactura(facturaId, cliente);

        if (!factura) {
            throw new AppError('La factura no existe', 404, 'FACTURA_NO_ENCONTRADA');
        }

        if (factura.estado === 'Anulada' || !factura.comprobanteId) {
            throw new AppError(
                'La factura no permite emitir notas de credito',
                409,
                'FACTURA_NO_ACREDITABLE'
            );
        }

        const comprobanteOriginal = await bloquearComprobante(factura.comprobanteId, cliente);

        if (
            !comprobanteOriginal ||
            comprobanteOriginal.estadoTributario !== 'AUTORIZADO' ||
            comprobanteOriginal.tipoComprobante !== '01' ||
            comprobanteOriginal.facturaId !== facturaId ||
            comprobanteOriginal.ambiente !== configuracion.SRI_AMBIENTE
        ) {
            throw new AppError(
                'La factura debe contar con un comprobante autorizado',
                409,
                'FACTURA_NO_AUTORIZADA'
            );
        }

        const original = extraerFacturaOriginal(comprobanteOriginal);

        if (comprobanteOriginal.puntoEmisionId !== configuracion.SRI_PUNTO_EMISION_ID) {
            throw new AppError(
                'El punto de emision debe coincidir con el original',
                409,
                'PUNTO_EMISION_NO_COINCIDE'
            );
        }

        const emisor = await buscarPuntoEmisionActivo(configuracion.SRI_PUNTO_EMISION_ID, cliente);

        const serie = await repositorio.buscarSerieNotaCredito(
            configuracion.SRI_PUNTO_EMISION_ID,
            cliente
        );

        if (
            !emisor ||
            !serie ||
            emisor.ruc !== original.ruc ||
            serie.establecimiento !== original.establecimiento ||
            serie.puntoEmision !== original.puntoEmision
        ) {
            throw new AppError(
                'La configuracion del emisor no coincide con la factura original',
                409,
                'EMISOR_NO_COINCIDE'
            );
        }

        const detallesOriginales = await repositorio.listarDetallesOriginalesParaCredito(
            facturaId,
            cliente
        );

        const impuestosOriginales = await repositorio.listarImpuestosOriginalesParaCredito(
            facturaId,
            cliente
        );

        const calculo = calcularNotaCredito(
            datos.detalles,
            detallesOriginales,
            impuestosOriginales
        );

        const detalles = vincularCodigosOriginales(calculo.detalles, detallesOriginales, original);

        const momento = await obtenerMomentoEmision(cliente);

        const reserva = await reservarSecuencial(
            configuracion.SRI_PUNTO_EMISION_ID,
            '04',
            configuracion.SRI_AMBIENTE,
            cliente
        );

        const secuencial = Number(
            typeof reserva === 'object' && reserva !== null
                ? (reserva.secuencial ?? reserva.ultimoSecuencial)
                : reserva
        );

        if (!Number.isInteger(secuencial) || secuencial < 1 || secuencial > 999999999) {
            throw new AppError(
                'No existe un secuencial disponible para notas de credito',
                409,
                'SECUENCIAL_NO_DISPONIBLE'
            );
        }

        const claveAcceso = generarClaveAcceso({
            fechaEmision: momento.fecha,
            tipoComprobante: '04',
            ruc: emisor.ruc,
            ambiente: configuracion.SRI_AMBIENTE,
            establecimiento: serie.establecimiento,
            puntoEmision: serie.puntoEmision,
            secuencial,
            tipoEmision: 1
        });

        const nota = await repositorio.crearNotaCredito(
            {
                facturaId,
                motivo: datos.motivo,
                fechaEmision: momento.fechaEmision,
                subtotal: calculo.subtotal,
                impuestos: calculo.impuestos,
                total: calculo.total,
                descuento: calculo.descuento,
                claveIdempotencia: datos.claveIdempotencia,
                huellaSolicitud
            },
            cliente
        );

        for (const detalle of detalles) {
            const registrado = await repositorio.crearDetalleNotaCredito(
                {
                    notaCreditoId: nota.id,
                    facturaId,
                    detalleFacturaId: detalle.detalleFacturaId,
                    descripcion: detalle.descripcion,
                    cantidad: detalle.cantidad,
                    precioUnitario: detalle.precioUnitario,
                    descuento: detalle.descuento
                },
                cliente
            );

            if (
                convertirACentavos(registrado.subtotal) !== convertirACentavos(detalle.subtotal) ||
                convertirACentavos(registrado.descuento) !== convertirACentavos(detalle.descuento)
            ) {
                throw new Error('Los importes de la nota de credito no coinciden con PostgreSQL');
            }

            for (const impuesto of detalle.impuestos) {
                await repositorio.crearImpuestoDetalleNotaCredito(
                    {
                        detalleNotaCreditoId: registrado.id,
                        ...impuesto
                    },
                    cliente
                );
            }
        }

        const xmlGenerado = generarXmlNotaCredito({
            nota,
            emisor,
            original,

            comprobante: {
                fecha: momento.fecha,
                ambiente: configuracion.SRI_AMBIENTE,
                claveAcceso,
                secuencial
            },

            detalles
        });

        await validarXmlNotaCredito(xmlGenerado);

        const comprobante = await crearComprobante(
            {
                puntoEmisionId: configuracion.SRI_PUNTO_EMISION_ID,

                facturaId: null,
                notaCreditoId: nota.id,
                tipoComprobante: '04',
                ambiente: configuracion.SRI_AMBIENTE,
                tipoEmision: 1,
                secuencial,
                claveAcceso,
                versionXml: VERSION_XML_NOTA_CREDITO,
                fechaEmision: momento.fechaEmision,
                xmlGenerado
            },
            cliente
        );

        await encolarTarea(
            'FIRMAR_COMPROBANTE',
            `FIRMAR_COMPROBANTE:${comprobante.id}`,
            {
                comprobanteId: comprobante.id
            },
            5,
            cliente
        );

        await registrarEvento(
            comprobante.id,
            {
                tipoEvento: 'NOTA_CREDITO_GENERADA',
                mensaje: 'Nota de credito generada y programada para su firma'
            },
            cliente
        );

        await repositorio.registrarAuditoriaNotaCredito(
            usuarioId,
            nota.id,
            'EMITIR_NOTA_CREDITO',
            cliente
        );

        const resultado = await repositorio.buscarNotaCredito(nota.id, cliente);

        return {
            creada: true,
            notaCredito: notaPublica(resultado)
        };
    });

export const listarNotasCredito = async (facturaId, usuarioId, sesionId) =>
    ejecutarTransaccion(async cliente => {
        await autorizarOperacion(usuarioId, sesionId, cliente);

        const factura = await buscarFactura(facturaId, cliente);

        if (!factura) {
            throw new AppError('La factura no existe', 404, 'FACTURA_NO_ENCONTRADA');
        }

        const notas = await repositorio.listarNotasCreditoFactura(facturaId, cliente);

        return notas.map(notaPublica);
    });

export const obtenerNotaCredito = async (id, usuarioId, sesionId) =>
    ejecutarTransaccion(async cliente => {
        await autorizarOperacion(usuarioId, sesionId, cliente);

        const nota = await repositorio.buscarNotaCredito(id, cliente);

        if (!nota) {
            throw new AppError('La nota de credito no existe', 404, 'NOTA_CREDITO_NO_ENCONTRADA');
        }

        const detalles = await repositorio.listarDetallesNotaCredito(id, cliente);

        const impuestos = await repositorio.listarImpuestosNotaCredito(id, cliente);

        return {
            ...notaPublica(nota),
            detalles: detalles.map(detalle => ({
                ...detalle,
                impuestos: impuestos.filter(
                    impuesto => impuesto.detalleNotaCreditoId === detalle.id
                )
            }))
        };
    });

export const obtenerDocumentoNotaCredito = async (id, tipo, usuarioId, sesionId) =>
    ejecutarTransaccion(async cliente => {
        await autorizarOperacion(usuarioId, sesionId, cliente);

        const nota = await repositorio.buscarNotaCredito(id, cliente);

        if (!nota) {
            throw new AppError('La nota de credito no existe', 404, 'NOTA_CREDITO_NO_ENCONTRADA');
        }

        if (!nota.comprobanteId || nota.estadoTributario !== 'AUTORIZADO') {
            throw new AppError(
                'La nota de credito aun no esta autorizada',
                409,
                'NOTA_CREDITO_NO_AUTORIZADA'
            );
        }

        const documentos = await obtenerDocumentosAutorizados(nota.comprobanteId, cliente);

        const contenido = tipo === 'xml' ? documentos?.xmlAutorizado : documentos?.ridePdf;

        if (!['xml', 'ride'].includes(tipo) || !contenido) {
            throw new AppError(
                'El documento solicitado no esta disponible',
                404,
                'DOCUMENTO_NO_DISPONIBLE'
            );
        }

        await repositorio.registrarAuditoriaNotaCredito(
            usuarioId,
            id,
            tipo === 'xml' ? 'DESCARGAR_XML_NOTA_CREDITO' : 'DESCARGAR_RIDE_NOTA_CREDITO',
            cliente
        );

        return {
            nombre: `${nota.claveAcceso}.${tipo === 'xml' ? 'xml' : 'pdf'}`,

            tipoContenido: tipo === 'xml' ? 'application/xml' : 'application/pdf',

            contenido
        };
    });
