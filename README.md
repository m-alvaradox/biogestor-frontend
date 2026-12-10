# BioGestor Frontend

Frontend de BioGestor para gestionar datasets y recursos destinados a la investigación acuícola.

## Tecnologías

- Angular 22.2
- Componentes standalone
- Angular Router
- Angular Reactive Forms
- RxJS
- SCSS
- Vitest y Angular Unit Test Builder

## Requisitos

- Node.js `^22.22.3`, `^24.15.0` o `>=26.0.0`
- npm `11.16.0` recomendado
- Git
- Backend de BioGestor disponible en `http://localhost:8080`

Las versiones exactas de las dependencias están fijadas en `package.json` y `package-lock.json`.

## Instalación

Desde la raíz del proyecto:

```bash
npm ci
```

## Ejecución local

```bash
npm start
```

Abre `http://localhost:4200`. El servidor de desarrollo observa los cambios y actualiza la aplicación automáticamente.

El archivo `proxy.conf.json` redirige las solicitudes `/api/**` al backend en `http://localhost:8080`.

## Rutas disponibles

| Ruta                                                                      | Pantalla                                                          |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `/login`                                                                  | Inicio de sesión                                                  |
| `/dashboard`                                                              | Panel principal                                                   |
| `/datasets`                                                               | Catálogo de datasets                                              |
| `/datasets/new`                                                           | Registro de un dataset                                            |
| `/datasets/:id`                                                           | Detalle de un dataset                                             |
| `/datasets/:id/edit`                                                      | Edición de un dataset                                             |
| `/models`                                                                 | Catálogo de modelos                                               |
| `/models/:id`                                                             | Detalle de un modelo                                              |
| `/integrations`                                                           | Prueba de integración del Sprint 0 (`/integration` redirige aquí) |
| `/model-versions`, `/experiments`, `/observations`, `/users`, `/settings` | Módulos provisionales                                             |

La ruta `/` redirige a `/dashboard`. Las rutas desconocidas también redirigen al dashboard.

## Conexión con el backend

Las funcionalidades que dependen de Django requieren el backend activo en el puerto `8080`.

El frontend utiliza los siguientes endpoints principales:

| Método   | Endpoint                       | Uso                              |
| -------- | ------------------------------ | -------------------------------- |
| `GET`    | `/api/v1/auth/csrf/`           | Inicializa la protección CSRF    |
| `POST`   | `/api/v1/auth/login/`          | Inicia sesión                    |
| `POST`   | `/api/v1/auth/logout/`         | Cierra sesión                    |
| `GET`    | `/api/v1/datasets/`            | Lista datasets                   |
| `POST`   | `/api/v1/datasets/`            | Crea un dataset                  |
| `GET`    | `/api/v1/datasets/:id/`        | Obtiene un dataset               |
| `PATCH`  | `/api/v1/datasets/:id/`        | Actualiza un dataset             |
| `DELETE` | `/api/v1/datasets/:id/`        | Elimina un dataset               |
| `GET`    | `/api/v1/users/`               | Lista investigadores disponibles |
| `GET`    | `/api/v1/models/`              | Lista modelos                    |
| `GET`    | `/api/v1/models/:id/`          | Obtiene un modelo                |
| `GET`    | `/api/v1/models/:id/versions/` | Lista las versiones de un modelo |

## Autenticación

BioGestor utiliza autenticación propia mediante JWT con Django REST Framework y Simple JWT.

### Inicio de sesión

1. Angular solicita `GET /api/v1/auth/csrf/`.
2. El usuario introduce nombre de usuario y contraseña.
3. Angular envía las credenciales a `POST /api/v1/auth/login/`.
4. Django devuelve el access token y los datos del usuario.
5. Angular conserva el access token y el usuario solamente en memoria.
6. El interceptor HTTP incorpora el access token a las solicitudes protegidas.

**Limitación de intentos**

El backend aplica una política de throttling de cinco solicitudes de inicio de sesión por minuto por dirección IP.

Cuando se supera el límite, la API responde HTTP 429 Too Many Requests y el frontend muestra el mensaje:

> Demasiados intentos. Inténtalo más tarde.

El formulario permanece disponible para que el usuario pueda volver a intentar la autenticación cuando el backend lo permita.

La limitación se controla desde Django y no depende de validaciones locales del navegador.

### Cierre de sesión

El menú lateral permite cerrar sesión.

Angular solicita primero protección CSRF y después realiza `POST /api/v1/auth/logout/`. Si Django revoca correctamente la sesión, el frontend elimina el estado de autenticación y redirige a `/login`.

### Consideraciones de seguridad

- Los tokens no se guardan en `localStorage` ni `sessionStorage`.
- El access token se conserva únicamente en memoria.
- El refresh token se gestiona mediante una cookie HttpOnly.
- La protección CSRF utiliza la cookie `XSRF-TOKEN` y la cabecera `X-XSRF-TOKEN`.
- El interceptor agrega `Authorization: Bearer <token>` solo a solicitudes protegidas de `/api/v1/`.
- Las solicitudes públicas de autenticación no reciben el access token.

### Renovación y protección de rutas

- Las rutas de la aplicación usan `authGuard`. Si no hay sesión en memoria, por ejemplo tras recargar la página, el guard intenta restaurarla con `POST /api/v1/auth/refresh/` y `GET /api/v1/auth/me/`. Si no lo consigue, redirige a `/login`.
- Las rutas desconocidas redirigen a `/dashboard` y, sin sesión, terminan en `/login`.
- Cuando una solicitud protegida responde 401, el interceptor renueva el access token una sola vez y repite la solicitud original. Si la renovación falla, elimina el estado de autenticación y redirige a `/login`.
- Las solicitudes simultáneas que reciben 401 comparten una misma renovación.

## Catálogo de datasets

La página `/datasets` obtiene `GET /api/v1/datasets/` con `DatasetService.list()` y muestra la primera página devuelta por la API.

- Muestra nombre, tipo, investigador, fecha de registro y estado.
- Los tipos y estados se presentan en español mediante badges.
- Un estado vacío se muestra como “Sin estado”.
- Un dataset sin investigador muestra “—”.
- Permite ver, editar y eliminar un dataset.
- Incluye estados de carga, error con reintento y catálogo vacío.

La búsqueda, los filtros, el orden y la paginación todavía no están conectados.

## Registro y edición de datasets

Las rutas `/datasets/new` y `/datasets/:id/edit` usan `DatasetForm` y Reactive Forms.

- Permite registrar o modificar información básica y metadatos.
- Carga la lista de investigadores activos mediante `/api/v1/users/`.
- Genera campos específicos según el tipo de dataset.
- Permite agregar campos adicionales como pares clave/valor.
- Permite definir ubicación S3, formato, tamaño y cantidad de archivos.
- Valida campos obligatorios, longitudes, fechas futuras y valores numéricos negativos.
- Muestra errores de validación devueltos por la API.
- Crea con `POST /api/v1/datasets/` y actualiza con `PATCH /api/v1/datasets/:id/`.

Después de crear o actualizar, el usuario es redirigido al detalle del dataset.

## Detalle de dataset

La página `/datasets/:id` obtiene `GET /api/v1/datasets/:id/`.

- Muestra nombre, tipo, estado, investigador y fecha de registro.
- Muestra especie, granja, piscina, fecha de captura y metadatos específicos.
- Muestra ubicación S3, formato, tamaño formateado y cantidad de archivos.
- Permite editar y eliminar el dataset.
- Incluye estados de carga, no encontrado, error con reintento y detalle.
- Los valores `null` o vacíos se muestran como “—”; un valor numérico `0` se conserva.

## Eliminación de datasets

La lista y el detalle muestran un diálogo de confirmación antes de eliminar.

- La operación usa `DELETE /api/v1/datasets/:id/`.
- Se muestra el nombre del dataset eliminado al completar la operación.
- Los errores 404, 400, 403 y 409 presentan mensajes específicos cuando corresponda.
- La tabla actualiza su lista local después de una eliminación correcta.

