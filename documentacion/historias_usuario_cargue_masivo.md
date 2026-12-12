# Historias de Usuario — Cargue Masivo de Inventario por Documento

**Proyecto:** RES-GER CRM
**Épica:** Reabastecimiento de inventario mediante CSV, Excel, PDF o foto de factura/remisión
**Versión:** 1.0 | **Fecha:** 15 agosto 2026
**Relacionado con:** `documentacion/manual_tecnico_resger_crm.md` (módulo 4.6), `documentacion/DESIGN.md`, `documentacion/manual_ux_ui.md`

---

## 1. Contexto y objetivo de negocio

Hoy, agregar o actualizar stock en RES-GER CRM es 100% manual: un producto a la vez, digitado a mano en `CreateProduct.tsx` o en el modal de edición de `Products.tsx`. Cuando un negocio recibe una compra de proveedor (con 20, 50 o 100 referencias en una sola factura), esa carga manual es lenta y propensa a errores de digitación.

**Objetivo de negocio:** reducir el tiempo de actualización de inventario tras una compra y disminuir errores de digitación, para que el stock del sistema refleje la realidad del negocio con menos esfuerzo.

**Objetivo del sistema:** permitir subir un documento (CSV, XLSX, PDF o foto de factura/remisión de compra), extraer sus líneas automáticamente, emparejarlas contra el catálogo existente, y aplicar los cambios de stock (y opcionalmente costo) solo después de revisión y confirmación humana.

> SUPOSICIÓN: el caso de uso principal validado con el usuario es **reabastecimiento** (factura/remisión de compra que actualiza stock de productos ya existentes), no creación de catálogo nuevo. Las historias de creación de producto nuevo se incluyen como sub-flujo dentro de la revisión (HU-05), no como flujo principal.

> SUPOSICIÓN: se asume que un producto "no encontrado" en el emparejamiento automático **sí puede crearse** como producto nuevo desde la misma pantalla de revisión (ver HU-05), en lugar de obligar a un segundo flujo separado en Productos. Queda pendiente que el usuario confirme o corrija esta suposición.

---

## 2. Actores

| Actor | Rol | Responsabilidad en esta funcionalidad |
|---|---|---|
| **Administrador** | `company_members.role = 'admin'` | Único actor que puede subir documentos, revisar líneas extraídas, corregir emparejamientos y confirmar la aplicación de cambios al inventario. |
| **Empleado** | `company_members.role = 'employee'` | Sin acceso a este módulo (ver RN-01). Puede seguir registrando ventas normalmente; el stock actualizado por cargue masivo le llega reflejado en el POS. |
| **Motor de extracción (sistema)** | Servicio de soporte, no humano | Parsers CSV/XLSX (determinísticos) o Edge Function con Gemini (visión/texto) que convierten el documento en líneas estructuradas. No tiene permiso de escritura directa sobre `productos`; solo produce un borrador para revisión humana. |

---

## 3. Reglas de negocio relacionadas

```
RN-CM-01
Solo un usuario con rol admin puede acceder al módulo de Cargue Masivo.

RN-CM-02
Ningún cambio de stock o costo se escribe en la base de datos sin que el
Administrador confirme explícitamente la carga completa (revisión obligatoria).

RN-CM-03
La aplicación de los cambios confirmados debe ser atómica: si falla la
actualización de una sola línea, ninguna otra línea de esa carga se aplica.

RN-CM-04
Toda carga masiva confirmada debe quedar registrada con quién la ejecutó,
cuándo, el documento origen y el resumen de líneas aplicadas/omitidas,
para trazabilidad y auditoría.

RN-CM-05
El stock resultante de una línea aplicada nunca puede quedar en negativo;
si la línea representa una salida no contemplada aquí (este flujo es solo
de entrada/reabastecimiento), el sistema no debe permitir cantidades negativas.
```

---

## 4. Historias de usuario

### HU-CM-01 — Subir documento de reabastecimiento
**Como** Administrador
**Quiero** subir un archivo CSV, Excel, PDF o una foto de una factura/remisión de compra
**Para** no tener que digitar manualmente cada producto que llega en una compra a proveedor

