import * as servicio from '../services/dashboard.service.js';

export const obtenerResumen = async (req, res) => {
    const datos = await servicio.obtenerResumenDashboard(
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
        exito: true,
        mensaje: 'Dashboard consultado correctamente',
        datos
    });
};
