export const cedulaValida = cedula => {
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
