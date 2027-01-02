import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';
import { exigirConfiguracionSri } from '../config/sri.config.js';
import { generarRidePdf } from '../utils/sri-ride.js';

import {
    bloquearComprobante,
    guardarXmlFirmado,
    marcarComprobanteEnviado,
    marcarComprobanteEnProcesamiento,
    guardarAutorizacion,
    marcarComprobanteRechazado,
    registrarEvento,
    guardarRide,
    obtenerDocumentosAutorizados
} from '../repositories/sri.repository.js';

import {
    encolarTarea,
    encolarTareaDiferida,
    bloquearTareaActiva,
    completarTarea,
    reprogramarTarea,
    fallarTarea
} from '../repositories/task.repository.js';

import { exigirConfiguracionCorreo } from '../config/mail.config.js';
import { resolverDestinatarioAutorizadoPruebas } from '../utils/sri-mail-authorization.js';

import {
    buscarEnvioCorreo,
    crearEnvioCorreo,
    iniciarEnvioCorreo,
    actualizarResultadoCorreo,
    buscarCompradorCorreoComprobante,
    cancelarEnvioCorreoSinAutorizacion
} from '../repositories/mail.repository.js';

import { enviarCorreoComprobante, generarIdentificadorMensaje } from '../utils/mail.js';

import { firmarComprobanteXml } from '../utils/sri-signature.js';

import { enviarComprobanteSri, consultarAutorizacionSri } from '../utils/sri-soap.js';

const ESTADOS_TERMINALES = ['AUTORIZADO', 'RECHAZADO', 'ANULADO'];

const TIPOS_COMPATIBLES = [
    'FIRMAR_COMPROBANTE',
    'ENVIAR_SRI',
    'CONSULTAR_AUTORIZACION',
    'GENERAR_RIDE',
    'ENVIAR_CORREO'
];

const MAX_INTENTOS_AUTORIZACION = 100;
const ESPERA_INICIAL_AUTORIZACION = 150;

const calcularEspera = intentos => Math.min(900, 30 * 2 ** Math.min(Math.max(intentos - 1, 0), 5));

const errorEstado = () =>
    new AppError(
        'El estado del comprobante no permite ejecutar la tarea',
        409,
        'SRI_ESTADO_INCOMPATIBLE'
    );

const exigirCambio = resultado => {
    if (!resultado) {
        throw errorEstado();
    }

    return resultado;
};

const finalizarTarea = async (tarea, cliente) => {
    exigirCambio(await completarTarea(tarea.id, tarea.tokenBloqueo, cliente));
};

const conComprobanteBloqueado = async (tarea, operacion) =>
    ejecutarTransaccion(async cliente => {
        const tareaActiva = await bloquearTareaActiva(tarea.id, tarea.tokenBloqueo, cliente);

        if (!tareaActiva) {
            return null;
        }

        const comprobante = await bloquearComprobante(tarea.datos.comprobanteId, cliente);

        if (!comprobante) {
            throw new AppError(
                'El comprobante electronico no existe',
                404,
                'COMPROBANTE_NO_ENCONTRADO'
            );
        }

        if (comprobante.ambiente !== 1) {
            throw new AppError(
                'El ambiente del comprobante no esta permitido',
                409,
                'SRI_AMBIENTE_NO_PERMITIDO'
            );
        }

        return operacion(comprobante, cliente);
    });

const registrarMensajesSri = async (comprobanteId, tipoEvento, mensajes, cliente) => {
    for (const mensaje of mensajes ?? []) {
        await registrarEvento(
            comprobanteId,
            {
                tipoEvento,
                codigoRespuesta: mensaje.identificador || null,
                mensaje: mensaje.mensaje || null,
                informacionAdicional: mensaje.informacionAdicional || null
            },
            cliente
        );
    }
};

const programarEnvio = async (comprobanteId, cliente) =>
    encolarTarea('ENVIAR_SRI', `ENVIAR_SRI:${comprobanteId}`, { comprobanteId }, 5, cliente);

const programarAutorizacion = async (comprobanteId, cliente) =>
    encolarTareaDiferida(
        'CONSULTAR_AUTORIZACION',
        `CONSULTAR_AUTORIZACION:${comprobanteId}`,
        { comprobanteId },
        MAX_INTENTOS_AUTORIZACION,
        ESPERA_INICIAL_AUTORIZACION,
        cliente
    );

