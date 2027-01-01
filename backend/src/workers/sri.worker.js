import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';

import { pool } from '../database/pool.js';
import { verificarConexion } from '../database/connection.js';
import { ejecutarTransaccion } from '../database/transaction.js';

import { obtenerConfiguracionWorker } from '../config/worker.config.js';

import { obtenerConfiguracionSri, exigirConfiguracionFirmaSri } from '../config/sri.config.js';

import { obtenerConfiguracionCorreo } from '../config/mail.config.js';

import { reclamarTarea, recuperarTareasSriAgotadas } from '../repositories/task.repository.js';

import { bloquearComprobante, registrarEvento } from '../repositories/sri.repository.js';

import { marcarEnvioCorreoAgotado } from '../repositories/mail.repository.js';

import { procesarTareaSri } from '../services/sri-task.service.js';

const TIPOS_SRI = ['FIRMAR_COMPROBANTE', 'ENVIAR_SRI', 'CONSULTAR_AUTORIZACION', 'GENERAR_RIDE'];

const TODOS_LOS_TIPOS = [...TIPOS_SRI, 'ENVIAR_CORREO'];

const INTERVALO_RECUPERACION_MS = 60000;

const controlador = new AbortController();

let cerrando = false;
let ultimaRecuperacion = 0;

const solicitarCierre = senal => {
    if (cerrando) {
        return;
    }

    cerrando = true;

    console.log(`[WORKER] Cierre solicitado: ${senal}`);

    controlador.abort();
};

process.on('SIGINT', () => {
    solicitarCierre('SIGINT');
});

process.on('SIGTERM', () => {
    solicitarCierre('SIGTERM');
});

const esperarIntervalo = async milisegundos => {
    try {
        await esperar(milisegundos, undefined, {
            signal: controlador.signal
        });
    } catch (error) {
        if (error.name !== 'AbortError') {
            throw error;
        }
    }
};

const obtenerTiposHabilitados = () => {
    const correo = obtenerConfiguracionCorreo();

    return correo.SMTP_HABILITADO ? [...TODOS_LOS_TIPOS] : [...TIPOS_SRI];
};

const recuperarTareas = async () =>
    ejecutarTransaccion(async cliente => {
        const tareas = await recuperarTareasSriAgotadas(TODOS_LOS_TIPOS, cliente);

        for (const tarea of tareas) {
            const comprobanteId = tarea.datos?.comprobanteId;

            if (!Number.isInteger(comprobanteId) || comprobanteId <= 0) {
                continue;
            }

            const comprobante = await bloquearComprobante(comprobanteId, cliente);

            if (!comprobante) {
                continue;
            }

            if (tarea.tipo === 'ENVIAR_CORREO') {
                await marcarEnvioCorreoAgotado(comprobanteId, cliente);
            }

            await registrarEvento(
                comprobanteId,
                {
                    tipoEvento: 'TAREA_AGOTADA',
                    mensaje: `La tarea ${tarea.tipo} agoto los intentos disponibles`
                },
                cliente
            );
        }

        return tareas.length;
    });

const iniciarWorker = async () => {
    try {
        const configuracion = obtenerConfiguracionWorker();

        const sri = obtenerConfiguracionSri();

        if (!configuracion.WORKER_HABILITADO || !sri.SRI_HABILITADO) {
            console.log('[WORKER] El procesamiento automatico esta deshabilitado');

            return;
        }

        exigirConfiguracionFirmaSri();

        const tipos = obtenerTiposHabilitados();

        await verificarConexion();

        console.log('[WORKER] Procesamiento automatico iniciado');

        console.log(`[WORKER] Tipos habilitados: ${tipos.join(', ')}`);

        while (!cerrando) {
            try {
                const ahora = Date.now();

                if (ahora - ultimaRecuperacion >= INTERVALO_RECUPERACION_MS) {
                    const recuperadas = await recuperarTareas();

                    ultimaRecuperacion = ahora;

                    if (recuperadas > 0) {
                        console.log(`[WORKER] Tareas agotadas recuperadas: ${recuperadas}`);
                    }
                }

                if (cerrando) {
                    break;
                }

                const tarea = await reclamarTarea(
                    randomUUID(),
                    configuracion.WORKER_BLOQUEO_SEGUNDOS,
                    pool,
                    tipos
                );

                if (!tarea) {
                    await esperarIntervalo(configuracion.WORKER_INTERVALO_MS);

                    continue;
                }

                console.log(`[WORKER] Procesando tarea ${tarea.id}: ${tarea.tipo}`);

                await procesarTareaSri(tarea);
            } catch {
                console.error('[WORKER] Error durante el procesamiento de tareas');

                await esperarIntervalo(configuracion.WORKER_INTERVALO_MS);
            }
        }
    } catch {
        console.error('[WORKER] No se pudo iniciar el procesamiento automatico');

        process.exitCode = 1;
    } finally {
        await pool.end();

        console.log('[WORKER] Procesamiento automatico finalizado');
    }
};

await iniciarWorker();
