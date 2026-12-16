import { z } from 'zod';

import { contrasenaCompatible, contrasenaSegura } from '../utils/password.js';

const esquemaContrasenaActual = z.string().refine(contrasenaCompatible, {
    message: 'Contrasena invalida'
});

export const esquemaNuevaContrasena = z.string().refine(contrasenaSegura, {
    message: 'La contrasena debe tener al menos 15 caracteres y no superar 72 bytes'
});

export const esquemaLogin = z.strictObject({
    identificador: z
        .string()
        .trim()
        .min(1)
        .max(254)
        .transform(valor => valor.toLowerCase()),

    contrasena: esquemaContrasenaActual
});

export const esquemaRefresh = z.strictObject({
    refreshToken: z.string().regex(/^[a-f0-9]{128}$/)
});

export const esquemaCambioContrasena = z
    .strictObject({
        contrasenaActual: esquemaContrasenaActual,

        nuevaContrasena: esquemaNuevaContrasena
    })
    .refine(datos => datos.contrasenaActual !== datos.nuevaContrasena, {
        path: ['nuevaContrasena'],
        message: 'La nueva contrasena debe ser diferente de la actual'
    });
