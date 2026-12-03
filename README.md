# Pre-Grado UNHEVAL

Código de la web de gestión de tesis e investigación. La copia incluye el frontend, la API y el esquema SQL de la demostración y del espacio piloto. Los registros de la web publicada se mantienen en su base de datos.

## Ejecutar en Visual Studio Code (Windows)

1. Instala **Node.js 24** y **Git**.
2. Descomprime el ZIP. En Visual Studio Code, abre la carpeta `Pre-Grado-UNHEVAL`.
3. Abre **Terminal → Nueva terminal** y ejecuta:

   ```powershell
   npm.cmd start
   ```

4. Entra a [http://127.0.0.1:8000](http://127.0.0.1:8000). En **Cuentas de demostración**, selecciona un perfil y pulsa **Ingresar**.
5. Para detener el servidor, pulsa **Ctrl+C**.

La base SQLite se crea en `base-de-datos/data/pregrado.sqlite`. Las migraciones de `base-de-datos/migraciones/` se aplican automáticamente al iniciar. Los datos persisten al reiniciar la aplicación y la base empieza vacía. El proyecto usa módulos integrados en Node.js y no requiere instalar dependencias npm.

Si el puerto 8000 está ocupado, usa `$env:PREGRADO_PORT = "8010"` antes de iniciar y abre `http://127.0.0.1:8010`.

## Probar el espacio piloto

Abre [http://127.0.0.1:8000/piloto.html](http://127.0.0.1:8000/piloto.html). El servidor local inicia como `admin@local.test` para habilitar cuentas ficticias. Para actuar como una cuenta de otro rol, habilítala en Administración, detén el servidor y reinícialo con su correo:

```powershell
$env:PREGRADO_LOCAL_ACCOUNT = "estudiante@local.test"
npm.cmd start
```

Para volver a Administración, detén el servidor, ejecuta `Remove-Item Env:PREGRADO_LOCAL_ACCOUNT` y vuelve a iniciarlo. Prueba con documentos ficticios. El servidor local inyecta identidades de desarrollo y escucha únicamente en la computadora en la que se ejecuta.

## Subir el código a GitHub

Crea un repositorio **privado y vacío** en tu cuenta de GitHub. En la terminal de la carpeta del proyecto, sustituye `TU-USUARIO` en la URL y ejecuta:

```powershell
git init -b main
git add .
git commit -m "Versión inicial de Pre-Grado UNHEVAL"
git remote add origin https://github.com/TU-USUARIO/pre-grado-unheval.git
git push -u origin main
```

Git solicitará autenticación si aún no has iniciado sesión. `.gitignore` excluye la base local, los archivos de entorno y la compilación. GitHub guarda el código. Para publicar la aplicación con su API y base de datos se necesita un servicio de alojamiento.

## Estructura

| Carpeta | Contenido |
|---|---|
| `frontend/` | Pantallas, estilos, JavaScript e imágenes |
| `backend/` | API, permisos, compilación y servidor local |
| `base-de-datos/` | Migraciones SQL y carpeta de datos generada al arrancar |

La web publicada usa Cloudflare D1. Esta copia usa SQLite local con el mismo esquema. Una futura migración a PostgreSQL o MySQL requiere adaptar el esquema y la capa de acceso a datos.


## Conservar tu base de la versión anterior

Detén el servidor anterior con **Ctrl+C**. Antes de arrancar esta copia, crea la
carpeta `base-de-datos/data` dentro de ella y copia allí
`data/pregrado.sqlite` de la carpeta anterior. Si quedan archivos
`pregrado.sqlite-wal` o `pregrado.sqlite-shm`, conserva una copia de la carpeta
anterior y vuelve a cerrar todos los procesos que usen SQLite antes de copiar la
base. Si ya hay datos en la nueva carpeta, conserva ambas bases por separado
para evitar reemplazarlas accidentalmente.

## Probar la alerta simulada para Jurado

En `/piloto.html`, Administración habilita cuentas ficticias de Estudiante,
Secretaría, Asesoría y Jurado. Para cambiar de cuenta se usa
`PREGRADO_LOCAL_ACCOUNT`, como se indica arriba.

1. Estudiante crea un expediente y adjunta dos PDF ficticios: borrador y comprobante.
2. Secretaría asigna un asesor y un jurado, y deriva el expediente a Asesoría.
3. Asesoría da conformidad y elige **Para jurado**.
4. Secretaría o Administración entra a **Ver notificaciones de Jurado**.

El historial muestra el destinatario, expediente y texto del correo con estado
**Simulada**. El backend usa una plantilla y registra como máximo una alerta por
expediente y jurado. No se envían correos ni WhatsApp. Los expedientes que ya
estaban en esa etapa antes de instalar la función no generan avisos retroactivos.

## Documentación

[Descargar manual de usuario - Pregrado UNHEVAL](documentacion/Manual_de_Usuario.docx)


## 📚 Documentación del proyecto

Sistema de Gestión de Tesis de Pregrado UNHEVAL  
Facultad de Psicología  
Universidad Nacional Hermilio Valdizán

La documentación permite comprender, utilizar, instalar,
administrar y mantener el sistema informático.

| N.º | Entregable | Descripción | Archivo |
|---|---|---|---|
| 01 | Manual de usuario | Guía de uso de los módulos y funciones del sistema. | [Descargar Word](documentacion/Manual-de-usuario-Pre-Grado-UNHEVAL-con-indice.docx) |
| 02 | Manual de administrador | Gestión de usuarios, roles, permisos y mantenimiento. | [Descargar Word](documentacion/Manual-de-administrador-Pregrado-UNHEVAL.docx) |
| 03 | Manual de configuración e instalación | Requisitos, instalación y ejecución del sistema. | [Descargar Word](documentacion/Manual-de-configuracion-e-instalacion-Pregrado-UNHEVAL.docx) |
| 04 | Código fuente | Archivos del frontend, backend y base de datos. | [Descargar ZIP](https://github.com/rodriii-hasss/pre-grado-unheval/archive/refs/heads/main.zip) |
| 05 | Diccionario de datos | Descripción de tablas, campos y relaciones. | [Descargar Word](documentacion/Diccionario-de-datos-Pregrado-UNHEVAL-Ampliado.docx) · [Descargar Excel](Documentacion/Diccionario-de-datos-Pregrado-UNHEVAL-Ampliado.xlsx) |
| 06 | Script de base de datos | Código SQL para crear la estructura de la base de datos. | [Descargar Word](documentacion/Script-de-base-de-datos-Pregrado-UNHEVAL.docx) · [Descargar SQL](base-de-datos/script_base_de_datos.sql) |

## 👨‍💻 Desarrollador del proyecto

- **Nombre:** BEJARANO ASCA DANIEL RODRIGO
- **Institución:** SENATI Huánuco
- **Centro de prácticas:** UNHEVAL
- **Facultad:** Psicología
- **Área:** Pregrado
- **Periodo de prácticas:** 17/08/2026 al 05/12/2026

## Tecnologías utilizadas

- HTML5
- CSS3
- JavaScript
- Node.js
- SQLite
- Git y GitHub
- Visual Studio Code

---

Proyecto de desarrollo informático para la gestión
académica de tesis de Pregrado de la Facultad de
Psicología de la UNHEVAL.
