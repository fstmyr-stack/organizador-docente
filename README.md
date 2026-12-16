# Organizador docente

App web para planificar clases por semana y por mes, con varios cursos en un mismo calendario.
Cada curso tiene su horario y una lista ordenada de clases; las fechas se calculan solas y,
si una clase no se hace, el resto del plan se corre automáticamente.

- Se instala en el iPhone como una app (ícono en la pantalla de inicio, pantalla completa).
- Funciona sin internet: los cambios se guardan en el teléfono y se envían cuando vuelve la conexión.
- Todos los datos viven en **tu Google Sheet**, a través de un pequeño Apps Script. Este repositorio
  solo tiene el código; no guarda datos.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La app completa |
| `manifest.webmanifest`, `icons/` | Nombre, colores e íconos para instalarla |
| `sw.js` | Permite abrirla sin internet |
| `apps-script/Code.gs` | El código que se pega en la planilla de Google |

## Puesta en marcha

### 1. Publicar la app (una vez)

En este repositorio: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: `main` / `(root)` → Save**. A los 1–2 minutos la app queda en
`https://fstmyr-stack.github.io/organizador-docente/`.

### 2. Conectar la planilla de Google (una vez)

1. Abre la planilla **Organizador docente (datos de la app)** en Google Sheets.
2. Menú **Extensiones → Apps Script**.
3. Borra lo que aparece y pega todo el contenido de [`apps-script/Code.gs`](apps-script/Code.gs). Pulsa 💾 Guardar.
4. Arriba a la derecha: **Implementar → Nueva implementación**.
   - En el engranaje ⚙️ elige **Aplicación web**.
   - *Ejecutar como*: **Yo**.
   - *Quién tiene acceso*: **Cualquier usuario**.
   - Pulsa **Implementar** y luego **Autorizar acceso**, elige tu cuenta.
     Si aparece "Google no verificó esta app": **Configuración avanzada → Ir a … (no seguro)** → **Permitir**.
     Es tu propio script, por eso Google lo marca así.
5. Copia la **URL de la aplicación web** (termina en `/exec`).

> Si en "Quién tiene acceso" no aparece **Cualquier usuario**, tu cuenta del colegio no lo permite.
> Haz **Archivo → Hacer una copia** de la planilla en una cuenta Gmail personal y repite estos pasos ahí.

### 3. Instalar en el iPhone

1. Abre `https://fstmyr-stack.github.io/organizador-docente/` en **Safari**.
2. Toca el botón **Compartir** (cuadrado con flecha) → **Agregar a pantalla de inicio** → **Agregar**.
3. Abre la app desde el ícono nuevo, ve a **Cursos y calendario → Conexión con Google Sheets**,
   pega la URL `/exec` y toca **Conectar**. Tus cursos aparecen en unos segundos.

Haz lo mismo en el computador (en cualquier navegador) para tener todo en ambos lados.

## Cómo funciona la sincronización

- Cada cambio se guarda al instante en el equipo y, un segundo después, en la planilla.
- Al abrir la app (o volver a ella) se revisa si la planilla cambió, por ejemplo desde el otro equipo
  o porque la editaste a mano, y se carga lo más nuevo.
- Si dos equipos cambian lo mismo casi al mismo tiempo, gana la planilla y la app avisa para que revises tu último cambio.
- El punto junto al título indica el estado: verde = guardado, amarillo = por guardar, naranjo = error.

### Editar la planilla a mano

Puedes editar directamente las hojas **Cursos**, **Clases**, **No realizadas**, **Calendario** y **Ajustes**.
- En **Clases**, el orden de las filas de un curso es el orden de las clases. La columna *Fecha* la escribe la app; no hace falta tocarla.
- En **Cursos**, el horario se escribe así: `Lun 08:00; Mié 10:00; Jue 11:30`.
- Para una clase nueva basta con escribir el id del curso y el contenido; la app le asigna lo demás.

### Clave opcional

Cualquiera que tenga la URL `/exec` podría leer y escribir la planilla. Para agregar una clave,
escríbela en la línea `const CLAVE = '';` de `Code.gs`, vuelve a implementar
(**Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión**) y escribe la misma clave en la app.

### Actualizar el Apps Script

Si cambias `Code.gs`, usa **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión**.
Así la URL `/exec` se mantiene y no hay que volver a pegarla en la app.

### Actualizar la app

Al cambiar `index.html`, sube también el número de `VERSION` en `sw.js` para que los teléfonos
descarguen la nueva versión.
