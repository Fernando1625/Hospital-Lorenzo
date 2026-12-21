import dotenv from 'dotenv';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';

dotenv.config({
    path: fileURLToPath(new URL('../../.env', import.meta.url)),
    quiet: true
});

const esquemaEntorno = z
    .object({
        NODE_ENV: z.enum(['development', 'test', 'production']),

        HOST: z.string().trim().min(1),

        TRUST_PROXY_HOPS: z.enum(['0', '1']).default('0').transform(Number),

        PORT: z.coerce.number().int().min(1).max(65535),

        DB_HOST: z.string().trim().min(1),

        DB_PORT: z.coerce.number().int().min(1).max(65535),

        DB_NAME: z.literal('hospital_lorenzo'),

        DB_USER: z.literal('hospital_backend'),

        DB_SSL: z
            .enum(['true', 'false'])
            .default('false')
            .transform(valor => valor === 'true'),

        DB_PASSWORD: z
            .string()
            .min(1)
            .refine(valor => valor.trim().length > 0 && valor !== 'TU_CONTRASENA'),

        DB_POOL_MAX: z.coerce.number().int().min(1).max(100),

        DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive(),

        DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive(),

        APP_TIMEZONE: z.literal('America/Guayaquil'),

        CORS_ORIGIN: z.url().refine(valor => {
            const url = new URL(valor);

            return ['http:', 'https:'].includes(url.protocol) && url.origin === valor;
        }),

        JWT_ACCESS_SECRET: z.string().regex(/^[a-fA-F0-9]{128}$/),

        JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(1800),

        AUTH_SESSION_TTL_SECONDS: z.coerce.number().int().min(900).max(86400),

        JWT_ISSUER: z.literal('hospital-lorenzo-backend'),

        JWT_AUDIENCE: z.literal('hospital-lorenzo-clientes'),

        BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14)
    })
    .refine(datos => datos.AUTH_SESSION_TTL_SECONDS > datos.JWT_ACCESS_TTL_SECONDS, {
        path: ['AUTH_SESSION_TTL_SECONDS'],
        message: 'La sesion debe durar mas que el token de acceso'
    })
    .refine(datos => datos.NODE_ENV === 'test' || datos.JWT_ACCESS_SECRET !== 'ab'.repeat(64), {
        path: ['JWT_ACCESS_SECRET'],
        message: 'No se permite utilizar la clave ficticia fuera de las pruebas'
    });

const resultado = esquemaEntorno.safeParse(process.env);

if (!resultado.success) {
    const variablesInvalidas = [
        ...new Set(resultado.error.issues.map(error => error.path.join('.')))
    ];

    throw new Error(`Variables de entorno invalidas: ${variablesInvalidas.join(', ')}`);
}

export const env = Object.freeze(resultado.data);
