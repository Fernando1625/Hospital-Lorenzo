import * as servicio from '../services/audit.service.js';

export const listar = async (req, res) => {
    const datos = await servicio.consultarAuditoria(
        req.consultaValidada,
        req.autenticacion.usuario.id,
        req.autenticacion.sesionId
    );

    return res.status(200).json({
        exito: true,
        mensaje: 'Auditoria consultada correctamente',
        datos
    });
};
