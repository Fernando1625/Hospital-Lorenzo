const DURACION_CITA = 30;

const convertirAMinutos = hora => {
    const [horas, minutos] = hora.split(':').map(Number);

    return horas * 60 + minutos;
};

const convertirAHora = minutos => {
    const horas = Math.floor(minutos / 60);
    const restantes = minutos % 60;

    return String(horas).padStart(2, '0') + ':' + String(restantes).padStart(2, '0');
};

export const obtenerDiaSemana = fecha => {
    const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();

    return dia === 0 ? 7 : dia;
};

export const calcularHorariosDisponibles = (jornadas, citasOcupadas, horaActual = null) => {
    const disponibles = [];

    const minutoActual = horaActual === null ? null : convertirAMinutos(horaActual);

    for (const jornada of jornadas) {
        const inicio = convertirAMinutos(jornada.horaInicio);

        const fin = convertirAMinutos(jornada.horaFin);

        for (let minuto = inicio; minuto + DURACION_CITA <= fin; minuto += DURACION_CITA) {
            const horaInicio = convertirAHora(minuto);

            const horaFin = convertirAHora(minuto + DURACION_CITA);

            const ocupado = citasOcupadas.some(
                cita => horaInicio < cita.horaFin && horaFin > cita.horaInicio
            );

            const horarioPasado = minutoActual !== null && minuto <= minutoActual;

            if (!ocupado && !horarioPasado) {
                disponibles.push({
                    horaInicio,
                    horaFin
                });
            }
        }
    }

    return disponibles.sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
};
