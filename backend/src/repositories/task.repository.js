import { pool } from '../database/pool.js';

const camposTarea = `
    t.id,
    t.tipo,
    t.clave_idempotencia AS "claveIdempotencia",
    t.datos,
    t.estado,
    t.intentos,
    t.max_intentos AS "maxIntentos",
    t.disponible_desde AS "disponibleDesde",
    t.bloqueado_hasta AS "bloqueadoHasta",
    t.token_bloqueo AS "tokenBloqueo",
    t.ultimo_error AS "ultimoError"
`;

export const encolarTarea = async (tipo, claveIdempotencia, datos, maxIntentos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.tareas_pendientes (
            tipo,
            clave_idempotencia,
            datos,
            max_intentos
        )
        VALUES ($1, $2, $3::jsonb, $4)
        ON CONFLICT (clave_idempotencia)
        DO NOTHING
        RETURNING id, estado;
        `,
        [tipo, claveIdempotencia, JSON.stringify(datos), maxIntentos]
    );

    return resultado.rows[0] ?? null;
};

export const buscarTareaPorClave = async (claveIdempotencia, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposTarea}
        FROM public.tareas_pendientes t
        WHERE t.clave_idempotencia = $1;
        `,
        [claveIdempotencia]
    );

    return resultado.rows[0] ?? null;
};

export const reclamarTarea = async (
    tokenBloqueo,
    segundosBloqueo,
    cliente = pool,
    tipos = null
) => {
    const resultado = await cliente.query(
        `
        WITH candidata AS (
            SELECT id
            FROM public.tareas_pendientes
            WHERE intentos < max_intentos
              AND (
                  $3::text[] IS NULL
                  OR tipo = ANY($3::text[])
              )
              AND (
                  (
                      estado = 'PENDIENTE'
                      AND disponible_desde <= clock_timestamp()
                  )
                  OR
                  (
                      estado = 'PROCESANDO'
                      AND bloqueado_hasta <= clock_timestamp()
                  )
              )
            ORDER BY disponible_desde, id
            LIMIT 1
            FOR UPDATE SKIP LOCKED
        )
        UPDATE public.tareas_pendientes AS tarea
        SET estado = 'PROCESANDO',
            intentos = tarea.intentos + 1,
            token_bloqueo = $1,
            bloqueado_hasta = clock_timestamp() +
                ($2::integer * INTERVAL '1 second')
        FROM candidata
        WHERE tarea.id = candidata.id
        RETURNING
            tarea.id,
            tarea.tipo,
            tarea.clave_idempotencia AS "claveIdempotencia",
            tarea.datos,
            tarea.estado,
            tarea.intentos,
            tarea.max_intentos AS "maxIntentos",
            tarea.disponible_desde AS "disponibleDesde",
            tarea.bloqueado_hasta AS "bloqueadoHasta",
            tarea.token_bloqueo AS "tokenBloqueo",
            tarea.ultimo_error AS "ultimoError"
        `,
        [tokenBloqueo, segundosBloqueo, tipos]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearTareaActiva = async (id, tokenBloqueo, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposTarea}
        FROM public.tareas_pendientes t
        WHERE t.id = $1
          AND t.estado = 'PROCESANDO'
          AND t.token_bloqueo = $2::uuid
          AND t.bloqueado_hasta > clock_timestamp()
        FOR UPDATE OF t;
        `,
        [id, tokenBloqueo]
    );

    return resultado.rows[0] ?? null;
};

export const renovarBloqueo = async (id, tokenBloqueo, segundosBloqueo, cliente = pool) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET bloqueado_hasta =
            clock_timestamp() +
            ($3::integer * INTERVAL '1 second')
        WHERE id = $1
          AND estado = 'PROCESANDO'
          AND token_bloqueo = $2::uuid
          AND bloqueado_hasta > clock_timestamp()
        RETURNING id;
        `,
        [id, tokenBloqueo, segundosBloqueo]
    );

    return resultado.rows[0] ?? null;
};

