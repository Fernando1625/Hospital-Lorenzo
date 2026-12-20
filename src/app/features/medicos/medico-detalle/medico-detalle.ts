import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { MedicoApi, MedicosApiService } from '../../../core/services/medicos-api';

import { mensajeErrorApi } from '../../../core/config/api';

@Component({
  selector: 'app-medico-detalle',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './medico-detalle.html',
  styleUrl: './medico-detalle.css',
})
export class MedicoDetalle {
  private route = inject(ActivatedRoute);
  private medicosService = inject(MedicosApiService);

  medico = signal<MedicoApi | null>(null);
  cargando = signal(true);
  mensajeError = signal('');

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    if (!Number.isSafeInteger(id) || id <= 0) {
      this.mensajeError.set('Identificador de médico inválido.');
      this.cargando.set(false);
      return;
    }

    this.medicosService.obtenerMedicoPorId(id).subscribe({
      next: (medico) => {
        this.medico.set(medico);
        this.cargando.set(false);
      },

      error: (error) => {
        this.mensajeError.set(mensajeErrorApi(error));
        this.cargando.set(false);
      },
    });
  }
}
