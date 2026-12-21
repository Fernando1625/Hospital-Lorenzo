import { Component, inject, signal, DestroyRef } from '@angular/core';

import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { HttpErrorResponse } from '@angular/common/http';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { forkJoin, finalize, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { UsuariosService } from '../../../core/services/usuarios';
import { SesionService } from '../../../core/services/sesion';
import { NotificacionesService } from '../../../core/services/notificaciones';

import { RolUsuario } from '../../../shared/models/usuario.model';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-usuario-formulario',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './usuario-formulario.html',
  styleUrl: './usuario-formulario.css',
})
export class UsuarioFormulario {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly usuariosService = inject(UsuariosService);
  private readonly sesionService = inject(SesionService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly destroyRef = inject(DestroyRef);

  modoEdicion = false;
  usuarioId: number | null = null;

  readonly roles = signal<RolUsuario[]>([]);
  readonly cargando = signal(true);
  readonly procesando = signal(false);
  readonly usuarioNoEncontrado = signal(false);
  readonly estadoActual = signal(true);
  readonly errorCarga = signal('');
  readonly mensajeError = signal('');

  readonly contrasenaRestablecer = new FormControl('', {
    nonNullable: true,
  });

  readonly formulario = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    apellidos: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],

    nombreUsuario: [
      '',
      [
        Validators.required,
        Validators.minLength(4),
        Validators.maxLength(40),
        Validators.pattern(/^[a-zA-Z0-9._-]+$/),
      ],
    ],

    correo: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],

    rol: ['Recepción' as RolUsuario, Validators.required],

    contrasena: [''],
  });

  constructor() {
    const parametro = this.route.snapshot.paramMap.get('id');

    if (parametro !== null) {
      this.modoEdicion = true;

      const id = Number(parametro);

      if (!Number.isInteger(id) || id <= 0) {
        this.usuarioNoEncontrado.set(true);
        this.cargando.set(false);
        return;
      }

      this.usuarioId = id;
    } else {
      this.formulario.controls.contrasena.setValidators(Validators.required);

      this.formulario.controls.contrasena.updateValueAndValidity();
    }

    forkJoin({
      roles: this.usuariosService.listarRoles(),

      usuario:
        this.usuarioId !== null
          ? this.usuariosService.obtenerUsuarioPorId(this.usuarioId)
          : of(null),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe({
        next: (resultado) => {
          this.roles.set(resultado.roles);

          if (resultado.usuario) {
            this.formulario.patchValue(resultado.usuario);

            this.estadoActual.set(resultado.usuario.estado);

            if (resultado.usuario.id === this.sesionService.usuarioActual()?.id) {
              this.formulario.controls.rol.disable();
            }
          }
        },

        error: (error) => {
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.usuarioNoEncontrado.set(true);
          } else {
            this.errorCarga.set(mensajeErrorApi(error));
          }
        },
      });
  }

  private contrasenaValida(valor: string): boolean {
    return (
      Array.from(valor).length >= 15 &&
      new TextEncoder().encode(valor).length <= 72 &&
      valor.trim().length > 0
    );
  }

  guardarUsuario(): void {
    if (this.procesando() || this.cargando() || this.errorCarga() || this.usuarioNoEncontrado()) {
      return;
    }

    this.mensajeError.set('');

    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();

      this.mensajeError.set('Revise los campos obligatorios del formulario.');

      return;
    }

    const valores = this.formulario.getRawValue();

    const datos = {
      nombres: valores.nombres.trim(),
      apellidos: valores.apellidos.trim(),
      nombreUsuario: valores.nombreUsuario.trim().toLowerCase(),
      correo: valores.correo.trim().toLowerCase(),
      rol: valores.rol,
    };

    if (
      datos.nombres.length < 2 ||
      datos.apellidos.length < 2 ||
      !this.roles().includes(datos.rol)
    ) {
      this.mensajeError.set('Los datos del usuario no son válidos.');

      return;
    }

    if (!this.modoEdicion && !this.contrasenaValida(valores.contrasena)) {
      this.mensajeError.set(
        'La contraseña debe tener al menos 15 caracteres y no superar 72 bytes.',
      );

      return;
    }

    const solicitud =
      this.usuarioId !== null
        ? this.usuariosService.actualizarUsuario(this.usuarioId, datos)
        : this.usuariosService.registrarUsuario({
            ...datos,
            contrasena: valores.contrasena,
          });

    this.procesando.set(true);

    solicitud
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: (usuario) => {
          this.sesionService.actualizarPerfil(usuario);

          this.formulario.controls.contrasena.reset();

          this.notificaciones.exito('Los datos del usuario se guardaron correctamente.');

          void this.router.navigate(['/usuarios']);
        },

        error: (error) => {
          this.mensajeError.set(mensajeErrorApi(error));
        },
      });
  }

  puedeRestablecer(): boolean {
    return this.usuarioId !== null && this.usuarioId !== this.sesionService.usuarioActual()?.id;
  }

  restablecerContrasena(): void {
    if (this.usuarioId === null || !this.puedeRestablecer() || this.procesando()) {
      return;
    }

    const contrasena = this.contrasenaRestablecer.value;

    if (!this.contrasenaValida(contrasena)) {
      this.notificaciones.error(
        'La contraseña debe tener al menos 15 caracteres y no superar 72 bytes.',
      );

      return;
    }

    this.procesando.set(true);

    this.usuariosService
      .restablecerContrasena(this.usuarioId, contrasena)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.procesando.set(false)),
      )
      .subscribe({
        next: () => {
          this.contrasenaRestablecer.reset();

          this.notificaciones.exito('Contraseña restablecida correctamente.');
        },

        error: (error) => {
          this.notificaciones.error(mensajeErrorApi(error));
        },
      });
  }
}
