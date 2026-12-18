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

| Ruta                                  | Pantalla                                                          |
| ------------------------------------- | ----------------------------------------------------------------- |
| `/login`                              | Inicio de sesión                                                  |
| `/dashboard`                          | Panel principal                                                   |
| `/datasets`                           | Catálogo de datasets                                              |
| `/datasets/new`                       | Registro de un dataset                                            |
| `/datasets/:id`                       | Detalle de un dataset                                             |
| `/datasets/:id/edit`                  | Edición de un dataset                                             |
| `/datasets/:id/versions/new`          | Registro de una versión de dataset                                |
| `/models`                             | Catálogo de modelos                                               |
| `/models/new`                         | Registro de un modelo                                             |
| `/models/:id`                         | Detalle de un modelo                                              |
| `/models/:id/edit`                    | Edición de un modelo                                              |
| `/models/:id/versions/new`            | Registro de una versión de modelo                                 |
| `/models/:id/metrics`                 | Métricas de un modelo (provisional)                               |
| `/integrations`                       | Prueba de integración del Sprint 0 (`/integration` redirige aquí) |
| `/settings`                           | Configuración de la organización y catálogos de etiquetas         |
| `/experiments`, `/users`              | Módulos provisionales                                             |

La ruta `/` y las rutas desconocidas abren el primer módulo permitido para el perfil (normalmente `/dashboard`). Cada ruta exige un permiso; ver [Permisos en la interfaz](#permisos-en-la-interfaz).

## Conexión con el backend

Las funcionalidades que dependen de Django requieren el backend activo en el puerto `8080`.

Para revisar el contrato de la API, abre Swagger UI en `http://localhost:8080/api/v1/docs/` o consulta el esquema en `/api/v1/schema/`.

El frontend utiliza los siguientes endpoints principales:

| Método         | Endpoint                                    | Uso                                         |
| -------------- | ------------------------------------------- | ------------------------------------------- |
| `GET`          | `/api/v1/auth/csrf/`                        | Inicializa la protección CSRF               |
| `POST`         | `/api/v1/auth/login/`                       | Inicia sesión                               |
| `POST`         | `/api/v1/auth/logout/`                      | Cierra sesión                               |
| `GET`          | `/api/v1/datasets/`                         | Lista datasets                              |
| `POST`         | `/api/v1/datasets/`                         | Crea un dataset                             |
| `GET`          | `/api/v1/datasets/:id/`                     | Obtiene un dataset                          |
| `GET`          | `/api/v1/datasets/:id/versions/`            | Lista versiones de un dataset               |
| `POST`         | `/api/v1/datasets/:id/versions/`            | Registra una versión de dataset             |
| `DELETE`       | `/api/v1/datasets/:id/versions/:versionId/` | Elimina una versión sin vínculos            |
| `GET`          | `/api/v1/datasets/:id/models/`              | Lista modelos que usan un dataset           |
| `PATCH`        | `/api/v1/datasets/:id/`                     | Actualiza un dataset                        |
| `DELETE`       | `/api/v1/datasets/:id/`                     | Elimina un dataset                          |
| `GET`          | `/api/v1/users/`                            | Lista investigadores disponibles            |
| `GET`          | `/api/v1/models/`                           | Lista modelos                               |
| `POST`         | `/api/v1/models/`                           | Crea un modelo                              |
| `GET`          | `/api/v1/models/:id/`                       | Obtiene un modelo                           |
| `PATCH`        | `/api/v1/models/:id/`                       | Actualiza un modelo                         |
| `DELETE`       | `/api/v1/models/:id/`                       | Elimina un modelo sin versiones registradas |
| `GET`          | `/api/v1/models/:id/versions/`              | Lista las versiones de un modelo            |
| `POST`         | `/api/v1/models/:id/versions/`              | Registra una versión de modelo              |
| `DELETE`       | `/api/v1/models/:id/versions/:versionId/`   | Elimina una versión sin vínculos            |
| `GET` y `POST` | `/api/v1/catalogs/:category/`               | Consulta y creación contextual de etiquetas |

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
- Las rutas desconocidas abren el primer módulo permitido y, sin sesión, terminan en `/login`.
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
- Consume los catálogos de tipo y estado. La creación contextual de etiquetas requiere permiso.
- Admite metadatos personalizados de texto, número, booleano, lista, objeto, nulo, fecha y fecha y hora. Los valores históricos conservan su tipo original. Fecha y hora requiere un desfase explícito o `Z`.
- Acepta una referencia externa HTTPS o S3 y muestra los errores de validación del formulario.
- Muestra errores de validación devueltos por la API.
- Crea con `POST /api/v1/datasets/` y actualiza con `PATCH /api/v1/datasets/:id/`.

Después de crear o actualizar, el usuario es redirigido al detalle del dataset.

## Detalle de dataset

La página `/datasets/:id` obtiene `GET /api/v1/datasets/:id/`, el historial con `GET /api/v1/datasets/:id/versions/` y los modelos vinculados con `GET /api/v1/datasets/:id/models/`.

- Muestra nombre, tipo, estado, investigador y fecha de registro.
- Muestra la descripción y los metadatos personalizados, incluidos los valores históricos migrados.
- En **Almacenamiento** muestra únicamente **Ubicación / referencia**. Los enlaces HTTPS válidos se pueden abrir y las referencias S3 se pueden copiar.
- Permite editar y eliminar el dataset.
- Incluye estados de carga, no encontrado, error con reintento y detalle.
- Los valores `null` o vacíos se muestran como “—”; un valor numérico `0` se conserva.
- El historial muestra la etiqueta exacta de la versión, fecha de registro, responsable, referencia y checksum cuando existe. Los perfiles con `dataset_versions.delete` pueden eliminar versiones sin vínculos con confirmación. Si aparece un vínculo antes de confirmar, la API devuelve `409` y el historial conserva la fila.
- Los modelos vinculados muestran el modelo, la versión, su estado, el uso del dataset (por ejemplo “Entrenamiento (v1) · Prueba (v2)”) y la fecha. El nombre del modelo enlaza a `/models/:id`.
- Ambas secciones paginan por cursor con “Cargar más”, indican cuando el dataset no tiene versiones o no lo usa ningún modelo e incluyen error con reintento sin ocultar el resto del detalle.
- Si la API de modelos vinculados no está disponible (404), la sección lo indica sin mostrar un error.

## Eliminación de datasets

La lista y el detalle muestran un diálogo de confirmación antes de eliminar.

- La operación usa `DELETE /api/v1/datasets/:id/`.
- Se muestra el nombre del dataset eliminado al completar la operación.
- Los errores 404, 400, 403 y 409 presentan mensajes específicos cuando corresponda.
- La tabla actualiza su lista local después de una eliminación correcta.

## Catálogo de modelos

La página `/models` obtiene `GET /api/v1/models/` con `MlModelService.list()`.

- Muestra nombre, slug, tipo, subtipo, responsable y fecha de registro.
- El nombre del responsable se obtiene de `/api/v1/users/` a partir de `owner_id`; si no está disponible se muestra “—”.
- Pagina por cursor: muestra 20 modelos y el botón “Cargar más” usa `next_cursor`.
- Incluye estados de carga, error con reintento y catálogo vacío.
- Ante un 403 de la API se muestra el mensaje devuelto por el backend.
- El botón “Registrar modelo” se muestra únicamente con `models.create`.

## Detalle de modelo

La página `/models/:id` obtiene `GET /api/v1/models/:id/` y el historial con `GET /api/v1/models/:id/versions/`.

- Muestra nombre, responsable, fecha de registro, slug, tipo, subtipo y descripción.
- El historial muestra versión, algoritmo, estado, fecha, métricas y uso de datasets por tipo.
- Envía el filtro `status_id` y lo conserva al cargar más versiones.
- Permite eliminar con confirmación las versiones sin vínculos. Las versiones vinculadas permanecen disponibles en el historial.
- “Editar modelo”, “Eliminar modelo” y “Nueva versión” requieren `models.update`, `models.delete` y `model_versions.create`.
- “Eliminar modelo” pide confirmación y vuelve al catálogo al completar el borrado. Si el modelo tiene versiones registradas, la API devuelve `409`, la pantalla explica el bloqueo y se conservan el modelo y sus versiones.
- Incluye estados de carga, no encontrado y error con reintento, tanto para el modelo como para el historial.

## Registro y edición de modelos

Las rutas `/models/new` y `/models/:id/edit` utilizan `ModelForm` y Reactive Forms.

- Permite registrar nombre, identificador (slug), tipo, subtipo, responsable y descripción.
- Usa catálogos dinámicos de tipo y subtipo. Computacional y Estadístico son tipos. Clasificación, Detección y Segmentación son ejemplos de subtipos. Cada selector de subtipo depende del tipo elegido.
- El responsable se selecciona a partir de `GET /api/v1/users/`; si la consulta falla, se deshabilita el selector.
- Valida campos obligatorios, longitudes y el formato del slug (minúsculas, números y guiones entre bloques).
- El slug es único y permanece deshabilitado durante la edición.
- Crea mediante `POST /api/v1/models/` y actualiza mediante `PATCH /api/v1/models/:id/`, sin modificar las versiones existentes.
- Muestra los errores de la API, incluidos los conflictos por slug duplicado y los errores de validación por campo.
- Bloquea los controles durante el guardado y evita envíos simultáneos.

Después de guardar, el usuario es redirigido al detalle del modelo.

## Registro de versiones de modelos

La ruta `/models/:id/versions/new` utiliza `ModelVersionForm` y registra versiones con `POST /api/v1/models/:id/versions/`.

- Solicita una etiqueta textual de versión y una referencia HTTPS o S3. Admite algoritmo, estado de catálogo y checksum SHA-256 opcional.
- Para referencias S3, el bucket debe estar autorizado por el backend.
- Permite vincular versiones específicas de datasets como entrenamiento, validación o prueba.
- Exige al menos una relación de entrenamiento y evita repetir la misma versión de dataset.
- El catálogo del selector utiliza paginación por página (`page`); las versiones de datasets utilizan cursor (`items` y `next_cursor`, con 20 elementos por página).
- Incluye estados de carga, vacío, error y reintento; descarta respuestas obsoletas si cambia el dataset seleccionado.
- Muestra errores de validación y conflictos devueltos por el backend, y bloquea los controles durante el registro.

El contrato de creación envía `version_label`, `artifact_uri` y `dataset_usages`, junto con `algorithm`, `status_id` y `checksum` cuando se informan. Cada relación contiene `dataset_version_id` y `usage_type`.

Ejemplo de referencia para la versión 1, si el bucket está autorizado:

```text
s3://biogestor-seed/models/boxdetection/v1/model.bin
```

Los buckets permitidos se configuran en el backend mediante `BIOGESTOR_DATASET_VERSION_S3_BUCKETS`. El formulario registra referencias externas. Si se informa un checksum, corresponde al archivo referenciado.

Para probar el flujo, usa un backend que incluya los cambios de `simplificar-dataset` y aplica sus migraciones. El formulario registra versiones nuevas.

Después de registrar una versión, se navega al detalle del modelo para consultar el historial actualizado.

## Permisos en la interfaz

Angular aplica los permisos efectivos que devuelven `POST /api/v1/auth/login/` y `GET /api/v1/auth/me/` en `permissions` (códigos `recurso.operación`) e `is_superuser`. El superusuario tiene todos los permisos. La autorización efectiva sigue en el backend (DRF): estas restricciones solo adaptan la interfaz.

- `AuthService.allows()` evalúa un código, una lista de códigos (se exigen todos, como en DRF) o el requisito de superusuario.
- `permissionGuard` protege cada ruta según `data.permission` y niega el acceso si la ruta no lo declara. Sin sesión redirige a `/login`; sin permiso, al primer módulo permitido del menú o a `/sin-acceso` si el perfil no tiene ninguno. Se ejecuta después de `authGuard`, por lo que conserva la restauración y la renovación de la sesión.
- La directiva `*appHasPermission` muestra una acción solo si el perfil tiene el permiso.
- El menú lateral muestra únicamente los módulos permitidos.
- Los formularios exigen además el permiso de consulta del módulo, porque cargan el registro y vuelven al catálogo o al detalle.
- Los detalles solo consultan los historiales permitidos y muestran como texto los enlaces a módulos que el perfil no puede abrir.

| Ruta                         | Permisos requeridos                                                               |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `/dashboard`                 | `dashboard.view`                                                                  |
| `/datasets`, `/datasets/:id` | `datasets.view`                                                                   |
| `/datasets/new`              | `datasets.view` y `datasets.create`                                               |
| `/datasets/:id/edit`         | `datasets.view` y `datasets.update`                                               |
| `/datasets/:id/versions/new` | `datasets.view` y `dataset_versions.create`                                       |
| `/models`, `/models/:id`     | `models.view`                                                                     |
| `/models/new`                | `models.view` y `models.create`                                                   |
| `/models/:id/edit`           | `models.view` y `models.update`                                                   |
| `/models/:id/versions/new`   | `models.view`, `model_versions.create`, `datasets.view` y `dataset_versions.view` |
| `/models/:id/metrics`        | `models.view` y `metric_definitions.view`                                         |
| `/experiments`               | `experiments.view`                                                                |
| `/integrations`              | `integrations.view`                                                               |
| `/users`, `/settings`        | Superusuario                                                                      |

| Contenido o acción                      | Permiso requerido                                  |
| --------------------------------------- | -------------------------------------------------- |
| Nuevo dataset                           | `datasets.create`                                  |
| Editar dataset                          | `datasets.update`                                  |
| Eliminar dataset                        | `datasets.delete`                                  |
| Historial de versiones del dataset      | `dataset_versions.view`                            |
| Nueva versión de dataset                | `dataset_versions.create`                          |
| Eliminar versión de dataset             | `dataset_versions.delete`                          |
| Modelos vinculados al dataset           | `model_versions.view`                              |
| Enlace al modelo vinculado              | `models.view`                                      |
| Registrar modelo                        | `models.create`                                    |
| Editar modelo                           | `models.update`                                    |
| Eliminar modelo                         | `models.delete`                                    |
| Historial de versiones del modelo       | `model_versions.view`                              |
| Nueva versión de modelo                 | Los mismos permisos que `/models/:id/versions/new` |
| Eliminar versión de modelo              | `model_versions.delete`                            |
| Enlace a las métricas del modelo        | `models.view` y `metric_definitions.view`          |
| Enlace al dataset usado por una versión | `datasets.view`                                    |
| Creación rápida de etiquetas            | `catalogs.create_inline`                           |

## Prueba de integración Sprint 0

La ruta `/integrations` permite verificar la comunicación con el backend mediante la pantalla de integración del Sprint 0.

El procedimiento detallado está disponible en [docs/integracion-sprint-0.md](docs/integracion-sprint-0.md).

## Estructura del proyecto

```text
src/app/
├── core/
│   ├── auth/
│   ├── layout/
│   │   ├── app-layout/
│   │   ├── sidebar/
│   │   └── navbar/
│   └── navigation/
├── shared/
│   ├── directives/
│   ├── pages/
│   │   ├── module-placeholder/
│   │   └── no-access/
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
│   │   ├── pages/model-form/
│   │   ├── pages/model-version-form/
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
