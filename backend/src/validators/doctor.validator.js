import { z } from 'zod';
import { cedulaValida } from '../utils/cedula.js';

const id = z.number().int().positive().max(2147483647);

const camposMedico = {
    cedula: z.string().trim().refine(cedulaValida, {
        message: 'Cedula ecuatoriana invalida'
    }),

    nombres: z.string().trim().min(2).max(80),

    apellidos: z.string().trim().min(2).max(80),

    telefono: z
        .string()
        .trim()
        .regex(/^\d{10}$/),

    correo: z
        .string()
        .trim()
        .max(120)
        .email()
        .transform(valor => valor.toLowerCase()),

    especialidadIds: z
        .array(id)
        .min(1)
        .refine(ids => new Set(ids).size === ids.length, {
            message: 'No se permiten especialidades duplicadas'
        })
};

export const esquemaCrearMedico = z.strictObject(camposMedico);

export const esquemaActualizarMedico = z.strictObject(camposMedico);

export const esquemaEstadoMedico = z.strictObject({
    estado: z.boolean()
});

export const esquemaVincularUsuario = z.strictObject({
    usuarioId: id.nullable()
});

export const esquemaIdMedico = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaConsultaMedicos = z.strictObject({
    buscar: z.string().trim().max(100).default(''),
    pagina: z.coerce.number().int().min(1).max(100000).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(10),
    estado: z.enum(['todos', 'activo', 'inactivo']).default('todos')
});
