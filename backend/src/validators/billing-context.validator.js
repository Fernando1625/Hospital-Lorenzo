import { z } from 'zod';

export const esquemaConsultaPacientesFacturacion = z.strictObject({
    buscar: z.string().trim().max(100).default(''),

    pagina: z.coerce.number().int().min(1).max(100000).default(1),

    limite: z.coerce.number().int().min(1).max(100).default(30)
});

export const esquemaPacienteFacturacion = z.strictObject({
    pacienteId: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaConsultaAtencionesFacturacion = z.strictObject({
    pagina: z.coerce.number().int().min(1).max(100000).default(1),

    limite: z.coerce.number().int().min(1).max(100).default(100)
});