const procesarFirma = async tarea => {
    const comprobante = await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (actual.estadoTributario === 'FIRMADO') {
            await programarEnvio(actual.id, cliente);
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (
            ESTADOS_TERMINALES.includes(actual.estadoTributario) ||
            ['ENVIADO', 'EN_PROCESAMIENTO'].includes(actual.estadoTributario)
        ) {
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (actual.estadoTributario !== 'GENERADO' || !actual.xmlGenerado) {
            throw errorEstado();
        }

        return actual;
    });

    if (!comprobante) {
        return;
    }

    const xmlFirmado = await firmarComprobanteXml(comprobante.xmlGenerado);

    await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (
            actual.estadoTributario !== 'GENERADO' ||
            actual.xmlGenerado !== comprobante.xmlGenerado
        ) {
            throw errorEstado();
        }

        exigirCambio(await guardarXmlFirmado(actual.id, xmlFirmado, cliente));

        await registrarEvento(
            actual.id,
            {
                tipoEvento: 'XML_FIRMADO',
                mensaje: 'Comprobante firmado electronicamente'
            },
            cliente
        );

        await programarEnvio(actual.id, cliente);
        await finalizarTarea(tarea, cliente);
    });
};

const procesarEnvio = async tarea => {
    const comprobante = await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (ESTADOS_TERMINALES.includes(actual.estadoTributario)) {
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (['ENVIADO', 'EN_PROCESAMIENTO'].includes(actual.estadoTributario)) {
            await programarAutorizacion(actual.id, cliente);
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (actual.estadoTributario !== 'FIRMADO' || !actual.xmlFirmado) {
            throw errorEstado();
        }

        exigirCambio(await marcarComprobanteEnProcesamiento(actual.id, cliente));

        await registrarEvento(
            actual.id,
            {
                tipoEvento: 'ENVIO_INICIADO',
                mensaje: 'Inicio del envio del comprobante al SRI'
            },
            cliente
        );

        await programarAutorizacion(actual.id, cliente);

        return actual;
    });

    if (!comprobante) {
        return;
    }

    let respuesta;

    try {
        respuesta = await enviarComprobanteSri(comprobante.xmlFirmado, comprobante.claveAcceso);
    } catch {
        await conComprobanteBloqueado(tarea, async (actual, cliente) => {
            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'ENVIO_NO_CONFIRMADO',
                    mensaje: 'No se obtuvo confirmacion de recepcion. Se consultara la autorizacion'
                },
                cliente
            );

            await finalizarTarea(tarea, cliente);
        });

        return;
    }

    await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (ESTADOS_TERMINALES.includes(actual.estadoTributario)) {
            await finalizarTarea(tarea, cliente);

            return;
        }

        await registrarMensajesSri(actual.id, 'RESPUESTA_RECEPCION', respuesta.mensajes, cliente);

        if (respuesta.estado === 'RECIBIDA') {
            exigirCambio(await marcarComprobanteEnviado(actual.id, cliente));

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'SRI_RECIBIDA',
                    mensaje: 'El SRI recibio el comprobante'
                },
                cliente
            );
        } else if (
            respuesta.requiereConsulta ||
            respuesta.errorTemporal ||
            respuesta.mensajes.length === 0
        ) {
            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'SRI_PENDIENTE_CONSULTA',
                    mensaje: 'Se verificara el estado del comprobante antes de cualquier reenvio'
                },
                cliente
            );
        } else {
            exigirCambio(await marcarComprobanteRechazado(actual.id, cliente));

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'SRI_DEVUELTA',
                    mensaje: 'El SRI devolvio el comprobante'
                },
                cliente
            );
        }

        await finalizarTarea(tarea, cliente);
    });
};

const procesarAutorizacion = async tarea => {
    const comprobante = await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (ESTADOS_TERMINALES.includes(actual.estadoTributario)) {
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (
            !['ENVIADO', 'EN_PROCESAMIENTO'].includes(actual.estadoTributario) ||
            !actual.xmlFirmado
        ) {
            throw errorEstado();
        }

        return actual;
    });

    if (!comprobante) {
        return;
    }

    const respuesta = await consultarAutorizacionSri(
        comprobante.claveAcceso,
        comprobante.xmlFirmado
    );

    await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (ESTADOS_TERMINALES.includes(actual.estadoTributario)) {
            await finalizarTarea(tarea, cliente);

            return;
        }

        if (
            actual.xmlFirmado !== comprobante.xmlFirmado ||
            actual.claveAcceso !== comprobante.claveAcceso
        ) {
            throw errorEstado();
        }

        await registrarMensajesSri(
            actual.id,
            'RESPUESTA_AUTORIZACION',
            respuesta.mensajes,
            cliente
        );

        if (respuesta.estado === 'AUTORIZADO') {
            exigirCambio(
                await guardarAutorizacion(
                    actual.id,
                    {
                        numeroAutorizacion: respuesta.numeroAutorizacion,
                        fechaAutorizacion: respuesta.fechaAutorizacion,
                        xmlAutorizado: respuesta.xmlAutorizado
                    },
                    cliente
                )
            );

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'SRI_AUTORIZADO',
                    mensaje: 'Comprobante autorizado por el SRI'
                },
                cliente
            );

            await encolarTarea(
                'GENERAR_RIDE',
                `GENERAR_RIDE:${actual.id}`,
                { comprobanteId: actual.id },
                5,
                cliente
            );

            await finalizarTarea(tarea, cliente);

            return;
        }

        if (respuesta.estado === 'NO_AUTORIZADO') {
            exigirCambio(await marcarComprobanteRechazado(actual.id, cliente));

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'SRI_NO_AUTORIZADO',
                    mensaje: 'El comprobante no fue autorizado'
                },
                cliente
            );

            await finalizarTarea(tarea, cliente);

            return;
        }

        if (!['SIN_RESULTADO', 'EN_PROCESAMIENTO'].includes(respuesta.estado)) {
            throw errorEstado();
        }

        if (actual.estadoTributario !== 'EN_PROCESAMIENTO') {
            exigirCambio(await marcarComprobanteEnProcesamiento(actual.id, cliente));
        }

        await registrarEvento(
            actual.id,
            {
                tipoEvento: 'AUTORIZACION_PENDIENTE',
                mensaje: 'El SRI aun no confirma una respuesta definitiva'
            },
            cliente
        );

        exigirCambio(
            await reprogramarTarea(
                tarea.id,
                tarea.tokenBloqueo,
                calcularEspera(tarea.intentos),
                'Autorizacion pendiente',
                cliente
            )
        );
    });
};