**Criterios de aceptación:**
- El sistema acepta `.csv`, `.xlsx`, `.pdf` y fotos (`.jpg`, `.png`, `.webp`).
- Se valida tamaño máximo (recomendado 10 MB para PDF/imagen, 5 MB para CSV/XLSX) y tipo antes de procesar.
- Mientras se procesa, se muestra un estado de carga contextual ("Leyendo documento...") sin bloquear el resto de la pantalla, siguiendo el patrón ya definido en `manual_ux_ui.md` §1.2.
- Si el archivo no se puede leer o el formato es inválido, se muestra un error claro y **no se crea ningún registro** en base de datos.

**Prioridad:** MUST HAVE

---

### HU-CM-02 — Extracción automática a líneas estructuradas
**Como** Administrador
**Quiero** que el sistema convierta el documento subido en una lista de líneas (producto leído, cantidad, costo unitario)
**Para** no tener que transcribir manualmente el contenido del documento

**Criterios de aceptación:**
- CSV/XLSX: parseo determinístico en el cliente, sin llamar a IA (columna esperada: nombre, cantidad, costo — configurable a la estructura de `productos`).
- PDF con texto seleccionable: extracción de texto + interpretación por IA para estructurarlo (sin usar visión de imagen).
- PDF escaneado o foto: extracción por IA de visión (Gemini) ejecutada **del lado del servidor** (ver RNF-CM-01), nunca desde el navegador.
- Cada línea extraída por IA incluye un nivel de confianza (alto/medio/bajo).
- El resultado de este paso es un borrador en memoria/tabla temporal; **no se toca `productos` ni `ventas`** en este punto.

**Prioridad:** MUST HAVE

---

### HU-CM-03 — Emparejamiento automático contra el catálogo
**Como** Administrador
**Quiero** que el sistema sugiera automáticamente a qué producto de mi inventario corresponde cada línea leída
**Para** no tener que buscar manualmente cada producto uno por uno

**Criterios de aceptación:**
- El emparejamiento usa similitud de nombre (y código/SKU si el producto lo tiene, ver HU-CM-08).
- Cada línea queda marcada como: **Coincidencia exacta**, **Coincidencia probable** (requiere confirmación visual) o **Sin coincidencia**.
- Las líneas "sin coincidencia" o de confianza baja se muestran primero/resaltadas en la tabla de revisión.

**Prioridad:** MUST HAVE

---

### HU-CM-04 — Revisar y corregir antes de aplicar (obligatorio)
**Como** Administrador
**Quiero** ver una tabla editable con todas las líneas detectadas antes de que se actualice mi inventario real
**Para** corregir errores de lectura o de emparejamiento y evitar que un error del documento o de la IA dañe mis datos de stock o precios

**Criterios de aceptación:**
- Tabla con una fila por línea: producto emparejado (editable/buscable), cantidad a sumar, costo unitario (si aplica), estado de confianza.
- Checkbox por fila para incluir/excluir esa línea de la carga final.
- No se puede avanzar a confirmar si queda alguna línea incluida sin producto asignado (ni "crear nuevo" ni "producto existente").
- Las cantidades y costos se muestran en formato `formatCOP` / monoespaciado, consistente con el resto del sistema (`manual_ux_ui.md` §4).
- Cambiar de pantalla o cerrar el navegador antes de confirmar descarta el borrador sin afectar la base de datos.

**Prioridad:** MUST HAVE

---

### HU-CM-05 — Resolver productos no encontrados
**Como** Administrador
**Quiero** decidir, línea por línea, si un producto no reconocido por el sistema debe crear un producto nuevo en el catálogo o descartarse
**Para** mantener control total de qué entra a mi inventario y evitar duplicados por diferencias de nombre

**Criterios de aceptación:**
- Para cada línea "sin coincidencia", el Administrador puede: (a) asignarla manualmente a un producto existente, (b) marcarla para crear producto nuevo con los datos leídos (editables), o (c) excluirla de la carga.
- Crear producto nuevo desde aquí reutiliza las mismas validaciones que `CreateProduct.tsx` (nombre y precio obligatorios).

**Prioridad:** SHOULD HAVE — *pendiente de confirmación del usuario (ver suposición en §1).*

