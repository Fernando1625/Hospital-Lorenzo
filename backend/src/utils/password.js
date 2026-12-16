import bcrypt from 'bcryptjs';

import { AppError } from '../errors/app.error.js';

export const contrasenaCompatible = contrasena => {
    return typeof contrasena === 'string' && contrasena.length > 0 && !bcrypt.truncates(contrasena);
};

export const contrasenaSegura = contrasena => {
    return (
        contrasenaCompatible(contrasena) &&
        Array.from(contrasena).length >= 15 &&
        contrasena.trim().length > 0
    );
};

export const generarHashContrasena = async (contrasena, rondas) => {
    if (!contrasenaSegura(contrasena)) {
        throw new AppError(
            'La contrasena no cumple los requisitos de seguridad',
            422,
            'CONTRASENA_INVALIDA'
        );
    }

    if (!Number.isInteger(rondas) || rondas < 10 || rondas > 14) {
        throw new TypeError('Factor de trabajo bcrypt incorrecto');
    }

    return bcrypt.hash(contrasena, rondas);
};

export const verificarContrasena = async (contrasena, hash) => {
    if (!contrasenaCompatible(contrasena)) {
        return false;
    }

    if (
        typeof hash !== 'string' ||
        !/^\$2[aby]\$(?:0[4-9]|[12][0-9]|3[01])\$[./A-Za-z0-9]{53}$/.test(hash)
    ) {
        return false;
    }

    return bcrypt.compare(contrasena, hash);
};
