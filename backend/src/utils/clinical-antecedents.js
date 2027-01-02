import { AppError } from '../errors/app.error.js';

export const verificarCambioAntecedentes = (vigente, datos) => {
    if ((vigente?.id ?? null) !== datos.versionActual) {
        throw new AppError(
            'Los antecedentes fueron actualizados. Consulte la version vigente antes de guardar.',
            409,
            'ANTECEDENTES_VERSION_DESACTUALIZADA'
        );
    }

    if (
        (vigente?.antecedentes ?? null) === datos.antecedentes &&
        (vigente?.alergias ?? null) === datos.alergias
    ) {
        throw new AppError(
            'No se han realizado cambios en los antecedentes ni en las alergias',
            422,
            'ANTECEDENTES_SIN_CAMBIOS'
        );
    }
};
