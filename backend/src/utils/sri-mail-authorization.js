import { z } from 'zod';

const esquemaCorreo = z.email().max(254);

export const normalizarCorreoPruebas = valor => {
    if (typeof valor !== 'string') {
        return null;
    }

    const correo = valor.trim().toLowerCase();

    return esquemaCorreo.safeParse(correo).success ? correo : null;
};

export const resolverDestinatarioAutorizadoPruebas = (correoComprador, correoAutorizado) => {
    const comprador = normalizarCorreoPruebas(correoComprador);
    const autorizado = normalizarCorreoPruebas(correoAutorizado);

    return comprador && autorizado && comprador === autorizado ? autorizado : null;
};
