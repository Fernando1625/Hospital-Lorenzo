import { z } from 'zod';

import './env.js';
import { AppError } from '../errors/app.error.js';

const esquemaCorreoOpcional = z.email().max(254).or(z.literal('')).default('');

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

        SMTP_DESTINATARIO_PRUEBAS: esquemaCorreoOpcional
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

    return Object.freeze(resultado.data);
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
