import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { CitaApi, CitasApiService } from '../../../core/services/citas-api';

import { SesionService } from '../../../core/services/sesion';
import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-cita-detalle',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './cita-detalle.html',
  styleUrl: './cita-detalle.css',
})
export class CitaDetalle {
  private route = inject(ActivatedRoute);
  private citasService = inject(CitasApiService);
  private sesionService = inject(SesionService);

  cita = signal<CitaApi | null>(null);

  cargando = signal(true);
  mensajeError = signal('');

  permiteReprogramar = computed(() => {
    const cita = this.cita();
    const rol = this.sesionService.usuarioActual()?.rol;

    return (
      cita !== null &&
      (rol === 'Administrador' || rol === 'Recepción') &&
      ['Programada', 'Confirmada'].includes(cita.estado)
    );
  });

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    if (!Number.isSafeInteger(id) || id <= 0) {
      this.mensajeError.set('Identificador de cita inválido.');
      this.cargando.set(false);
      return;
    }

    this.citasService.obtenerCitaPorId(id).subscribe({
      next: (cita) => {
        this.cita.set(cita);
        this.cargando.set(false);
      },

      error: (error) => {
        this.mensajeError.set(mensajeErrorApi(error));
        this.cargando.set(false);
      },
    });
  }
}
