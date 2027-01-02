import { RolUsuario } from '../../shared/models/usuario.model';

export type ModuloSistema =
  | 'dashboard'
  | 'pacientes'
  | 'medicos'
  | 'citas'
  | 'historial'
  | 'usuarios'
  | 'facturacion'
  | 'cuenta';

export const PERMISOS_MODULOS: Record<
  ModuloSistema,
  readonly RolUsuario[]
> = {
  dashboard: [
    'Administrador',
    'Médico',
    'Recepción',
    'Facturación'
  ],

  cuenta: [
    'Administrador',
    'Médico',
    'Recepción',
    'Facturación'
  ],

  pacientes: [
    'Administrador',
    'Médico',
    'Recepción'
  ],

  medicos: [
    'Administrador',
    'Recepción'
  ],

  citas: [
    'Administrador',
    'Médico',
    'Recepción'
  ],

  historial: [
    'Administrador',
    'Médico'
  ],

  usuarios: [
    'Administrador'
  ],

  facturacion: [
    'Administrador',
    'Facturación'
  ]
};

export function tienePermiso(
  rol: RolUsuario | null | undefined,
  modulo: string
): boolean {

  if (!rol) {
    return false;
  }

  if (!Object.prototype.hasOwnProperty.call(
    PERMISOS_MODULOS,
    modulo
  )) {
    return false;
  }

  return PERMISOS_MODULOS[
    modulo as ModuloSistema
  ].includes(rol);
}