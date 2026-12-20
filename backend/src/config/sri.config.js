import { z } from 'zod';

import './env.js';

import { AppError } from '../errors/app.error.js';

const esquemaConfiguracionSri = z
    .object({
        SRI_HABILITADO: z
            .enum(['true', 'false'])
            .default('false')
            .transform(valor => valor === 'true'),

        SRI_AMBIENTE: z.literal('1').default('1').transform(Number),

        SRI_PUNTO_EMISION_ID: z.preprocess(
            valor => (valor === '' ? undefined : valor),
            z.coerce.number().int().positive().max(2147483647).optional()
        ),

        SRI_CERTIFICADO_RUTA: z.string().trim().default(''),

        SRI_CERTIFICADO_CLAVE: z.string().default(''),

        SRI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(15000)
    })
    .refine(
        datos =>
            !datos.SRI_HABILITADO ||
            Boolean(
                datos.SRI_PUNTO_EMISION_ID &&
                datos.SRI_CERTIFICADO_RUTA &&
                datos.SRI_CERTIFICADO_CLAVE
            )
    );

export const obtenerConfiguracionSri = () => {
    const resultado = esquemaConfiguracionSri.safeParse(process.env);

    if (!resultado.success) {
        throw new AppError(
            'La configuracion tributaria no es valida',
            503,
            'CONFIGURACION_SRI_INVALIDA'
        );
    }

    return Object.freeze(resultado.data);
};

export const exigirConfiguracionSri = () => {
    const configuracion = obtenerConfiguracionSri();

    if (!configuracion.SRI_HABILITADO) {
        throw new AppError(
            'La integracion con el SRI se encuentra deshabilitada',
            503,
            'SRI_DESHABILITADO'
        );
    }

    return configuracion;
};