const procesarRide = async tarea => {
    const comprobante = await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (actual.estadoTributario !== 'AUTORIZADO') {
            throw errorEstado();
        }

        if (actual.rideDisponible) {
            await encolarTarea(
                'ENVIAR_CORREO',
                `ENVIAR_CORREO:${actual.id}`,
                { comprobanteId: actual.id },
                5,
                cliente
            );

            await finalizarTarea(tarea, cliente);

            return null;
        }

        return actual;
    });

    if (!comprobante) {
        return;
    }

    const pdf = await generarRidePdf(comprobante);

    await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (
            actual.estadoTributario !== 'AUTORIZADO' ||
            actual.xmlAutorizado !== comprobante.xmlAutorizado
        ) {
            throw errorEstado();
        }

        if (!actual.rideDisponible) {
            exigirCambio(await guardarRide(actual.id, pdf, cliente));

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'RIDE_GENERADO',
                    mensaje: 'Documento RIDE generado en formato PDF'
                },
                cliente
            );
        }

        await encolarTarea(
            'ENVIAR_CORREO',
            `ENVIAR_CORREO:${actual.id}`,
            { comprobanteId: actual.id },
            5,
            cliente
        );

        await finalizarTarea(tarea, cliente);
    });
};

const procesarCorreo = async tarea => {
    const configuracion = exigirConfiguracionCorreo();

    const datos = await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        if (actual.estadoTributario !== 'AUTORIZADO' || !actual.rideDisponible) {
            throw errorEstado();
        }

        const documentos = await obtenerDocumentosAutorizados(actual.id, cliente);

        if (!documentos?.xmlAutorizado || !Buffer.isBuffer(documentos.ridePdf)) {
            throw errorEstado();
        }

        let envio = await buscarEnvioCorreo(actual.id, cliente);

        if (envio?.estado === 'ENVIADO') {
            await finalizarTarea(tarea, cliente);

            return null;
        }

        if (envio?.estado === 'PROCESANDO') {
            exigirCambio(
                await actualizarResultadoCorreo(
                    envio.id,
                    'FALLIDO',
                    'SMTP_ENVIO_INCIERTO',
                    0,
                    cliente
                )
            );

            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'CORREO_NO_CONFIRMADO',
                    mensaje: 'El envio anterior requiere revision manual'
                },
                cliente
            );

            await fallarTarea(tarea.id, tarea.tokenBloqueo, 'SMTP_ENVIO_INCIERTO', cliente);

            return null;
        }

        if (envio?.estado === 'FALLIDO') {
            await fallarTarea(tarea.id, tarea.tokenBloqueo, 'SMTP_REVISION_REQUERIDA', cliente);

            return null;
        }

        const comprador = await buscarCompradorCorreoComprobante(actual.id, cliente);

        if (!comprador) {
            throw errorEstado();
        }

        const destinatario = resolverDestinatarioAutorizadoPruebas(
            comprador.compradorCorreo,
            comprador.correoAutorizadoPruebas
        );

        if (!destinatario) {
            await registrarEvento(
                actual.id,
                {
                    tipoEvento: 'CORREO_OMITIDO_SIN_AUTORIZACION',
                    mensaje: 'No existe autorizacion para el correo del comprador'
                },
                cliente
            );

            if (envio) {
                exigirCambio(await cancelarEnvioCorreoSinAutorizacion(envio.id, cliente));
                exigirCambio(
                    await fallarTarea(
                        tarea.id,
                        tarea.tokenBloqueo,
                        'SMTP_DESTINATARIO_NO_AUTORIZADO',
                        cliente
                    )
                );
            } else {
                await finalizarTarea(tarea, cliente);
            }

            return null;
        }

        if (!envio) {
            envio = await crearEnvioCorreo(
                {
                    comprobanteId: actual.id,

                    destinatario,

                    asunto: 'Hospital-Lorenzo - Comprobante electronico de pruebas'
                },
                cliente
            );
        }

        if (envio.destinatario !== destinatario) {
            throw new AppError(
                'El destinatario de pruebas fue modificado',
                409,
                'SMTP_DESTINATARIO_MODIFICADO'
            );
        }

        const identificadorMensaje =
            envio.identificadorMensaje ||
            generarIdentificadorMensaje(actual.claveAcceso, configuracion.SMTP_DESDE);

        exigirCambio(await iniciarEnvioCorreo(envio.id, identificadorMensaje, cliente));

        return {
            envioId: envio.id,
            destinatario: envio.destinatario,
            correoAutorizadoPruebas: comprador.correoAutorizadoPruebas,
            ambiente: actual.ambiente,
            asunto: envio.asunto,
            identificadorMensaje,
            claveAcceso: actual.claveAcceso,
            xmlAutorizado: documentos.xmlAutorizado,
            ridePdf: documentos.ridePdf
        };
    });

    if (!datos) {
        return;
    }

    let resultado;

    try {
        resultado = await enviarCorreoComprobante(datos, configuracion);
    } catch {
        resultado = {
            estado: 'FALLIDO',
            codigo: 'SMTP_PROCESAMIENTO_FALLIDO'
        };
    }

    await conComprobanteBloqueado(tarea, async (actual, cliente) => {
        const espera = calcularEspera(tarea.intentos);

        const puedeReintentar =
            resultado.estado === 'PENDIENTE' && tarea.intentos < tarea.maxIntentos;

        const estadoFinal =
            resultado.estado === 'ENVIADO' ? 'ENVIADO' : puedeReintentar ? 'PENDIENTE' : 'FALLIDO';

        exigirCambio(
            await actualizarResultadoCorreo(
                datos.envioId,
                estadoFinal,
                resultado.codigo,
                puedeReintentar ? espera : 0,
                cliente
            )
        );

        await registrarEvento(
            actual.id,
            {
                tipoEvento: `CORREO_${estadoFinal}`,
                codigoRespuesta: null,
                mensaje: resultado.codigo || 'El servidor SMTP acepto el correo'
            },
            cliente
        );

        if (estadoFinal === 'ENVIADO') {
            await finalizarTarea(tarea, cliente);

            return;
        }

        if (puedeReintentar) {
            await reprogramarTarea(tarea.id, tarea.tokenBloqueo, espera, resultado.codigo, cliente);

            return;
        }

        await fallarTarea(tarea.id, tarea.tokenBloqueo, resultado.codigo, cliente);
    });
};

