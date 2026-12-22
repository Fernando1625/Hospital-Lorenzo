# Hospital-Lorenzo

Sistema de gestión hospitalaria desarrollado como proyecto
académico, orientado a la administración de pacientes, médicos,
citas, historial clínico, facturación y usuarios.

## Estado del proyecto

La aplicación web cuenta con un frontend Angular integrado
con una API REST y una base de datos PostgreSQL.

El entorno de demostración se encuentra publicado en Internet.

## Aplicación publicada

- Frontend:
  https://hospital-lorenzo-frontend.onrender.com

- API REST:
  https://hospital-lorenzo-backend.onrender.com/api/v1

- Verificación del servicio:
  https://hospital-lorenzo-backend.onrender.com/api/v1/health

- Verificación de disponibilidad:
  https://hospital-lorenzo-backend.onrender.com/api/v1/health/ready

## Tecnologías utilizadas

- Angular y TypeScript.
- Node.js y Express.
- PostgreSQL.
- JSON Web Tokens (JWT).
- Bcrypt.
- Zod.
- OpenAPI.
- ESLint y Prettier.
- Git y GitHub.
- Render y Neon.

## Arquitectura

El sistema utiliza una arquitectura cliente-servidor.

    Frontend Angular
           |
        API REST
           |
    Node.js + Express
           |
      PostgreSQL

El backend está organizado mediante capas que separan
las rutas, controladores, servicios, repositorios,
validaciones y acceso a datos.

## Módulos implementados

- Autenticación y autorización.
- Dashboard.
- Gestión de usuarios.
- Gestión de pacientes.
- Gestión de médicos y especialidades.
- Horarios y disponibilidad.
- Citas médicas.
- Atenciones e historial clínico.
- Facturación y pagos.
- Facturación electrónica.
- Notas de crédito.
- Auditoría.

La autorización electrónica ante el SRI se encuentra
pendiente de validación en ambiente de pruebas.

## Roles del sistema

- Administrador.
- Médico.
- Recepción.
- Facturación.

Los permisos se verifican en el backend según el rol
y las reglas de cada operación.

## Estructura general

    Hospital-Lorenzo/
    ├── backend/
    │   ├── database/
    │   ├── resources/
    │   ├── scripts/
    │   ├── src/
    │   └── tests/
    ├── public/
    ├── src/
    ├── angular.json
    ├── package.json
    └── README.md

## Instalación local

Requisitos:

- Node.js 24.
- npm.
- PostgreSQL.
- Git.

Clonar el repositorio:

    git clone https://github.com/Fernando1625/Hospital-Lorenzo.git
    cd Hospital-Lorenzo

Instalar las dependencias del frontend:

    npm ci

Instalar las dependencias del backend:

    cd backend
    npm ci

Configurar las variables de entorno tomando como referencia
el archivo backend/.env.example.

En instalaciones nuevas, crear la base hospital_lorenzo
y el usuario hospital_backend, aplicar las migraciones
en orden y registrar los roles iniciales.

No volver a ejecutar migraciones sobre una base existente
sin comprobar previamente su estado.

## Ejecución local

Iniciar el backend desde su carpeta:

    npm run dev

En otra terminal, desde la raíz del proyecto:

    npm start

Abrir:

    http://localhost:4200

## Compilación para producción

Desde la raíz:

    npm run build -- --configuration production

## Pruebas y calidad

Desde la carpeta backend:

    npm run lint
    npm run format:check
    npm test
    npm run db:check

Se realizaron pruebas funcionales en el entorno publicado
sobre autenticación, pacientes, médicos, citas, atenciones,
facturación interna y auditoría.

También se comprobó la disponibilidad de la API mediante
cinco solicitudes exitosas, con un tiempo promedio
aproximado de 509 milisegundos.

Esta medición no constituye una prueba de carga completa.

## Despliegue

- Frontend: Render Static Site.
- Backend: Render Web Service.
- Base de datos: Neon PostgreSQL.

El entorno utiliza servicios gratuitos y puede presentar
demoras de reactivación después de periodos de inactividad.

## Seguridad

- Autenticación mediante JWT.
- Contraseñas almacenadas mediante hashes.
- Control de acceso por roles.
- Validación de entradas.
- Consultas SQL parametrizadas.
- Transacciones.
- Conexión cifrada con PostgreSQL.
- Configuración CORS.
- Limitación de solicitudes.
- Registro de auditoría.

Las credenciales, certificados, claves privadas y
respaldos no deben publicarse en el repositorio.

## Limitaciones actuales

- Entorno destinado exclusivamente a demostración académica.
- No utilizar información real de pacientes.
- Integración con el SRI pendiente de certificación.
- Envío automático de correos pendiente de configuración.
- Restauración integral del respaldo pendiente de validación.
- Integración y pruebas cruzadas de la aplicación móvil pendientes.
- Pruebas de carga completa pendientes.

## Control de versiones

- main: versión destinada al despliegue.
- develop: desarrollo e integración de cambios.

Las modificaciones se incorporan a main mediante
Pull Requests.