export const completarTarea = async (id, tokenBloqueo, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET
            estado = 'COMPLETADA',
            completado_en = clock_timestamp(),
            token_bloqueo = NULL,
            bloqueado_hasta = NULL,
            ultimo_error = NULL
        WHERE id = $1
          AND estado = 'PROCESANDO'
          AND token_bloqueo = $2::uuid
          AND bloqueado_hasta > clock_timestamp()
        RETURNING id, estado;
        `,
        [id, tokenBloqueo]
    );

    return resultado.rows[0] ?? null;
};

export const reprogramarTarea = async (id, tokenBloqueo, segundosEspera, ultimoError, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET
            estado = CASE
                WHEN intentos < max_intentos
                    THEN 'PENDIENTE'
                ELSE 'FALLIDA'
            END,
            disponible_desde =
                clock_timestamp() +
                ($3::integer * INTERVAL '1 second'),
            token_bloqueo = NULL,
            bloqueado_hasta = NULL,
            ultimo_error = $4
        WHERE id = $1
          AND estado = 'PROCESANDO'
          AND token_bloqueo = $2::uuid
          AND bloqueado_hasta > clock_timestamp()
        RETURNING id, estado;
        `,
        [id, tokenBloqueo, segundosEspera, ultimoError]
    );

    return resultado.rows[0] ?? null;
};

export const fallarTarea = async (id, tokenBloqueo, ultimoError, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET
            estado = 'FALLIDA',
            token_bloqueo = NULL,
            bloqueado_hasta = NULL,
            ultimo_error = $3
        WHERE id = $1
          AND estado = 'PROCESANDO'
          AND token_bloqueo = $2::uuid
          AND bloqueado_hasta > clock_timestamp()
        RETURNING id, estado;
        `,
        [id, tokenBloqueo, ultimoError]
    );

    return resultado.rows[0] ?? null;
};

export const recuperarTareasAgotadas = async (cliente = pool) => {
    const resultado = await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET
            estado = 'FALLIDA',
            bloqueado_hasta = NULL,
            token_bloqueo = NULL,
            ultimo_error = 'Limite de intentos alcanzado'
        WHERE estado = 'PROCESANDO'
          AND bloqueado_hasta <= clock_timestamp()
          AND intentos >= max_intentos
        RETURNING id;
        `
    );

    return resultado.rows;
};

export const encolarTareaDiferida = async (
    tipo,
    claveIdempotencia,
    datos,
    maxIntentos,
    segundosEspera,
    cliente
) => {
    const tarea = await encolarTarea(tipo, claveIdempotencia, datos, maxIntentos, cliente);

    if (!tarea) {
        return null;
    }

    await cliente.query(
        `
        UPDATE public.tareas_pendientes
        SET disponible_desde =
            clock_timestamp() + ($2::integer * INTERVAL '1 second')
        WHERE id = $1
          AND estado = 'PENDIENTE'
        `,
        [tarea.id, segundosEspera]
    );

    return tarea;
};

export const recuperarTareasSriAgotadas = async (tipos, cliente = pool) => {
    const resultado = await cliente.query(
        `
        WITH agotadas AS (
            SELECT id
            FROM public.tareas_pendientes
            WHERE estado = 'PROCESANDO'
              AND bloqueado_hasta <= clock_timestamp()
              AND intentos >= max_intentos
              AND tipo = ANY($1::text[])
            ORDER BY id
            LIMIT 25
            FOR UPDATE SKIP LOCKED
        )
        UPDATE public.tareas_pendientes AS tarea
        SET estado = 'FALLIDA',
            bloqueado_hasta = NULL,
            token_bloqueo = NULL,
            ultimo_error = 'TAREA_BLOQUEO_AGOTADO'
        FROM agotadas
        WHERE tarea.id = agotadas.id
        RETURNING tarea.id, tarea.tipo, tarea.datos
        `,
        [tipos]
    );

    return resultado.rows;
};
