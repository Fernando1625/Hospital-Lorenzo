import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { SesionService } from '../../core/services/sesion';

import {
  ModuloSistema,
  tienePermiso
} from '../../core/config/permisos';

interface OpcionMenu {
  titulo: string;
  ruta: string;
  icono: string;
  modulo: ModuloSistema;
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css'
})
export class Sidebar {

  private sesionService = inject(SesionService);

  readonly usuarioActual = this.sesionService.usuarioActual;

  private opciones: OpcionMenu[] = [
  {
    titulo: 'Panel principal',
    ruta: '/dashboard',
    icono: 'bi-grid-1x2',
    modulo: 'dashboard'
  },
  {
    titulo: 'Pacientes',
    ruta: '/pacientes',
    icono: 'bi-people',
    modulo: 'pacientes'
  },
  {
    titulo: 'Médicos',
    ruta: '/medicos',
    icono: 'bi-heart-pulse',
    modulo: 'medicos'
  },
  {
    titulo: 'Citas médicas',
    ruta: '/citas',
    icono: 'bi-calendar2-check',
    modulo: 'citas'
  },
  {
    titulo: 'Historial clínico',
    ruta: '/historial',
    icono: 'bi-clipboard2-pulse',
    modulo: 'historial'
  },
  {
    titulo: 'Gestión de usuarios',
    ruta: '/usuarios',
    icono: 'bi-person-gear',
    modulo: 'usuarios'
  },
  {
    titulo: 'Facturación',
    ruta: '/facturacion',
    icono: 'bi-receipt',
    modulo: 'facturacion'
  }
];

  readonly opcionesVisibles = computed(() => {

    const usuario = this.usuarioActual();

    if (!usuario || !usuario.estado) {
      return [];
    }

    return this.opciones.filter(opcion =>
      tienePermiso(usuario.rol, opcion.modulo)
    );
  });
}