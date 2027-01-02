import { pool } from '../database/pool.js';

const camposAtencion = `
    a.id,
    a.paciente_id AS "pacienteId",
    a.medico_id AS "medicoId",
    a.cita_id AS "citaId",
    a.fecha_atencion AS "fechaAtencion",
    a.sintomas,
    a.diagnostico,
    a.tratamiento,
    a.observaciones,
    a.temperatura::double precision AS temperatura,
    a.presion_arterial AS "presionArterial",
    a.frecuencia_cardiaca AS "frecuenciaCardiaca",
    a.peso::double precision AS peso,
    a.estatura::double precision AS estatura
`;

const filtroAccesoPaciente = campo => `
    (
        $2::integer IS NULL
        OR EXISTS (
            SELECT 1
            FROM public.medicos m
            WHERE m.usuario_id = $2
              AND m.estado = true
              AND (
                  EXISTS (
                      SELECT 1
                      FROM public.citas c
                      WHERE c.medico_id = m.id
                        AND c.paciente_id = ${campo}
                        AND c.estado NOT IN ('Cancelada', 'No asistió')
                  )
                  OR EXISTS (
                      SELECT 1
                      FROM public.atenciones h
                      WHERE h.medico_id = m.id
                        AND h.paciente_id = ${campo}
                  )
              )
        )
    )
`;

export const buscarPacienteHistorial = async (pacienteId, medicoUsuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            p.id,
            p.cedula,
            p.nombres,
            p.apellidos,
            p.estado
        FROM public.pacientes p
        WHERE p.id = $1
          AND ${filtroAccesoPaciente('p.id')};
        `,
        [pacienteId, medicoUsuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const listarAtencionesPaciente = async (
    pacienteId,
    medicoUsuarioId,
    limite,
    desplazamiento,
    cliente = pool
) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposAtencion}
        FROM public.atenciones a
        WHERE a.paciente_id = $1
          AND ${filtroAccesoPaciente('a.paciente_id')}
        ORDER BY a.fecha_atencion DESC, a.id DESC
        LIMIT $3 OFFSET $4;
        `,
        [pacienteId, medicoUsuarioId, limite, desplazamiento]
    );

    return resultado.rows;
};

export const contarAtencionesPaciente = async (pacienteId, medicoUsuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.atenciones a
        WHERE a.paciente_id = $1
          AND ${filtroAccesoPaciente('a.paciente_id')};
        `,
        [pacienteId, medicoUsuarioId]
    );

    return resultado.rows[0].total;
};

export const buscarAtencion = async (id, medicoUsuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposAtencion}
        FROM public.atenciones a
        WHERE a.id = $1
          AND ${filtroAccesoPaciente('a.paciente_id')};
        `,
        [id, medicoUsuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearCitaClinica = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            c.id,
            c.paciente_id AS "pacienteId",
            c.medico_id AS "medicoId",
            c.estado,
            m.usuario_id AS "medicoUsuarioId",
            m.estado AS "medicoActivo",
            p.estado AS "pacienteActivo"
        FROM public.citas c
        INNER JOIN public.medicos m
            ON m.id = c.medico_id
        INNER JOIN public.pacientes p
            ON p.id = c.paciente_id
        WHERE c.id = $1
        FOR UPDATE OF c;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const buscarMedicoClinico = async (usuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            m.id,
            m.usuario_id AS "usuarioId",
            m.estado
        FROM public.medicos m
        WHERE m.usuario_id = $1
          AND m.estado = true;
        `,
        [usuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const buscarAtencionPorCita = async (citaId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id
        FROM public.atenciones
        WHERE cita_id = $1;
        `,
        [citaId]
    );

    return resultado.rows[0] ?? null;
};

export const crearAtencion = async (cita, datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.atenciones (
            paciente_id,
            medico_id,
            cita_id,
            sintomas,
            diagnostico,
            tratamiento,
            observaciones,
            temperatura,
            presion_arterial,
            frecuencia_cardiaca,
            peso,
            estatura
        )
        VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11, $12
        )
        RETURNING id;
        `,
        [
            cita.pacienteId,
            cita.medicoId,
            cita.id,
            datos.sintomas,
            datos.diagnostico,
            datos.tratamiento,
            datos.observaciones,
            datos.temperatura,
            datos.presionArterial,
            datos.frecuenciaCardiaca,
            datos.peso,
            datos.estatura
        ]
    );

    return buscarAtencion(resultado.rows[0].id, null, cliente);
};

export const finalizarCitaAtendida = async (citaId, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.citas
        SET estado = 'Atendida'
        WHERE id = $1
          AND estado = 'En atención'
        RETURNING id, estado;
        `,
        [citaId]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearRectificaciones = async (atencionId, cliente) => {
    await cliente.query(
        `
        SELECT pg_advisory_xact_lock(57, $1::integer);
        `,
        [atencionId]
    );
};

export const listarRectificaciones = async (atencionIds, medicoUsuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            r.id,
            r.atencion_id AS "atencionId",
            r.usuario_id AS "usuarioId",
            r.motivo,
            r.datos_rectificados AS "datosRectificados",
            r.fecha_rectificacion AS "fechaRectificacion"
        FROM public.rectificaciones_atenciones r
        INNER JOIN public.atenciones a
            ON a.id = r.atencion_id
        WHERE r.atencion_id = ANY($1::integer[])
          AND ${filtroAccesoPaciente('a.paciente_id')}
        ORDER BY r.id ASC;
        `,
        [atencionIds, medicoUsuarioId]
    );

    return resultado.rows;
};

export const crearRectificacion = async (atencionId, usuarioId, datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.rectificaciones_atenciones (
            atencion_id,
            usuario_id,
            motivo,
            datos_rectificados
        )
        VALUES ($1, $2, $3, $4::jsonb)
        RETURNING
            id,
            atencion_id AS "atencionId",
            usuario_id AS "usuarioId",
            motivo,
            datos_rectificados AS "datosRectificados",
            fecha_rectificacion AS "fechaRectificacion";
        `,
        [atencionId, usuarioId, datos.motivo, JSON.stringify(datos.datosRectificados)]
    );

    return resultado.rows[0];
};

export const registrarAuditoriaClinica = async (
    usuarioId,
    accion,
    entidad,
    entidadId,
    cliente = pool
) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, $3, $4, 'EXITOSO');
        `,
        [usuarioId, accion, entidad, entidadId]
    );
};

export const buscarAntecedentesActuales = async (pacienteId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT
            ac.id,
            ac.paciente_id AS "pacienteId",
            ac.medico_id AS "medicoId",
            ac.usuario_id AS "usuarioId",
            CONCAT_WS(' ', m.nombres, m.apellidos) AS "medicoNombre",
            ac.antecedentes,
            ac.alergias,
            ac.motivo,
            ac.fecha_registro AS "fechaRegistro"
        FROM public.antecedentes_clinicos ac
        INNER JOIN public.medicos m ON m.id = ac.medico_id
        WHERE ac.paciente_id = $1
        ORDER BY ac.id DESC
        LIMIT 1;
        `,
        [pacienteId]
    );

    return resultado.rows[0] ?? null;
};

export const crearVersionAntecedentes = async (pacienteId, medicoId, usuarioId, datos, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.antecedentes_clinicos (
            paciente_id, medico_id, usuario_id, antecedentes, alergias, motivo
        )
        VALUES ($1, $2, $3, $4, $5, $6);
        `,
        [pacienteId, medicoId, usuarioId, datos.antecedentes, datos.alergias, datos.motivo]
    );

    return buscarAntecedentesActuales(pacienteId, cliente);
};
