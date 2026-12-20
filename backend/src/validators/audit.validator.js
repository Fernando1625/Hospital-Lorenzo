import { z } from 'zod';

export const esquemaConsultaAuditoria = z
    .strictObject({
        usuarioId: z.coerce.number().int().positive().max(2147483647).optional(),

        accion: z.string().trim().min(1).max(100).optional(),

        entidad: z.string().trim().min(1).max(100).optional(),

        resultado: z.enum(['EXITOSO', 'FALLIDO']).optional(),

        fechaDesde: z.iso.date().optional(),

        fechaHasta: z.iso.date().optional(),

        limite: z.coerce.number().int().min(1).max(100).default(25),

        cursor: z
            .string()
            .regex(/^[1-9]\d{0,18}$/)
            .refine(valor => {
                return /^[1-9]\d{0,18}$/.test(valor) && BigInt(valor) <= 9223372036854775807n;
            })
            .optional()
    })
    .refine(
        datos => !datos.fechaDesde || !datos.fechaHasta || datos.fechaDesde <= datos.fechaHasta,
        {
            path: ['fechaHasta'],
            message: 'El rango de fechas es incorrecto'
        }
    );
