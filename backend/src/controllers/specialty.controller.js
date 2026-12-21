import * as servicio from '../services/specialty.service.js';

export const listar = async (_req, res) => {
    const datos = await servicio.listarEspecialidades();

    return res.status(200).json({
        exito: true,
        mensaje: 'Especialidades consultadas correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerEspecialidad(req.parametrosValidados.id);

    return res.status(200).json({
        exito: true,
        mensaje: 'Especialidad encontrada',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarEspecialidad(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Especialidad registrada correctamente',
        datos
    });
};

export const actualizar = async (req, res) => {
    const datos = await servicio.modificarEspecialidad(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Especialidad actualizada correctamente',
        datos
    });
};

export const cambiarEstado = async (req, res) => {
    const datos = await servicio.cambiarEstadoEspecialidad(
        req.parametrosValidados.id,
        req.datosValidados.estado,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado de la especialidad actualizado correctamente',
        datos
    });
};