export const procesarTareaSri = async tarea => {
    if (!TIPOS_COMPATIBLES.includes(tarea.tipo)) {
        throw new AppError(
            'El tipo de tarea no corresponde al procesamiento del SRI',
            409,
            'TAREA_NO_COMPATIBLE'
        );
    }

    if (!Number.isInteger(tarea.datos?.comprobanteId) || tarea.datos.comprobanteId <= 0) {
        await ejecutarTransaccion(async cliente => {
            await fallarTarea(
                tarea.id,
                tarea.tokenBloqueo,
                'Identificador de comprobante invalido',
                cliente
            );
        });

        return;
    }

    try {
        exigirConfiguracionSri();

        switch (tarea.tipo) {
            case 'FIRMAR_COMPROBANTE':
                await procesarFirma(tarea);
                break;

            case 'ENVIAR_SRI':
                await procesarEnvio(tarea);
                break;

            case 'CONSULTAR_AUTORIZACION':
                await procesarAutorizacion(tarea);
                break;

            case 'GENERAR_RIDE':
                await procesarRide(tarea);
                break;

            case 'ENVIAR_CORREO':
                await procesarCorreo(tarea);
                break;
        }
    } catch (error) {
        const codigo = error instanceof AppError ? error.codigo : 'SRI_PROCESAMIENTO_FALLIDO';

        await ejecutarTransaccion(async cliente => {
            const activa = await bloquearTareaActiva(tarea.id, tarea.tokenBloqueo, cliente);

            if (!activa) {
                return;
            }

            await reprogramarTarea(
                tarea.id,
                tarea.tokenBloqueo,
                calcularEspera(tarea.intentos),
                codigo,
                cliente
            );
        });
    }
};
