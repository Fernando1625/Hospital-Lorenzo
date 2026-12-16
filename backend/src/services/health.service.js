import { verificarConexion } from '../database/connection.js';

export const verificarDisponibilidad = async () => {
    await verificarConexion();

    return {
        estado: 'disponible',
        fecha: new Date().toISOString()
    };
};
