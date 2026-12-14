import { Injectable, signal } from '@angular/core';

export type TipoNotificacion =
  | 'exito'
  | 'error'
  | 'advertencia'
  | 'informacion';

export interface Notificacion {
  id: number;
  tipo: TipoNotificacion;
  mensaje: string;
}

@Injectable({
  providedIn: 'root'
})
export class NotificacionesService {

  private contador = 0;

  private notificacionesSignal = signal<Notificacion[]>([]);

  readonly notificaciones =
    this.notificacionesSignal.asReadonly();

  mostrar(
    mensaje: string,
    tipo: TipoNotificacion = 'informacion',
    duracion = 5000
  ): void {

    const id = ++this.contador;

    this.notificacionesSignal.update(notificaciones => [
      ...notificaciones,
      { id, tipo, mensaje }
    ]);

    if (duracion > 0) {
      setTimeout(() => {
        this.eliminar(id);
      }, duracion);
    }
  }

  exito(mensaje: string): void {
    this.mostrar(mensaje, 'exito');
  }

  error(mensaje: string): void {
    this.mostrar(mensaje, 'error', 7000);
  }

  advertencia(mensaje: string): void {
    this.mostrar(mensaje, 'advertencia');
  }

  informacion(mensaje: string): void {
    this.mostrar(mensaje, 'informacion');
  }

  eliminar(id: number): void {
    this.notificacionesSignal.update(notificaciones =>
      notificaciones.filter(n => n.id !== id)
    );
  }

  limpiar(): void {
    this.notificacionesSignal.set([]);
  }
}