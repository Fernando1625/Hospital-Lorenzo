import { z } from 'zod';

export const esquemaIdComprobante = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaReintentarComprobante = z.strictObject({
    tipo: z.enum([
        'FIRMAR_COMPROBANTE',
        'ENVIAR_SRI',
        'CONSULTAR_AUTORIZACION',
        'GENERAR_RIDE',
        'ENVIAR_CORREO'
    ]),

    motivo: z.string().trim().min(10).max(300)
});
