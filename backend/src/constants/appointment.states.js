export const ESTADOS_CITA = Object.freeze({
    PROGRAMADA: 'Programada',
    CONFIRMADA: 'Confirmada',
    EN_ATENCION: 'En atención',
    ATENDIDA: 'Atendida',
    CANCELADA: 'Cancelada',
    NO_ASISTIO: 'No asistió'
});

export const TRANSICIONES_CITA = Object.freeze({
    [ESTADOS_CITA.PROGRAMADA]: Object.freeze([
        ESTADOS_CITA.CONFIRMADA,
        ESTADOS_CITA.CANCELADA,
        ESTADOS_CITA.NO_ASISTIO
    ]),

    [ESTADOS_CITA.CONFIRMADA]: Object.freeze([
        ESTADOS_CITA.EN_ATENCION,
        ESTADOS_CITA.CANCELADA,
        ESTADOS_CITA.NO_ASISTIO
    ]),

    [ESTADOS_CITA.EN_ATENCION]: Object.freeze([ESTADOS_CITA.ATENDIDA]),

    [ESTADOS_CITA.ATENDIDA]: Object.freeze([]),

    [ESTADOS_CITA.CANCELADA]: Object.freeze([]),

    [ESTADOS_CITA.NO_ASISTIO]: Object.freeze([])
});