## Catálogo de modelos

La página `/models` obtiene `GET /api/v1/models/` con `MlModelService.list()`.

- Muestra nombre, slug, tipo, categoría, responsable y fecha de registro.
- El nombre del responsable se obtiene de `/api/v1/users/` a partir de `owner_id`; si no está disponible se muestra “—”.
- Pagina por cursor: muestra 20 modelos y el botón “Cargar más” usa `next_cursor`.
- Incluye estados de carga, error con reintento y catálogo vacío.
- La API de modelos requiere un perfil administrador; ante un 403 se muestra el mensaje devuelto por la API.

## Detalle de modelo

La página `/models/:id` obtiene `GET /api/v1/models/:id/` y el historial con `GET /api/v1/models/:id/versions/`.

- Muestra nombre, responsable, fecha de registro, slug, tipo, categoría y descripción.
- El historial muestra versión, algoritmo, estado, fecha, métricas y uso de datasets por tipo.
- Permite filtrar las versiones por estado; el filtro se conserva al cargar más versiones.
- Incluye estados de carga, no encontrado y error con reintento, tanto para el modelo como para el historial.

## Prueba de integración Sprint 0

La ruta `/integrations` permite verificar la comunicación con el backend mediante la pantalla de integración del Sprint 0.

El procedimiento detallado está disponible en [docs/integracion-sprint-0.md](docs/integracion-sprint-0.md).

## Estructura del proyecto

```text
src/app/
├── core/
│   ├── auth/
│   └── layout/
│       ├── app-layout/
│       ├── sidebar/
│       └── navbar/
├── shared/
│   ├── pages/module-placeholder/
│   ├── pipes/file-size/
│   └── ui/
│       ├── badge/
│       ├── confirm-dialog/
│       └── stat-card/
├── features/
│   ├── auth/pages/login/
│   ├── dashboard/pages/dashboard/
│   ├── datasets/
│   │   ├── components/
│   │   ├── models/
│   │   ├── pages/dataset-list/
│   │   ├── pages/dataset-detail/
│   │   ├── pages/dataset-form/
│   │   └── services/
│   ├── models/
│   │   ├── components/
│   │   ├── models/
│   │   ├── pages/model-list/
│   │   ├── pages/model-detail/
│   │   └── services/
│   ├── users/services/
│   └── integration/
├── app.config.ts
└── app.routes.ts
```

`src/styles.scss` define variables CSS para la paleta de colores, radios, tipografía y ancho máximo de página. Los componentes reutilizan las clases globales `.page-header`, `.card`, `.btn-primary`, `.btn-secondary` y `.btn-danger`.

Las fuentes Plus Jakarta Sans y JetBrains Mono se sirven localmente desde `public/fonts/` sin solicitudes a terceros.

## Compilación

```bash
npm run build
```

Genera la aplicación de producción en `dist/biogestor-frontend/`.

## Pruebas y calidad

Ejecuta el conjunto completo de pruebas unitarias con cobertura:

```bash
npm test
```

Para una ejecución sin modo observador:

```bash
npm test -- --watch=false
```

El reporte HTML se genera en `coverage/biogestor-frontend/index.html`. Las métricas de sentencias, ramas, funciones y líneas deben alcanzar al menos el 70 %.

Comprobaciones disponibles:

```bash
npm run lint
npm run format:check
npm run format
npm run build
npm test -- --watch=false
```

## Integración continua

El flujo `.github/workflows/ci.yml` se ejecuta en Pull Requests y pushes hacia `develop` o `main`, y también admite ejecución manual.

Con Node.js 24, CI realiza:

1. Instalación limpia con `npm ci`.
2. Comprobación de formato con Prettier.
3. Análisis de código con ESLint.
4. Pruebas unitarias con cobertura y el umbral mínimo del 70 %.
5. Publicación del resumen y reporte de cobertura.
6. Compilación en modo producción.
7. Publicación de `dist/biogestor-frontend` como artefacto descargable.

## Contribución

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) para conocer las convenciones de ramas, commits, Pull Requests y revisión de código.