---

### HU-CM-06 — Confirmar y aplicar cambios de forma atómica
**Como** Administrador
**Quiero** confirmar la carga con una sola acción y que todos los cambios se apliquen de forma segura y completa
**Para** que si algo falla a mitad de camino mi inventario no quede en un estado inconsistente

**Criterios de aceptación:**
- Antes de aplicar, se muestra un resumen de confirmación ("Vas a actualizar N productos y crear M nuevos. ¿Confirmar?"), siguiendo el patrón de doble confirmación ya usado en el sistema para acciones destructivas (`manual_ux_ui.md` §3.3).
- La aplicación real se ejecuta en el servidor (Postgres) dentro de una única transacción: todo se aplica o nada se aplica.
- Al finalizar, se muestra un resultado con conteo de líneas aplicadas, creadas y omitidas.
- El botón de confirmar se deshabilita mientras se procesa, para prevenir doble envío (mismo patrón que "Cobrar Venta" en `NewSale.tsx`).

**Prioridad:** MUST HAVE

---

### HU-CM-07 — Trazabilidad de cargas masivas
**Como** Administrador
**Quiero** que quede un historial de cada carga masiva realizada (quién, cuándo, documento origen, resumen de cambios)
**Para** poder auditar el inventario si algo no cuadra más adelante

**Criterios de aceptación:**
- Cada carga confirmada genera un registro con: usuario, fecha/hora, nombre del archivo origen, cantidad de líneas aplicadas/creadas/omitidas.
- Accesible desde una nueva pestaña o listado (por ejemplo, dentro de Configuración o de una vista "Historial de Cargues").

**Prioridad:** SHOULD HAVE

---

### HU-CM-08 — Actualización de costo del producto
**Como** Administrador
**Quiero** que, si el documento trae el costo de compra, se actualice también el campo costo del producto
**Para** que el Dashboard siga calculando la utilidad estimada correctamente (el RPC `get_dashboard_summary` usa `productos.costo`)

**Criterios de aceptación:**
- Si la línea trae costo y el usuario no lo modifica en la revisión, se actualiza `productos.costo` junto con el stock.
- Si la línea no trae costo, el costo actual del producto no se modifica.

**Prioridad:** SHOULD HAVE

---

### HU-CM-09 — Aprendizaje de emparejamiento por proveedor
**Como** Administrador
**Quiero** que el sistema recuerde el emparejamiento manual que hice para un texto de proveedor
**Para** que la próxima factura del mismo proveedor se reconozca automáticamente sin que tenga que corregirla de nuevo

**Criterios de aceptación:**
- Requiere agregar un campo `sku` / `codigo_proveedor` opcional a `productos` y una tabla de alias texto-proveedor → producto.
- Si un alias ya conocido aparece en un documento nuevo, se marca automáticamente como "Coincidencia exacta".

**Prioridad:** COULD HAVE (v2, no bloquea el MVP de esta épica)

---

### HU-CM-10 — Restricción de acceso por rol
**Como** dueño/administrador de la empresa
**Quiero** que solo los usuarios con rol admin puedan confirmar cargues masivos de inventario
**Para** mantener control sobre cambios que afectan directamente el valor del inventario y las finanzas del negocio

**Criterios de aceptación:**
- La opción de Cargue Masivo no aparece en la navegación para usuarios con rol `employee` (mismo patrón que ya usan para ocultar Colaboradores/Nómina).
- Un intento de acceso directo por URL/estado también se bloquea (no solo se oculta el botón).

**Prioridad:** MUST HAVE

---

## 5. Requisitos no funcionales relacionados

```
RNF-CM-01 (Seguridad)
La API key del proveedor de IA (Gemini) no debe exponerse jamás en el
bundle del frontend. Toda llamada a IA de visión o de texto debe pasar
por una función servidor (Supabase Edge Function) que la usa de forma
privada.

RNF-CM-02 (Integridad de datos)
Ninguna escritura en `productos`, o tabla de auditoría de cargues
deben ocurrir fuera de una transacción atómica del lado del servidor.

RNF-CM-03 (Usabilidad)
El tiempo de extracción de un documento no debería impedir que el
Administrador siga usando el resto de la aplicación en otra pestaña;
se recomienda mostrar el estado de "procesando" de forma contextual,
no como bloqueo de pantalla completa.

RNF-CM-04 (Auditoría)
Ver RN-CM-04 — sin métrica de tiempo definida aún; a validar con el
usuario si se requiere plazo de retención del historial.
```

