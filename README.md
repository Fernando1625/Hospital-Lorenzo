# Hospital-Lorenzo

Sistema web de gestión hospitalaria desarrollado para administrar
pacientes, médicos, especialidades, horarios, citas, historial
clínico, facturación y usuarios.

## Tecnologías

- Angular y TypeScript.
- Node.js 24 y Express.
- PostgreSQL.
- RxJS y Angular Signals.
- JWT y bcryptjs.
- Zod.
- OpenAPI.
- Vitest y Node Test Runner.
- ESLint y Prettier.

## Módulos implementados

- Autenticación y gestión de sesiones.
- Administración de usuarios y roles.
- Gestión de pacientes.
- Gestión de médicos y especialidades.
- Administración de horarios.
- Gestión de citas médicas.
- Historial clínico y atenciones.
- Facturación interna y registro de pagos.
- Integración de facturación electrónica con el SRI.
- Generación de XML y RIDE.
- Procesamiento de tareas y envío de correo electrónico.
- Dashboard y auditoría de operaciones.

## Arquitectura

El frontend Angular consume una API REST desarrollada con
Node.js y Express.

El backend se organiza mediante rutas, controladores,
servicios, repositorios, validadores y middlewares.

PostgreSQL mantiene la persistencia y las restricciones de
integridad de la información.

## Roles

- Administrador.
- Médico.
- Recepción.
- Facturación.

El acceso a los recursos se controla mediante autenticación,
autorización y restricciones según el rol y la operación.

## Instalación

Desde la carpeta principal:

```powershell
npm ci
cd backend
npm ci
```

## Configuración de la base de datos

Crear una base de datos PostgreSQL denominada:

```text
hospital_lorenzo
```

Para una instalación nueva, ejecutar las migraciones de
`backend/database/migrations` en orden numérico.

Ejecutar posteriormente la semilla `001_roles.sql`.

Los datos de prueba deben utilizarse exclusivamente en
entornos de desarrollo.

No volver a ejecutar las migraciones sobre una base de
datos ya inicializada sin comprobar su estado.

## Variables de entorno

Crear el archivo `backend/.env` a partir de `.env.example`.

Configurar la conexión a PostgreSQL, las credenciales
de autenticación y las variables correspondientes al entorno.

El archivo `.env` no debe publicarse en el repositorio.

## Ejecución

Terminal 1:

```powershell
cd backend
npm run db:check
npm run dev
```

Terminal 2, desde la carpeta principal:

```powershell
npm start
```

Frontend:

```text
http://localhost:4200
```

API REST:

```text
http://localhost:3000/api/v1
```

## Pruebas

Backend:

```powershell
npm run lint
npm run format:check
npm test
npm run db:check
```

Frontend:

```powershell
npm run build
npm test -- --watch=false
```

## Facturación electrónica

El sistema incorpora funcionalidades para la generación,
firma, procesamiento y seguimiento de comprobantes electrónicos.

La integración externa requiere configuración del emisor,
certificado de firma electrónica y credenciales correspondientes.

El ambiente implementado para el SRI es el de pruebas.

La autorización externa y el envío real de correos deben
validarse antes de considerar operativa la integración tributaria.

## Seguridad

- Contraseñas almacenadas mediante hash.
- Autenticación mediante tokens y sesiones.
- Autorización según roles.
- Validación de entradas.
- Consultas SQL parametrizadas.
- Transacciones de base de datos.
- Auditoría de operaciones.
- Protección de archivos de configuración y certificados.

No publicar contraseñas, tokens, certificados privados
ni respaldos con información de pacientes.

## Control de versiones

- `main`: versiones estables.
- `develop`: desarrollo e integración de funcionalidades.