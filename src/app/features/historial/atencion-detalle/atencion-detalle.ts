import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { HistorialService } from '../../../core/services/historial';
import { PacientesService } from '../../../core/services/pacientes';
import { MedicosService } from '../../../core/services/medicos';
import { CitasService } from '../../../core/services/citas';
import { NotificacionesService } from '../../../core/services/notificaciones';

@Component({
  selector: 'app-atencion-detalle',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './atencion-detalle.html',
  styleUrl: './atencion-detalle.css',
})
export class AtencionDetalle {
  private route = inject(ActivatedRoute);
  private historialService = inject(HistorialService);
  private pacientesService = inject(PacientesService);
  private medicosService = inject(MedicosService);
  private citasService = inject(CitasService);
  private notificaciones = inject(NotificacionesService);

  // Obtener los identificadores desde la URL
  pacienteId = Number(this.route.snapshot.paramMap.get('id'));

  atencionId = Number(this.route.snapshot.paramMap.get('atencionId'));

  // Buscar la atención
  private atencionEncontrada = this.historialService.obtenerAtencionPorId(this.atencionId);

  // Verificar que la atención pertenece al paciente
  atencion =
    this.atencionEncontrada?.pacienteId === this.pacienteId ? this.atencionEncontrada : undefined;

  // Obtener el paciente
  paciente = this.atencion
    ? this.pacientesService.obtenerPacientePorId(this.pacienteId)
    : undefined;

  // Obtener el médico responsable
  medico = this.atencion
    ? this.medicosService.obtenerMedicoPorId(this.atencion.medicoId)
    : undefined;

  // Obtener la cita relacionada, cuando exista
  cita =
    this.atencion?.citaId != null
      ? this.citasService.obtenerCitaPorId(this.atencion.citaId)
      : undefined;

  // Formatear mediciones opcionales
  mostrarMedicion(valor: number | string | null, unidad = ''): string {
    if (valor === null || valor === '') {
      return 'No registrado';
    }

    return `${valor}${unidad ? ' ' + unidad : ''}`;
  }

  // Mensajes del resultado de la operación
  mensajeOperacion = '';
  errorOperacion = '';

  // Consultar el estado actual de la cita
  get citaActual() {
    return this.atencion?.citaId != null
      ? this.citasService.obtenerCitaPorId(this.atencion.citaId)
      : undefined;
  }

  // Determinar si puede finalizarse la atención
  get puedeFinalizar(): boolean {
    return (
      this.citaActual?.estado === 'En atención' &&
      this.atencion?.citaId != null &&
      this.historialService.tieneAtencionRegistrada(this.atencion.citaId)
    );
  }

  // Completar la atención médica
  finalizarAtencion(): void {
  this.mensajeOperacion = '';
  this.errorOperacion = '';

  if (!this.puedeFinalizar || !this.atencion?.citaId) {
    this.notificaciones.advertencia(
      'La atención no puede finalizarse en su estado actual.'
    );
    return;
  }

  const resultado =
    this.historialService.finalizarAtencion(this.atencion.citaId);

  if (resultado) {
    this.notificaciones.exito(
      'La atención fue finalizada correctamente.'
    );
  } else {
    this.notificaciones.error(
      'No se pudo finalizar la atención médica.'
    );
  }
}
}
