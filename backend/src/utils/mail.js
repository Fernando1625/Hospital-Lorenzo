import nodemailer from 'nodemailer';
import { createHash } from 'node:crypto';

import { AppError } from '../errors/app.error.js';
import { resolverDestinatarioAutorizadoPruebas } from './sri-mail-authorization.js';

export const generarIdentificadorMensaje = (claveAcceso, remitente) => {
    const dominio = remitente.split('@')[1];

    const identificador = createHash('sha256')
        .update(`hospital-lorenzo:${claveAcceso}`)
        .digest('hex');

    return `<${identificador}@${dominio}>`;
};

export const enviarCorreoComprobante = async (datos, configuracion) => {
    if (
        datos.ambiente !== 1 ||
        typeof datos.destinatario !== 'string' ||
        !datos.destinatario ||
        resolverDestinatarioAutorizadoPruebas(
            datos.destinatario,
            datos.correoAutorizadoPruebas
        ) !== datos.destinatario ||
        !/^\d{49}$/.test(datos.claveAcceso) ||
        typeof datos.xmlAutorizado !== 'string' ||
        !datos.xmlAutorizado.trim() ||
        !Buffer.isBuffer(datos.ridePdf) ||
        datos.ridePdf.length === 0 ||
        Buffer.byteLength(datos.xmlAutorizado) > 4 * 1024 * 1024 ||
        datos.ridePdf.length > 10 * 1024 * 1024
    ) {
        throw new AppError(
            'Los documentos o el destinatario no son validos',
            422,
            'SMTP_DOCUMENTOS_INVALIDOS'
        );
    }

    const transporte = nodemailer.createTransport({
        host: configuracion.SMTP_HOST,
        port: configuracion.SMTP_PUERTO,

        secure: configuracion.SMTP_PUERTO === 465,

        requireTLS: configuracion.SMTP_PUERTO === 587,

        auth: {
            user: configuracion.SMTP_USUARIO,
            pass: configuracion.SMTP_CLAVE
        },

        tls: {
            rejectUnauthorized: true,
            minVersion: 'TLSv1.2'
        },

        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000,

        disableFileAccess: true,
        disableUrlAccess: true,

        logger: false,
        debug: false
    });

    try {
        const resultado = await transporte.sendMail({
            from: {
                name: 'Hospital-Lorenzo',
                address: configuracion.SMTP_DESDE
            },

            to: {
                address: datos.destinatario
            },

            subject: datos.asunto,

            messageId: datos.identificadorMensaje,

            signal: AbortSignal.timeout(60000),

            text: [
                'Estimado usuario:',
                '',
                'Adjuntamos el comprobante electronico del Hospital-Lorenzo.',
                '',
                'Documentos adjuntos:',
                '- Comprobante electronico autorizado (XML).',
                '- Representacion impresa del comprobante (PDF).',
                '',
                'Este mensaje corresponde al ambiente de pruebas.',
                'El documento no tiene validez tributaria.',
                '',
                'Atentamente,',
                'Hospital-Lorenzo',
                '',
                'Este correo ha sido generado automaticamente.'
            ].join('\n'),

            attachments: [
                {
                    filename: `${datos.claveAcceso}.xml`,
                    content: Buffer.from(datos.xmlAutorizado, 'utf8'),
                    contentType: 'application/xml'
                },
                {
                    filename: `${datos.claveAcceso}.pdf`,
                    content: datos.ridePdf,
                    contentType: 'application/pdf'
                }
            ]
        });

        if (resultado.accepted?.length !== 1 || resultado.rejected?.length > 0) {
            return {
                estado: 'FALLIDO',
                codigo: 'SMTP_ENVIO_NO_CONFIRMADO'
            };
        }

        return {
            estado: 'ENVIADO',
            codigo: null
        };
    } catch (error) {
        const codigoRespuesta = Number(error.responseCode);

        const comando = String(error.command ?? '');

        const rechazoConfirmado = /^(AUTH|MAIL|RCPT|DATA|CONN|EHLO|HELO|STARTTLS)/.test(comando);

        if (rechazoConfirmado && codigoRespuesta >= 400 && codigoRespuesta < 500) {
            return {
                estado: 'PENDIENTE',
                codigo: 'SMTP_RECHAZO_TEMPORAL'
            };
        }

        if (rechazoConfirmado && codigoRespuesta >= 500 && codigoRespuesta < 600) {
            return {
                estado: 'FALLIDO',
                codigo: 'SMTP_RECHAZO_DEFINITIVO'
            };
        }

        return {
            estado: 'FALLIDO',
            codigo: 'SMTP_ENVIO_INCIERTO'
        };
    } finally {
        transporte.close();
    }
};
