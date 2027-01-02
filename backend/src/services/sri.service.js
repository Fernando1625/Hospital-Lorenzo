import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';

import { exigirConfiguracionSri } from '../config/sri.config.js';

import { generarClaveAcceso } from '../utils/sri-access-key.js';

import { generarXmlFactura, VERSION_XML_FACTURA } from '../utils/sri-invoice-xml.js';

import { validarXmlFactura } from '../utils/sri-xml-validator.js';

import { formaPagoCompatible } from '../utils/sri-payment.js';
import { normalizarCorreoPruebas } from '../utils/sri-mail-authorization.js';
import { registrarAutorizacionCorreoPruebas } from '../repositories/mail.repository.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { bloquearAdministracion } from '../repositories/user.repository.js';

import * as facturacion from '../repositories/billing.repository.js';

import * as sri from '../repositories/sri.repository.js';

import * as tareas from '../repositories/task.repository.js';

const rolesPermitidos = [ROLES.ADMINISTRADOR, ROLES.FACTURACION];

const accesoDenegado = () =>
    new AppError('No tiene permisos para realizar esta operacion', 403, 'ACCESO_DENEGADO');

const facturaNoEncontrada = () =>
    new AppError('Factura no encontrada', 404, 'FACTURA_NO_ENCONTRADA');

const comprobanteNoEncontrado = () =>
    new AppError(
        'La factura no tiene un comprobante electronico',
        404,
        'COMPROBANTE_NO_ENCONTRADO'
    );

const verificarPermisos = async (usuarioId, sesionId, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    if (!usuario || !usuario.estado || !rolesPermitidos.includes(usuario.rol)) {
        throw accesoDenegado();
    }

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!sesion) {
        throw accesoDenegado();
    }
};

const fechaEcuador = valor => {
    const fecha = new Date(valor);

    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Guayaquil',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(fecha);

    const componentes = Object.fromEntries(partes.map(parte => [parte.type, parte.value]));

    return `${componentes.year}-${componentes.month}-${componentes.day}`;
};

const prepararDetalles = async (facturaId, codigos, cliente) => {
    const detalles = await facturacion.listarDetallesFactura(facturaId, cliente);

    const impuestos = await facturacion.listarImpuestosFactura(facturaId, cliente);

    const mapaCodigos = new Map(codigos.map(detalle => [detalle.detalleId, detalle]));

    if (
        detalles.length === 0 ||
        mapaCodigos.size !== detalles.length ||
        detalles.some(detalle => !mapaCodigos.has(detalle.id))
    ) {
        throw new AppError(
            'Debe proporcionar los codigos de todos los detalles de la factura',
            422,
            'DETALLES_TRIBUTARIOS_INVALIDOS'
        );
    }

    const grupos = new Map();

    for (const impuesto of impuestos) {
        const registros = grupos.get(impuesto.detalleFacturaId) ?? [];

        registros.push(impuesto);

        grupos.set(impuesto.detalleFacturaId, registros);
    }

    return detalles.map(detalle => {
        const codigo = mapaCodigos.get(detalle.id);

        return {
            ...detalle,

            codigoPrincipal: codigo.codigoPrincipal,

            codigoAuxiliar: codigo.codigoAuxiliar,

            impuestos: grupos.get(detalle.id) ?? []
        };
    });
};

const verificarPago = async (factura, datos, cliente) => {
    const pago = await facturacion.buscarPagoFactura(factura.id, cliente);

    if ((factura.estado === 'Pagada' && !pago) || (factura.estado === 'Pendiente' && pago)) {
        throw new AppError('El estado financiero es inconsistente', 409, 'ESTADO_FACTURA_INVALIDO');
    }

    if (pago && !formaPagoCompatible(pago.formaPago, datos.formaPagoSri)) {
        throw new AppError(
            'La forma de pago tributaria no coincide con el pago registrado',
            422,
            'FORMA_PAGO_SRI_INCOMPATIBLE'
        );
    }

    if (pago && datos.plazoDias !== 0) {
        throw new AppError(
            'La factura pagada no debe indicar un plazo pendiente',
            422,
            'PLAZO_PAGO_INVALIDO'
        );
    }
};

