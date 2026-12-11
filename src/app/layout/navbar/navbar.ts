import { Component, inject, input, output } from '@angular/core';

import { Router } from '@angular/router';
import { SesionService } from '../../core/services/sesion';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
})
export class Navbar {
  private router = inject(Router);
  private sesionService = inject(SesionService);

  readonly usuarioActual = this.sesionService.usuarioActual;

  readonly menuAbierto = input(false);

  readonly alternarMenu = output<void>();

  cambiarMenu(): void {
    this.alternarMenu.emit();
  }

  cerrarSesion(): void {
    this.sesionService.cerrarSesion();

    this.router.navigate(['/login'], {
      replaceUrl: true,
    });
  }
}
