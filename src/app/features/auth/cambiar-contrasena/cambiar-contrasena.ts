import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { Auth } from '../../../core/services/auth';
import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-cambiar-contrasena',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './cambiar-contrasena.html',
  styleUrl: './cambiar-contrasena.css',
})
export class CambiarContrasena {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly sesionService = inject(SesionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly procesando = signal(false);
  readonly mensajeError = signal('');

  readonly formulario = this.fb.nonNullable.group({
    contrasenaActual: ['', Validators.required],
    nuevaContrasena: ['', Validators.required],
    confirmarContrasena: ['', Validators.required],
  });

  guardar(): void {
    if (this.procesando()) {
      return;
    }

    this.mensajeError.set('');
    const { contrasenaActual, nuevaContrasena, confirmarContrasena } =
      this.formulario.getRawValue();

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.mensajeError.set('Complete todos los campos.');
      return;
    }

    if (new TextEncoder().encode(contrasenaActual).length > 72) {
      this.mensajeError.set('La contraseña actual supera el límite permitido.');
      return;
    }

    if (
      Array.from(nuevaContrasena).length < 15 ||
      new TextEncoder().encode(nuevaContrasena).length > 72 ||
      !nuevaContrasena.trim()
    ) {
      this.mensajeError.set(
        'La nueva contraseña debe tener al menos 15 caracteres, no superar 72 bytes y no estar compuesta solo por espacios.',
      );
      return;
    }

    if (nuevaContrasena === contrasenaActual) {
      this.mensajeError.set('La nueva contraseña debe ser diferente de la actual.');
      return;
    }

    if (nuevaContrasena !== confirmarContrasena) {
      this.mensajeError.set('Las contraseñas nuevas no coinciden.');
      return;
    }

    const version = this.sesionService.obtenerVersion();
    this.procesando.set(true);
    this.auth
      .cambiarContrasena(contrasenaActual, nuevaContrasena)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: () => {
          this.formulario.reset();
          if (this.sesionService.obtenerVersion() === version) {
            this.sesionService.confirmarCambioContrasena();
            void this.router.navigate(['/login'], { replaceUrl: true });
          }
        },
        error: (error) => {
          this.formulario.controls.contrasenaActual.reset();
          this.mensajeError.set(mensajeErrorApi(error));
        },
      });
  }
}