---

## 6. Flujos que se modifican vs. flujos nuevos

### 6.1 Archivos/flujos existentes que se modifican

| Archivo / flujo actual | Cambio necesario | Historias relacionadas |
|---|---|---|
| `src/types.ts` | Agregar `'BulkUpload'` al tipo `Screen`; nuevos tipos `BulkUploadLine`, `BulkUploadResult`; campo opcional `sku`/`codigo_proveedor` en `Product` (para HU-CM-09). | HU-CM-01, 09 |
| `src/App.tsx` | Nuevo caso en el `switch` de `renderScreen()`; nueva ruta de navegación desde Productos. | HU-CM-01 |
| `src/components/Sidebar.tsx` | Nueva entrada de menú "Cargue Masivo", visible solo si `activeMembership?.role === 'admin'` (mismo patrón usado para Colaboradores/Nómina). | HU-CM-10 |
| `src/components/Products.tsx` | Nuevo botón/acceso "Cargue Masivo" junto a "Agregar Producto"; refrescar la lista de productos al volver de una carga confirmada. | HU-CM-01, 06 |
| Tabla `productos` (Supabase) | Migración aditiva: columna opcional `sku`/`codigo_proveedor` (no rompe nada existente). | HU-CM-09 |
| `documentacion/manual_tecnico_resger_crm.md` | Nueva sección de módulo describiendo el flujo, igual que las demás (§4.x). | Documentación |

### 6.2 Flujos completamente nuevos

| Componente / recurso nuevo | Función | Historias relacionadas |
|---|---|---|
| `src/components/BulkUpload.tsx` | Pantalla nueva con 3 pasos internos: Subir → Revisar/Corregir → Confirmar. Contiene la tabla editable de HU-CM-04. | HU-CM-01, 02, 03, 04, 05, 06 |
| `src/lib/bulkUploadParsers.ts` | Parsers determinísticos de CSV y XLSX en el cliente (sin IA). | HU-CM-02 |
| Supabase Edge Function `extract-purchase-document` | Recibe PDF/imagen, ejecuta Gemini del lado del servidor, devuelve JSON de líneas estructuradas con nivel de confianza. Guarda la key de IA fuera del frontend. | HU-CM-02, RNF-CM-01 |
| Función Postgres `apply_bulk_restock` (RPC, transaccional) | Recibe la lista final confirmada (líneas incluidas, con producto asignado y cantidad/costo), valida stock no-negativo, actualiza `productos` y crea los nuevos si aplica, todo en una sola transacción. Devuelve resumen de aplicados/creados/omitidos. | HU-CM-06, RNF-CM-02 |
| Tabla `bulk_uploads` (+ `bulk_upload_items` opcional) | Registro de auditoría: usuario, fecha, archivo origen, resumen. | HU-CM-07, RN-CM-04 |
| Tabla `product_supplier_aliases` (opcional, v2) | Alias texto-proveedor → producto, para HU-CM-09. | HU-CM-09 |

---

## 7. Notas para el equipo de desarrollo

Este documento cubre historias de usuario y mapeo a flujos del código, no el diseño técnico detallado del RPC ni de la Edge Function (esquema de tablas, firma de funciones, wireframes). Ese es el siguiente nivel de detalle a desarrollar cuando se decida iniciar la implementación.

El principio de "revisión humana obligatoria antes de tocar inventario real" (RN-CM-02) es el mismo criterio que ya se identificó como pendiente en el flujo de `NewSale.tsx` (transacción no atómica de venta): toda operación que modifique stock debe pasar por una función transaccional del lado del servidor, nunca por pasos sueltos desde el cliente. Se recomienda que, si en algún momento se decide atender ambos, se resuelvan con el mismo patrón de RPC atómico para mantener consistencia arquitectónica.
