import { z } from 'zod';

import './env.js';

import { AppError } from '../errors/app.error.js';

const esquemaCorreoOpcional = z.email().max(254).or(z.literal('')).default('');

const esquemaDestinatariosPruebas = z
    .string()
    .default('')
    .transform(valor => [
        ...new Set(
            valor
                .split(',')
                .map(correo => correo.trim().toLowerCase())
                .filter(Boolean)
        )
    ])
    .pipe(z.array(z.email().max(254)).max(20));

const esquemaCorreo = z
    .object({
        SMTP_HABILITADO: z
            .enum(['true', 'false'])
            .default('false')
            .transform(valor => valor === 'true'),

        SMTP_HOST: z.string().trim().default(''),

        SMTP_PUERTO: z.enum(['465', '587']).default('587').transform(Number),

        SMTP_USUARIO: z.string().trim().default(''),

        SMTP_CLAVE: z.string().default(''),

        SMTP_DESDE: esquemaCorreoOpcional,

        SMTP_DESTINATARIO_PRUEBAS: esquemaCorreoOpcional,

        SMTP_DESTINATARIOS_PRUEBAS: esquemaDestinatariosPruebas
    })
    .refine(
        datos =>
            !datos.SMTP_HABILITADO ||
            Boolean(
                datos.SMTP_HOST &&
                datos.SMTP_USUARIO &&
                datos.SMTP_CLAVE &&
                datos.SMTP_DESDE &&
                datos.SMTP_DESTINATARIO_PRUEBAS
            ),
        {
            message: 'La configuracion SMTP esta incompleta'
        }
    );

export const obtenerConfiguracionCorreo = () => {
    const resultado = esquemaCorreo.safeParse(process.env);

    if (!resultado.success) {
        throw new AppError(
            'La configuracion del correo electronico es invalida',
            503,
            'SMTP_CONFIGURACION_INVALIDA'
        );
    }

    return Object.freeze({
        ...resultado.data,
        SMTP_DESTINATARIOS_PRUEBAS: Object.freeze(resultado.data.SMTP_DESTINATARIOS_PRUEBAS)
    });
};

export const exigirConfiguracionCorreo = () => {
    const configuracion = obtenerConfiguracionCorreo();

    if (!configuracion.SMTP_HABILITADO) {
        throw new AppError(
            'El envio de correos electronicos no esta habilitado',
            503,
            'SMTP_DESHABILITADO'
        );
    }

    return configuracion;
};

export const destinatarioPruebasPermitido = (destinatario, configuracion) =>
    [configuracion.SMTP_DESTINATARIO_PRUEBAS, ...configuracion.SMTP_DESTINATARIOS_PRUEBAS].includes(
        destinatario
    );

export const resolverDestinatarioPruebas = (correoComprador, configuracion) => {
    const correo = String(correoComprador ?? '')
        .trim()
        .toLowerCase();

    if (!correo || configuracion.SMTP_DESTINATARIOS_PRUEBAS.length === 0) {
        return configuracion.SMTP_DESTINATARIO_PRUEBAS;
    }

    const destinatarios = [
        configuracion.SMTP_DESTINATARIO_PRUEBAS,
        ...configuracion.SMTP_DESTINATARIOS_PRUEBAS
    ];

    const destinatario = destinatarios.find(permitido => permitido.toLowerCase() === correo);

    if (!destinatario) {
        throw new AppError(
            'El correo del comprador no esta autorizado para las pruebas',
            409,
            'SMTP_DESTINATARIO_NO_AUTORIZADO'
        );
    }

    return destinatario;
};
