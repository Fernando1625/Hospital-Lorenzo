import { z } from 'zod';

export const esquemaEspecialidad = z.strictObject({
    nombre: z.string().trim().min(2).max(100)
});

export const esquemaEstadoEspecialidad = z.strictObject({
    estado: z.boolean()
});

export const esquemaIdEspecialidad = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});
