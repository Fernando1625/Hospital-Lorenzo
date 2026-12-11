import { Component, inject } from '@angular/core';

import {
  NotificacionesService,
  TipoNotificacion
} from '../../../core/services/notificaciones';

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  templateUrl: './notificaciones.html',
  styleUrl: './notificaciones.css'
})
export class Notificaciones {

  private servicio = inject(NotificacionesService);

  readonly notificaciones = this.servicio.notificaciones;

  readonly titulos: Record<TipoNotificacion, string> = {
    exito: 'Operación exitosa',
    error: 'Error',
    advertencia: 'Advertencia',
    informacion: 'Información'
  };

  readonly iconos: Record<TipoNotificacion, string> = {
    exito: '✓',
    error: '!',
    advertencia: '!',
    informacion: 'i'
  };

  cerrar(id: number): void {
    this.servicio.eliminar(id);
  }
}