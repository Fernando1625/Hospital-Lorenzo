import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { bloquearAdministracion } from '../repositories/user.repository.js';

export const verificarAccesoMedico = async (usuarioId, sesionId, cliente, rolesPermitidos) => {
    await bloquearAdministracion(cliente);

    const usuario = await bloquearUsuario(usuarioId, cliente);

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!usuario || !usuario.estado || !sesion || !rolesPermitidos.includes(usuario.rol)) {
        throw new AppError(
            'No tiene permisos para realizar esta operacion',
            403,
            'ACCESO_DENEGADO'
        );
    }

    return usuario;
};

export const verificarGestionMedica = async (
    usuarioId,
    sesionId,
    cliente,
    soloAdministrador = false
) => {
    const rolesPermitidos = soloAdministrador
        ? [ROLES.ADMINISTRADOR]
        : [ROLES.ADMINISTRADOR, ROLES.RECEPCION];

    return verificarAccesoMedico(usuarioId, sesionId, cliente, rolesPermitidos);
};
