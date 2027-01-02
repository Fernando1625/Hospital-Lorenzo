import { z } from 'zod';

const id = z.number().int().positive().max(2147483647);

const esquemaCodigoDetalle = z.strictObject({
    detalleId: id,

    codigoPrincipal: z.string().trim().min(1).max(25),

    codigoAuxiliar: z.string().trim().min(1).max(25).optional()
});

export const esquemaEmitirFactura = z.strictObject({
    formaPagoSri: z.enum(['01', '16', '19', '20']),

    plazoDias: z.number().int().min(0).max(3650).default(0),
    autorizarCorreoPruebas: z.boolean().default(false),

    detalles: z
        .array(esquemaCodigoDetalle)
        .min(1)
        .max(100)
        .refine(
            detalles =>
                new Set(detalles.map(detalle => detalle.detalleId)).size === detalles.length,
            {
                message: 'No se permiten detalles duplicados'
            }
        )
});
