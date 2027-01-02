import {
    Component,
    inject,
    signal,
    DestroyRef
} from '@angular/core';

import {
    FormBuilder,
    ReactiveFormsModule,
    Validators
} from '@angular/forms';

import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [ReactiveFormsModule],
    templateUrl: './login.html',
    styleUrl: './login.css'
})
export class Login {
    private readonly fb = inject(FormBuilder);
    private readonly router = inject(Router);
    protected readonly sesionService = inject(SesionService);
    private readonly destroyRef = inject(DestroyRef);

    readonly mostrarContrasena = signal(false);
    readonly cargando = signal(false);

    readonly mensajeError = signal(
        this.sesionService.avisoCierre()
    );

    readonly formulario = this.fb.nonNullable.group({
        nombreUsuario: [
            '',
            [
                Validators.required,
                Validators.maxLength(254)
            ]
        ],

        contrasena: ['', Validators.required]
    });

    constructor() {
        if (this.sesionService.sesionIniciada()) {
            void this.router.navigate(['/dashboard']);
        }
    }

    alternarContrasena(): void {
        this.mostrarContrasena.update(valor => !valor);
    }

    iniciarSesion(): void {
        if (this.cargando()) {
            return;
        }

        this.mensajeError.set('');

        if (this.formulario.invalid) {
            this.formulario.markAllAsTouched();

            this.mensajeError.set(
                'Ingrese su nombre de usuario y contraseña.'
            );

            return;
        }

        const datos = this.formulario.getRawValue();

        const identificador = datos.nombreUsuario.trim();

        if (!identificador) {
            this.mensajeError.set(
                'Ingrese un nombre de usuario o correo válido.'
            );

            return;
        }

        this.cargando.set(true);

        this.sesionService
            .iniciarSesion(
                identificador,
                datos.contrasena
            )
            .pipe(
                takeUntilDestroyed(this.destroyRef),

                finalize(() => {
                    this.cargando.set(false);
                })
            )
            .subscribe({
                next: () => {
                    void this.router.navigate(
                        ['/dashboard'],
                        { replaceUrl: true }
                    );
                },

                error: error => {
                    this.mensajeError.set(
                        mensajeErrorApi(error)
                    );

                    this.formulario.controls.contrasena.reset();
                }
            });
    }
}