import { z } from 'zod';

import { ROLES } from '../constants/roles.js';
import { esquemaNuevaContrasena } from './auth.validator.js';

const camposUsuario = {
    nombres: z.string().trim().min(2).max(80),

    apellidos: z.string().trim().min(2).max(80),

    nombreUsuario: z
        .string()
        .trim()
        .min(4)
        .max(40)
        .regex(/^[a-zA-Z0-9._-]+$/)
        .transform(valor => valor.toLowerCase()),

    correo: z
        .string()
        .trim()
        .max(120)
        .email()
        .transform(valor => valor.toLowerCase()),

    rol: z.enum(Object.values(ROLES))
};

export const esquemaCrearUsuario = z.strictObject({
    ...camposUsuario,

    contrasena: esquemaNuevaContrasena
});

export const esquemaActualizarUsuario = z.strictObject({
    ...camposUsuario
});

export const esquemaEstadoUsuario = z.strictObject({
    estado: z.boolean()
});

export const esquemaRestablecerContrasena = z.strictObject({
    nuevaContrasena: esquemaNuevaContrasena
});

export const esquemaIdUsuario = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaConsultaUsuarios = z.strictObject({
    buscar: z.string().trim().max(100).default(''),

    pagina: z.coerce.number().int().min(1).max(100000).default(1),

    limite: z.coerce.number().int().min(1).max(100).default(10)
});
