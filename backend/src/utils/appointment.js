import { ESTADOS_CITA, TRANSICIONES_CITA } from '../constants/appointment.states.js';

const convertirAMinutos = hora => {
    const [horas, minutos] = hora.split(':').map(Number);

    return horas * 60 + minutos;
};

export const duracionCitaValida = (horaInicio, horaFin) => {
    const inicio = convertirAMinutos(horaInicio);
    const fin = convertirAMinutos(horaFin);

    return fin - inicio === 30;
};

export const esTransicionValida = (estadoActual, nuevoEstado) => {
    return TRANSICIONES_CITA[estadoActual]?.includes(nuevoEstado) ?? false;
};

export const puedeReprogramarCita = estado => {
    return [ESTADOS_CITA.PROGRAMADA, ESTADOS_CITA.CONFIRMADA].includes(estado);
};

export const citaEnFuturo = (datos, tiempoLocal) => {
    return (
        datos.fecha > tiempoLocal.fecha ||
        (datos.fecha === tiempoLocal.fecha && datos.horaInicio > tiempoLocal.hora)
    );
};

export const momentoCambioValido = (cita, nuevoEstado, tiempoLocal) => {
    const ahora = `${tiempoLocal.fecha}T${tiempoLocal.hora}`;

    const inicio = `${cita.fecha}T${cita.horaInicio}`;

    const fin = `${cita.fecha}T${cita.horaFin}`;

    if (nuevoEstado === ESTADOS_CITA.EN_ATENCION) {
        return ahora >= inicio;
    }

    if (nuevoEstado === ESTADOS_CITA.NO_ASISTIO) {
        return ahora >= fin;
    }

    if (nuevoEstado === ESTADOS_CITA.CONFIRMADA || nuevoEstado === ESTADOS_CITA.CANCELADA) {
        return ahora < fin;
    }

    return nuevoEstado === ESTADOS_CITA.ATENDIDA;
};
