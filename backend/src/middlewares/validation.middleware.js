import { AppError } from '../errors/app.error.js';

const mensajesCampos = new Map([
    ['cedula', 'Ingrese una cédula ecuatoriana válida.'],
    ['nombres', 'Ingrese nombres válidos.'],
    ['apellidos', 'Ingrese apellidos válidos.'],
    ['fechaNacimiento', 'Ingrese una fecha de nacimiento válida.'],
    ['telefono', 'El teléfono debe contener 10 dígitos.'],
    ['correo', 'Ingrese un correo electrónico válido.'],
    ['direccion', 'Ingrese una dirección válida.'],
    ['especialidadIds', 'Seleccione al menos una especialidad válida y sin duplicados.']
]);

const obtenerMensajeValidacion = (resultado, origen) => {
    if (origen !== 'body') {
        return 'Los datos enviados no son validos';
    }

    for (const problema of resultado.error.issues) {
        const campo = problema.path[0];

        if (mensajesCampos.has(campo)) {
            return mensajesCampos.get(campo);
        }
    }

    return 'Los datos enviados no son validos';
};

const validar = (esquema, origen, destino) => {
    return (req, _res, next) => {
        const resultado = esquema.safeParse(req[origen]);

        if (!resultado.success) {
            const mensaje = obtenerMensajeValidacion(resultado, origen);

            return next(new AppError(mensaje, 422, 'DATOS_INVALIDOS'));
        }

        req[destino] = resultado.data;

        return next();
    };
};

export const validarBody = esquema => {
    return validar(esquema, 'body', 'datosValidados');
};

export const validarParams = esquema => {
    return validar(esquema, 'params', 'parametrosValidados');
};

export const validarQuery = esquema => {
    return validar(esquema, 'query', 'consultaValidada');
};
