BEGIN;

CREATE TABLE public.autorizaciones_correo_pruebas (
    factura_id INTEGER PRIMARY KEY,
    comprobante_id INTEGER NOT NULL UNIQUE,
    usuario_id INTEGER NOT NULL,
    ambiente SMALLINT NOT NULL DEFAULT 1,
    destinatario VARCHAR(254) NOT NULL,
    fecha_autorizacion TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT fk_aut_correo_factura
        FOREIGN KEY (factura_id) REFERENCES public.facturas(id) ON DELETE RESTRICT,
    CONSTRAINT fk_aut_correo_comprobante
        FOREIGN KEY (comprobante_id) REFERENCES public.comprobantes_electronicos(id) ON DELETE RESTRICT,
    CONSTRAINT fk_aut_correo_usuario
        FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE RESTRICT,
    CONSTRAINT chk_aut_correo_ambiente
        CHECK (ambiente = 1),
    CONSTRAINT chk_aut_correo_destinatario
        CHECK (
            length(destinatario) BETWEEN 3 AND 254
            AND destinatario = lower(btrim(destinatario))
            AND strpos(destinatario, '@') > 1
        )
);

COMMIT;
