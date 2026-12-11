import { Component, effect, inject, signal, DestroyRef } from '@angular/core';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { Navbar } from '../navbar/navbar';
import { Sidebar } from '../sidebar/sidebar';
import { SesionService } from '../../core/services/sesion';
import { Notificaciones } from '../../shared/components/notificaciones/notificaciones';

@Component({
  standalone: true,
  imports: [RouterOutlet, Navbar, Sidebar, Notificaciones],
  selector: 'app-main-layout',
  styleUrl: './main-layout.css',
  templateUrl: './main-layout.html',
})
export class MainLayout {
  private router = inject(Router);
  private sesionService = inject(SesionService);
  private destroyRef = inject(DestroyRef);

  readonly menuAbierto = signal(false);

  constructor() {
    effect(() => {
      if (!this.sesionService.sesionIniciada()) {
        this.sesionService.cerrarSesion();

        this.router.navigate(['/login'], {
          replaceUrl: true,
        });
      }
    });

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((evento) => {
      if (evento instanceof NavigationEnd) {
        this.cerrarMenu();
      }
    });
  }

  alternarMenu(): void {
    this.menuAbierto.update((estado) => !estado);
  }

  cerrarMenu(): void {
    this.menuAbierto.set(false);
  }
}
