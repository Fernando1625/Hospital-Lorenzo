import { randomUUID } from 'node:crypto';

import { env } from '../config/env.js';

const modulosPermitidos = new Set([
    'health',
    'auth',
    'usuarios',
    'pacientes',
    'medicos',
    'especialidades',
    'horarios',
    'citas',
    'atenciones',
    'historial',
    'historial-clinico',
    'facturas',
    'notas-credito',
    'comprobantes',
    'dashboard',
    'auditoria'
]);

export const registrarSolicitud = (req, res, next) => {
    const solicitudId = randomUUID();

    const inicio = process.hrtime.bigint();

    const segmentos = req.path.split('/');

    const modulo = modulosPermitidos.has(segmentos[3]) ? segmentos[3] : 'otro';

    req.solicitudId = solicitudId;

    res.set('X-Request-ID', solicitudId);

    let registrado = false;

    const finalizar = estadoConexion => {
        if (registrado) {
            return;
        }

        registrado = true;

        if (env.NODE_ENV === 'test') {
            return;
        }

        const duracionMs = Number(process.hrtime.bigint() - inicio) / 1_000_000;

        const registro = {
            fecha: new Date().toISOString(),

            solicitudId,

            metodo: req.method,

            modulo,

            usuarioId: req.autenticacion?.usuario?.id ?? null,

            estadoHttp: estadoConexion === 'FINALIZADA' ? res.statusCode : null,

            estadoConexion,

            duracionMs: Number(duracionMs.toFixed(2))
        };

        const mensaje = JSON.stringify(registro);

        if (res.statusCode >= 500) {
            console.error(mensaje);
        } else if (res.statusCode >= 400 || estadoConexion === 'INTERRUMPIDA') {
            console.warn(mensaje);
        } else {
            console.log(mensaje);
        }
    };

    res.once('finish', () => {
        finalizar('FINALIZADA');
    });

    res.once('close', () => {
        finalizar(res.writableFinished ? 'FINALIZADA' : 'INTERRUMPIDA');
    });

    return next();
};
