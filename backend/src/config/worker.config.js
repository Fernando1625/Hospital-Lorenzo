import { z } from 'zod';

import './env.js';
import { AppError } from '../errors/app.error.js';

const esquemaWorker = z.object({
    WORKER_HABILITADO: z
        .enum(['true', 'false'])
        .default('false')
        .transform(valor => valor === 'true'),

    WORKER_INTERVALO_MS: z.coerce.number().int().min(500).max(60000).default(1500),

    WORKER_BLOQUEO_SEGUNDOS: z.coerce.number().int().min(300).max(1800).default(300)
});

export const obtenerConfiguracionWorker = () => {
    const resultado = esquemaWorker.safeParse(process.env);

    if (!resultado.success) {
        throw new AppError(
            'La configuracion del worker es invalida',
            503,
            'WORKER_CONFIGURACION_INVALIDA'
        );
    }

    return Object.freeze(resultado.data);
};
