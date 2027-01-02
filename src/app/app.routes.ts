import { Routes } from '@angular/router';

import { autGuard } from './core/guards/aut-guard';
import { roleGuard } from './core/guards/role-guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },

  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },

  {
    path: '',
    canActivate: [autGuard],
    canActivateChild: [autGuard, roleGuard],

    loadComponent: () => import('./layout/main-layout/main-layout').then((m) => m.MainLayout),

    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },

      {
        path: 'cuenta',
        loadComponent: () =>
          import('./features/auth/cambiar-contrasena/cambiar-contrasena').then(
            (m) => m.CambiarContrasena,
          ),
      },

      {
        path: 'pacientes',
        loadComponent: () =>
          import('./features/pacientes/pacientes-lista/pacientes-lista').then(
            (m) => m.PacientesLista,
          ),
      },

      {
        path: 'pacientes/nuevo',
        loadComponent: () =>
          import('./features/pacientes/paciente-formulario/paciente-formulario').then(
            (m) => m.PacienteFormulario,
          ),
      },

      {
        path: 'pacientes/:id/editar',
        loadComponent: () =>
          import('./features/pacientes/paciente-formulario/paciente-formulario').then(
            (m) => m.PacienteFormulario,
          ),
      },

      {
        path: 'pacientes/:id',
        loadComponent: () =>
          import('./features/pacientes/paciente-detalle/paciente-detalle').then(
            (m) => m.PacienteDetalle,
          ),
      },

      {
        path: 'medicos',
        loadComponent: () =>
          import('./features/medicos/medico-lista/medico-lista').then((m) => m.MedicosLista),
      },

      {
        path: 'medicos/especialidades',
        loadComponent: () =>
          import('./features/medicos/especialidades-lista/especialidades-lista').then(
            (m) => m.EspecialidadesLista,
          ),
      },

      {
        path: 'medicos/nuevo',
        loadComponent: () =>
          import('./features/medicos/medico-formulario/medico-formulario').then(
            (m) => m.MedicoFormulario,
          ),
      },

      {
        path: 'medicos/:id/editar',
        loadComponent: () =>
          import('./features/medicos/medico-formulario/medico-formulario').then(
            (m) => m.MedicoFormulario,
          ),
      },

      {
        path: 'medicos/:id/horarios',
        loadComponent: () =>
          import('./features/medicos/medico-horarios/medico-horarios').then(
            (m) => m.MedicoHorarios,
          ),
      },

      {
        path: 'medicos/:id',
        loadComponent: () =>
          import('./features/medicos/medico-detalle/medico-detalle').then((m) => m.MedicoDetalle),
      },

      {
        path: 'citas',
        loadComponent: () =>
          import('./features/citas/citas-lista/citas-lista').then((m) => m.CitasLista),
      },

      {
        path: 'citas/nueva',
        loadComponent: () =>
          import('./features/citas/cita-formulario/cita-formulario').then((m) => m.CitaFormulario),
      },

      {
        path: 'citas/:id/editar',
        loadComponent: () =>
          import('./features/citas/cita-formulario/cita-formulario').then((m) => m.CitaFormulario),
      },

      {
        path: 'citas/:id',
        loadComponent: () =>
          import('./features/citas/cita-detalle/cita-detalle').then((m) => m.CitaDetalle),
      },

      {
        path: 'historial',
        loadComponent: () =>
          import('./features/historial/historial-lista/historial-lista').then(
            (m) => m.HistorialLista,
          ),
      },

      {
        path: 'historial/:id/nueva-atencion',
        loadComponent: () =>
          import('./features/historial/atencion-formulario/atencion-formulario').then(
            (m) => m.AtencionFormulario,
          ),
      },

      {
        path: 'historial/:id/atenciones/:atencionId',
        loadComponent: () =>
          import('./features/historial/atencion-detalle/atencion-detalle').then(
            (m) => m.AtencionDetalle,
          ),
      },

      {
        path: 'historial/:id',
        loadComponent: () =>
          import('./features/historial/historial-detalle/historial-detalle').then(
            (m) => m.HistorialDetalle,
          ),
      },

      {
        path: 'usuarios',
        loadComponent: () =>
          import('./features/usuarios/usuarios-lista/usuarios-lista').then((m) => m.UsuariosLista),
      },

      {
        path: 'usuarios/nuevo',
        loadComponent: () =>
          import('./features/usuarios/usuario-formulario/usuario-formulario').then(
            (m) => m.UsuarioFormulario,
          ),
      },

      {
        path: 'usuarios/:id/editar',
        loadComponent: () =>
          import('./features/usuarios/usuario-formulario/usuario-formulario').then(
            (m) => m.UsuarioFormulario,
          ),
      },

      {
        path: 'facturacion',
        loadComponent: () =>
          import('./features/facturacion/facturas-lista/facturas-lista').then(
            (m) => m.FacturasLista,
          ),
      },

      {
        path: 'facturacion/nueva',
        loadComponent: () =>
          import('./features/facturacion/facturas-formulario/facturas-formulario').then(
            (m) => m.FacturaFormulario,
          ),
      },

      {
        path: 'facturacion/:id/electronica',
        loadComponent: () =>
          import('./features/facturacion/factura-electronica/factura-electronica').then(
            (m) => m.FacturaElectronica,
          ),
      },

      {
        path: 'facturacion/:id',
        loadComponent: () =>
          import('./features/facturacion/facturas-detalle/facturas-detalle').then(
            (m) => m.FacturaDetalle,
          ),
      },
    ],
  },

  {
    path: '**',
    redirectTo: 'login',
  },
];
