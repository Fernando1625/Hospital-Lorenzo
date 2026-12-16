import { verificarDisponibilidad } from '../services/health.service.js';

export const verificarEstado = (_req, res) => {
    return res.status(200).json({
        exito: true,
        mensaje: 'API Hospital-Lorenzo operativa',
        datos: {
            estado: 'operativo',
            fecha: new Date().toISOString()
        }
    });
};

export const verificarEstadoOperativo = async (_req, res) => {
    const datos = await verificarDisponibilidad();

    return res.status(200).json({
        exito: true,
        mensaje: 'API Hospital-Lorenzo disponible',
        datos
    });
};
