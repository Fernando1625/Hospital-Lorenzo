import * as servicio from '../services/patient.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.listarPacientes(req.consultaValidada, req.autenticacion.usuario);

    return res.status(200).json({
        exito: true,
        mensaje: 'Pacientes consultados correctamente',
        datos
    });
};

export const obtener = async (req, res) => {
    const datos = await servicio.obtenerPaciente(
        req.parametrosValidados.id,
        req.autenticacion.usuario
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Paciente encontrado',
        datos
    });
};

export const crear = async (req, res) => {
    const datos = await servicio.registrarPaciente(
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(201).json({
        exito: true,
        mensaje: 'Paciente registrado correctamente',
        datos
    });
};

export const actualizar = async (req, res) => {
    const datos = await servicio.modificarPaciente(
        req.parametrosValidados.id,
        req.datosValidados,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Paciente actualizado correctamente',
        datos
    });
};

export const cambiarEstado = async (req, res) => {
    const datos = await servicio.cambiarEstadoPaciente(
        req.parametrosValidados.id,
        req.datosValidados.estado,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Estado del paciente actualizado correctamente',
        datos
    });
};
