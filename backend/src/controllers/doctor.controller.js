import * as servicio from '../services/doctor.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarMedicos(req.consultaValidada);

    return res.status(200).json({
        exito: true,
        mensaje: 'Medicos consultados correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerMedico(req.parametrosValidados.id);

    return res.status(200).json({
        exito: true,
        mensaje: 'Medico encontrado',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarMedico(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Medico registrado correctamente',
        datos
    });
};

export const actualizar = async (req, res) => {
    const datos = await servicio.modificarMedico(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Medico actualizado correctamente',
        datos
    });
};

export const cambiarEstado = async (req, res) => {
    const datos = await servicio.cambiarEstadoMedico(
        req.parametrosValidados.id,
        req.datosValidados.estado,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado del medico actualizado correctamente',
        datos
    });
};

export const vincularUsuario = async (req, res) => {
    const datos = await servicio.vincularUsuarioMedico(
        req.parametrosValidados.id,
        req.datosValidados.usuarioId,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Vinculacion del usuario actualizada correctamente',
        datos
    });
};