export const emitirFactura = async (facturaId, datos, usuarioId, sesionId) => {
    const configuracion = exigirConfiguracionSri();

    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, cliente);

        const factura = await facturacion.bloquearFactura(facturaId, cliente);

        if (!factura) {
            throw facturaNoEncontrada();
        }

        if (factura.estado === 'Anulada') {
            throw new AppError('No se puede emitir una factura anulada', 409, 'FACTURA_ANULADA');
        }

        const existente = await sri.buscarComprobantePorFactura(facturaId, cliente);

        if (existente) {
            return {
                creado: false,
                comprobante: existente
            };
        }

        let correoAutorizado = null;

        if (datos.autorizarCorreoPruebas === true) {
            correoAutorizado = normalizarCorreoPruebas(factura.compradorCorreo);

            if (configuracion.SRI_AMBIENTE !== 1 || !correoAutorizado) {
                throw new AppError(
                    'La autorizacion de correo requiere un comprador con un correo valido en pruebas',
                    422,
                    'SMTP_AUTORIZACION_INVALIDA'
                );
            }
        }

        await verificarPago(factura, datos, cliente);

        const detalles = await prepararDetalles(facturaId, datos.detalles, cliente);

        const momento = await facturacion.obtenerMomentoEmision(cliente);

        if (fechaEcuador(factura.fechaEmision) !== momento.fecha) {
            throw new AppError(
                'La factura interna no corresponde a la fecha actual de emision',
                409,
                'FECHA_EMISION_INCOMPATIBLE'
            );
        }

        const emisor = await sri.buscarPuntoEmisionActivo(
            configuracion.SRI_PUNTO_EMISION_ID,
            cliente
        );

        if (!emisor) {
            throw new AppError(
                'El punto de emision no se encuentra configurado o activo',
                409,
                'PUNTO_EMISION_INVALIDO'
            );
        }

        const reserva = await sri.reservarSecuencial(
            emisor.puntoEmisionId,
            '01',
            configuracion.SRI_AMBIENTE,
            cliente
        );

        if (!reserva) {
            throw new AppError(
                'El secuencial no se encuentra configurado o disponible',
                409,
                'SECUENCIAL_NO_DISPONIBLE'
            );
        }

        const claveAcceso = generarClaveAcceso({
            fechaEmision: momento.fecha,
            tipoComprobante: '01',
            ruc: emisor.ruc,
            ambiente: configuracion.SRI_AMBIENTE,
            establecimiento: emisor.establecimiento,
            puntoEmision: emisor.puntoEmision,
            secuencial: reserva.secuencial,
            tipoEmision: 1
        });

        const datosComprobante = {
            puntoEmisionId: emisor.puntoEmisionId,
            facturaId: factura.id,
            notaCreditoId: null,
            tipoComprobante: '01',
            ambiente: configuracion.SRI_AMBIENTE,
            tipoEmision: 1,
            secuencial: reserva.secuencial,
            claveAcceso,
            versionXml: VERSION_XML_FACTURA,
            fechaEmision: momento.fechaEmision,
            fecha: momento.fecha
        };

        const xmlGenerado = generarXmlFactura({
            factura,
            emisor,
            comprobante: datosComprobante,
            detalles,

            pago: {
                formaPagoSri: datos.formaPagoSri,
                plazoDias: datos.plazoDias
            }
        });

        await validarXmlFactura(xmlGenerado);

        const comprobante = await sri.crearComprobante(
            {
                ...datosComprobante,
                xmlGenerado
            },
            cliente
        );

        if (correoAutorizado) {
            await registrarAutorizacionCorreoPruebas(
                {
                    facturaId: factura.id,
                    comprobanteId: comprobante.id,
                    usuarioId,
                    destinatario: correoAutorizado
                },
                cliente
            );
        }

        const tarea = await tareas.encolarTarea(
            'FIRMAR_COMPROBANTE',
            `FIRMAR_COMPROBANTE:${comprobante.id}`,
            {
                comprobanteId: comprobante.id
            },
            5,
            cliente
        );

        if (!tarea) {
            throw new Error('No fue posible registrar la tarea de firma electronica');
        }

        await sri.registrarEvento(
            comprobante.id,
            {
                tipoEvento: 'XML_GENERADO',
                mensaje: 'Documento generado y validado mediante XSD'
            },
            cliente
        );

        if (correoAutorizado) {
            await sri.registrarEvento(
                comprobante.id,
                {
                    tipoEvento: 'CORREO_PRUEBAS_AUTORIZADO',
                    mensaje: 'Autorizacion de envio registrada por el personal de facturacion'
                },
                cliente
            );
        }

        await facturacion.registrarAuditoriaFactura(
            usuarioId,
            factura.id,
            'GENERAR_COMPROBANTE_ELECTRONICO',
            cliente
        );

        return {
            creado: true,
            comprobante
        };
    });
};

export const obtenerComprobanteFactura = async (facturaId, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        const factura = await facturacion.buscarFactura(facturaId, cliente);

        if (!factura) {
            throw facturaNoEncontrada();
        }

        const comprobante = await sri.buscarComprobantePorFactura(facturaId, cliente);

        if (!comprobante) {
            throw comprobanteNoEncontrado();
        }

        await facturacion.registrarAuditoriaFactura(
            usuarioId,
            facturaId,
            'CONSULTAR_COMPROBANTE_ELECTRONICO',
            cliente
        );

        return comprobante;
    });
};

export const obtenerDocumentoFactura = async (facturaId, tipo, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, cliente);

        if (!['xml', 'ride'].includes(tipo)) {
            throw new AppError('Tipo de documento incorrecto', 422, 'DOCUMENTO_INVALIDO');
        }

        const comprobante = await sri.buscarComprobantePorFactura(facturaId, cliente);

        if (!comprobante) {
            throw comprobanteNoEncontrado();
        }

        const documentos = await sri.obtenerDocumentosAutorizados(comprobante.id, cliente);

        const contenido = tipo === 'xml' ? documentos?.xmlAutorizado : documentos?.ridePdf;

        if (!contenido) {
            throw new AppError(
                'El documento autorizado no se encuentra disponible',
                409,
                'DOCUMENTO_NO_DISPONIBLE'
            );
        }

        await facturacion.registrarAuditoriaFactura(
            usuarioId,
            facturaId,
            tipo === 'xml' ? 'DESCARGAR_XML' : 'DESCARGAR_RIDE',
            cliente
        );

        return {
            nombre:
                tipo === 'xml'
                    ? `${comprobante.claveAcceso}.xml`
                    : `${comprobante.claveAcceso}.pdf`,

            tipoContenido: tipo === 'xml' ? 'application/xml' : 'application/pdf',

            contenido
        };
    });
};
