import { z } from 'zod';

const cedulaValida = cedula => {
    if (!/^\d{10}$/.test(cedula)) {
        return false;
    }

    const provincia = Number(cedula.slice(0, 2));

    if (provincia < 1 || provincia > 24) {
        return false;
    }

    if (Number(cedula[2]) > 5) {
        return false;
    }

    let suma = 0;

    for (let indice = 0; indice < 9; indice++) {
        let digito = Number(cedula[indice]);

        if (indice % 2 === 0) {
            digito *= 2;

            if (digito > 9) {
                digito -= 9;
            }
        }

        suma += digito;
    }

    const verificador = (10 - (suma % 10)) % 10;

    return verificador === Number(cedula[9]);
};

const fechaNacimientoValida = fecha => {
    const fechaActual = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Guayaquil',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());

    return fecha >= '1900-01-01' && fecha <= fechaActual;
};

const camposPaciente = {
    cedula: z.string().trim().refine(cedulaValida, {
        message: 'Cedula ecuatoriana invalida'
    }),

    nombres: z.string().trim().min(2).max(80),

    apellidos: z.string().trim().min(2).max(80),

    fechaNacimiento: z.iso.date().refine(fechaNacimientoValida, {
        message: 'Fecha de nacimiento invalida'
    }),

    telefono: z
        .string()
        .trim()
        .regex(/^\d{10}$/),

    correo: z
        .string()
        .trim()
        .max(120)
        .email()
        .transform(valor => valor.toLowerCase()),

    direccion: z.string().trim().min(3).max(250)
};

export const esquemaCrearPaciente = z.strictObject({
    ...camposPaciente
});

export const esquemaActualizarPaciente = z.strictObject({
    ...camposPaciente
});

export const esquemaEstadoPaciente = z.strictObject({
    estado: z.boolean()
});

export const esquemaIdPaciente = z.strictObject({
    id: z.coerce.number().int().positive().max(2147483647)
});

export const esquemaConsultaPacientes = z.strictObject({
    buscar: z.string().trim().max(100).default(''),

    pagina: z.coerce.number().int().min(1).max(100000).default(1),

    limite: z.coerce.number().int().min(1).max(100).default(10),

    estado: z.enum(['todos', 'activo', 'inactivo']).default('todos')
});
