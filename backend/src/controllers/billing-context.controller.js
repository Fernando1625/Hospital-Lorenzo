import * as servicio from '../services/billing-context.service.js';

export const listarPacientes = async (req, res) => {
    const datos = await servicio.consultarPacientes(
        req.consultaValidada,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Pacientes consultados correctamente',
        datos
    });
};

export const listarAtenciones = async (req, res) => {
    const datos = await servicio.consultarAtenciones(
        req.parametrosValidados.pacienteId,
        req.consultaValidada,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Atenciones facturables consultadas correctamente',
        datos
    });
};
