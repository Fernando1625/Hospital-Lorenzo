
# Hospital-Lorenzo

Sistema de gestión hospitalaria orientado a la administración
de pacientes, médicos, horarios, citas médicas, historial
clínico, facturación y usuarios.

## Estado del proyecto

Actualmente, el proyecto cuenta con un prototipo frontend
funcional desarrollado en Angular, con datos simulados y
servicios locales.

La integración con el backend y la base de datos se realizará
en la siguiente etapa de desarrollo.

## Tecnologías utilizadas

- Angular Core 22.3.3
- Angular CLI 22.3.1
- Angular Build 22.3.1
- TypeScript 6.0.3
- RxJS 7.8.2
- HTML
- CSS
- Angular Signals
- Angular Router
- Lazy Loading
- Git y GitHub

## Módulos implementados

### Autenticación
- Inicio y cierre de sesión.
- Validación de credenciales simuladas.
- Control de acceso según el rol.

### Dashboard
- Indicadores generales del sistema.
- Actualización reactiva de información.
- Accesos rápidos según los permisos del usuario.

### Pacientes
- Registro de pacientes.
- Consulta y edición de información.
- Activación y desactivación.
- Validación de datos.

### Médicos
- Registro y edición de médicos.
- Gestión de especialidades.
- Activación y desactivación.
- Administración de horarios médicos.

### Citas médicas
- Registro y reprogramación de citas.
- Validación de disponibilidad.
- Control de estados.
- Prevención de conflictos de horarios.

### Historial clínico
- Consulta del historial de pacientes.
- Registro de atenciones médicas.
- Registro de síntomas, diagnósticos y tratamientos.
- Vinculación de citas con atenciones médicas.

### Facturación
- Registro de comprobantes referenciales.
- Vinculación con atenciones médicas.
- Cálculo automático de subtotales y totales.
- Registro de pagos.
- Anulación de comprobantes pendientes.
- Consulta de detalles de facturación.

### Usuarios
- Registro y edición de usuarios.
- Administración de roles.
- Activación y desactivación.
- Control de permisos.

## Roles del sistema

| Módulo | Administrador | Médico | Recepción | Facturación |
|---|---|---|---|---|
| Dashboard | Sí | Sí | Sí | Sí |
| Pacientes | Sí | Sí | Sí | No |
| Médicos | Sí | No | Sí | No |
| Citas | Sí | Sí | Sí | No |
| Historial clínico | Sí | Sí | No | No |
| Facturación | Sí | No | No | Sí |
| Usuarios | Sí | No | No | No |

## Arquitectura del proyecto

    src/
    ├── app/
    │   ├── core/
    │   │   ├── config/
    │   │   ├── guards/
    │   │   ├── models/
    │   │   └── services/
    │   ├── features/
    │   │   ├── auth/
    │   │   ├── dashboard/
    │   │   ├── pacientes/
    │   │   ├── medicos/
    │   │   ├── citas/
    │   │   ├── historial/
    │   │   ├── facturacion/
    │   │   └── usuarios/
    │   ├── layout/
    │   ├── shared/
    │   ├── app.config.ts
    │   └── app.routes.ts
    ├── styles.css
    ├── index.html
    └── main.ts

## Instalación

Clonar el repositorio:

    git clone https://github.com/Fernando1625/Hospital-Lorenzo.git

Ingresar al directorio:

    cd Hospital-Lorenzo

Cambiar a la rama de desarrollo:

    git checkout develop

Instalar las dependencias:

    npm ci

## Ejecución

Iniciar el servidor de desarrollo:

    npx ng serve

Abrir en el navegador:

    http://localhost:4200

## Credenciales de demostración

| Usuario | Rol |
|---|---|
| admin | Administrador |
| medico01 | Médico |
| recepcion01 | Recepción |
| facturacion01 | Facturación |

Contraseña de demostración: demo1234

La cuenta de facturación debe encontrarse activa para
permitir el inicio de sesión.

Estas credenciales son exclusivamente de demostración.

## Compilación

Para generar la compilación del frontend:

    npx ng build

Los archivos generados se encuentran dentro del
directorio dist/Hospital-Lorenzo.

## Seguridad y dependencias

Para revisar las vulnerabilidades conocidas:

    npm audit

En la última revisión realizada no se detectaron
vulnerabilidades conocidas en las dependencias instaladas.

Esto no constituye una auditoría integral de seguridad.

## Control de versiones

- main: rama destinada a versiones estables.
- develop: rama de desarrollo e integración.

## Características adicionales

- Diseño adaptable a diferentes resoluciones.
- Notificaciones centralizadas.
- Protección de rutas mediante Guards.
- Gestión reactiva de información mediante Signals.
- Validaciones de formularios.
- Carga diferida de componentes.
- Separación de responsabilidades.

## Limitaciones actuales

- Los datos se almacenan temporalmente en memoria.
- No existe una conexión real con una base de datos.
- La autenticación y autorización son simuladas.
- Los comprobantes no tienen validez tributaria.
- No existe comunicación con un servidor backend.
- No se deben utilizar datos reales de pacientes.
- El sistema todavía no está preparado para producción.

## Próxima etapa

- Desarrollo del backend.
- Integración con PostgreSQL.
- Implementación de una API REST.
- Autenticación y autorización reales.
- Persistencia de información.
- Integración del frontend con el backend.
- Pruebas de seguridad.
- Preparación para el despliegue en producción.
