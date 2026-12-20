import * as servicio from '../services/sri-control.service.js';

export const consultarEstado = async (req, res) => {
    const datos = await servicio.consultarEstado(
        req.parametrosValidados.id,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado del comprobante consultado correctamente',
        datos
    });
};

export const reintentar = async (req, res) => {
    const datos = await servicio.reintentarComprobante(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    res.set('Cache-Control', 'no-store');

    return res.status(202).json({
        exito: true,
        mensaje: 'Reintento programado correctamente',
        datos
    });
};
