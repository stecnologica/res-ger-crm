# 📋 Manual Técnico — RES-GER CRM
**Versión:** 2.1 | **Actualizado:** 21 agosto 2026
**Stack:** React 18 + TypeScript + Vite + Supabase + TailwindCSS + Recharts

---

## 1. Descripción General

**RES-GER CRM** es un sistema de gestión comercial multi-empresa para negocios locales colombianos. Gestión de ventas (POS), inventario, clientes, colaboradores y analíticas de desempeño.

Soporta múltiples empresas por usuario y múltiples usuarios por empresa, con roles **Administrador** y **Empleado**.

---

## 2. Arquitectura

```
res-ger-crm/
├── src/
│   ├── components/
│   │   ├── Dashboard.tsx       # Dashboard analítico 360° con filtros de período
│   │   ├── NewSale.tsx         # Punto de Venta (POS)
│   │   ├── Products.tsx        # Gestión de inventario
│   │   ├── SalesHistory.tsx    # Historial y generación de facturas PDF
│   │   ├── Clients.tsx         # CRM de clientes
│   │   ├── UserManagement.tsx  # Colaboradores, nómina y productividad
│   │   ├── Settings.tsx        # Configuración con pestaña Base de Datos
│   │   ├── Auth.tsx            # Login / Registro
│   │   ├── TopBar.tsx          # Barra superior, selector de empresa
│   │   ├── BulkUpload.tsx      # [EN DESARROLLO] Cargue masivo de inventario (ver §9)
│   │   └── Sidebar.tsx
│   ├── context/
│   │   └── CompanyContext.tsx  # Contexto global de empresa activa
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── formatCurrency.ts   # formatCOP() — pesos colombianos
│   │   ├── initialData.ts      # Sectores y catálogos de demostración
│   │   └── bulkUploadParsers.ts # [PENDIENTE] Parsers de CSV/XLSX en cliente (ver §9)
│   └── App.tsx                 # Enrutador principal
```

> Nota: `BulkUpload.tsx` y `bulkUploadParsers.ts` todavía no existen en el código — están listados aquí como referencia de dónde deben crearse cuando se implemente el frontend de §9.

---

## 3. Base de Datos — Supabase

Proyecto Supabase: `resger-crm` (ref `xqyyicehzbwkroyylznd`, Postgres 17, región `us-west-2`).

### Tablas principales

| Tabla | Descripción |
|---|---|
| `profiles` | Perfil público del usuario |
| `companies` | Empresas |
| `company_members` | Relación usuario-empresa con `role` y `salario` |
| `company_invitations` | Invitaciones pendientes |
| `productos` | Catálogo por empresa |
| `clientes` | Clientes por empresa |
| `ventas` | Cabecera de cada venta |
| `venta_items` | Líneas de detalle de cada venta |
| `cierres_caja` | Cierres de caja por período (existe en producción; **no documentado hasta esta versión** — revisar con el equipo qué pantalla lo alimenta) |
| `pilot_registrations` | Registros del formulario de pilotos/landing, sin relación con el CRM operativo |
| `bulk_uploads` | **Nueva.** Cabecera de auditoría de cada cargue masivo de inventario confirmado (ver §9) |
| `bulk_upload_items` | **Nueva.** Detalle línea a línea de cada cargue masivo (ver §9) |

### Columnas clave

```sql
-- company_members
salario NUMERIC(12,2) DEFAULT 0   -- Salario mensual del colaborador

-- productos
stock_minimo INTEGER   -- Umbral de alerta de stock crítico
costo NUMERIC          -- Usado para calcular utilidad en el Dashboard
sku TEXT                -- NUEVO (21 ago 2026). Código de proveedor opcional,
                         -- para emparejamiento exacto en el cargue masivo (§9.3, HU-CM-09)
```

### Funciones y RPC existentes

| Función | Tipo | Uso |
|---|---|---|
| `get_dashboard_summary(p_company_id)` | RPC, `security invoker` | KPIs, gráficas y ranking del Dashboard en una sola llamada |
| `is_company_admin(check_company_id)` | Helper, `security definer` | Devuelve `true` si el usuario autenticado es admin de esa empresa. Reutilizada por RLS y por `apply_bulk_restock` (§9) |
| `get_user_companies()` | Helper, `security definer` | Empresas del usuario autenticado |
| `handle_new_user()` / `process_pending_invitations()` | Triggers de `auth.users`, `security definer` | Crean el perfil y procesan invitaciones pendientes al registrarse un usuario |
| `apply_bulk_restock(p_company_id, p_source_type, p_source_filename, p_lines)` | RPC, `security invoker` | **Nueva (21 ago 2026).** Aplica de forma atómica un cargue masivo ya revisado y confirmado por un admin (ver §9.2) |

### Row Level Security (RLS)

RLS está activo en las 12 tablas de `public`. El aislamiento entre empresas se basa en `company_id IN (SELECT company_id FROM company_members WHERE user_id = auth.uid())`.

**Corrección aplicada el 21 ago 2026:** las políticas de `INSERT` de `productos` y `ventas` solo validaban `auth.uid() = user_id`, sin confirmar que `company_id` perteneciera a una empresa del usuario. Un usuario autenticado podía, en teoría, insertar una fila con el `company_id` de una empresa ajena (no podía leerla después, pero sí contaminar los datos de otra empresa). Se corrigieron ambas políticas para exigir también `company_id IN (SELECT company_id FROM company_members WHERE user_id = auth.uid())`.

### Extensiones habilitadas

Además de las estándar de Supabase (`pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `pg_net`), se activaron el 21 ago 2026:

- `pg_trgm` — similitud de texto por trigramas, usada para el emparejamiento automático de nombres en el cargue masivo (§9.3).
- `unaccent` — normaliza tildes/acentos para que "Café" y "Cafe" se reconozcan como el mismo texto.

---

## 4. Módulos

### 4.1 Dashboard 360°
- **Filtros:** Día / Semana / Mes — recalcula todos los KPIs y gráficas dinámicamente.
- **KPIs:** Ventas, Transacciones, Utilidad Estimada, Alertas de Stock.
- **Gráficas:** LineChart de rendimiento + BarChart Top 5 productos.
- **Productividad del Equipo:** Rankings de vendedores reales del período desde `profiles`.
- **Listado de Productos Vendidos:** Tabla completa con scroll de todos los artículos vendidos.

### 4.2 Punto de Venta (POS)
- Carrito + búsqueda de productos + cliente manual o desde BD.
- Al confirmar: INSERT en `ventas` y `venta_items` + UPDATE de stock filtrando por `company_id`.
- ⚠️ **Deuda técnica conocida:** estos 3 pasos se ejecutan como llamadas separadas desde el cliente (`NewSale.tsx`), no como una transacción atómica del servidor. Si el segundo o tercer paso falla, puede quedar una venta sin items o el stock desincronizado. Identificado y documentado, pendiente de decisión del equipo sobre cuándo abordarlo (mismo patrón de solución que se usó en `apply_bulk_restock`, ver §9.2).

### 4.3 Historial de Ventas
- Filtros por fecha / cliente / vendedor.
- Generación de **PDF con formato COP** (punto de miles, sin decimales).
- Anulación de ventas con restauración de stock.

### 4.4 Colaboradores y Nómina
- **Tabla de nómina** con columna **Salario Mensual editable inline** (guardada en Supabase).
- **KPI Nómina Total** = suma de todos los salarios.
- **Ranking de Productividad** con barras de progreso porcentual.
- Invitar colaboradores por email; gestión de invitaciones pendientes.

### 4.5 Configuración
| Pestaña | Contenido |
|---|---|
| Perfil | Nombre empresa, país, IVA |
| Impuestos | Tasa de IVA por defecto |
| Soporte | Canal de ayuda |
| **Base de Datos** | Cargar catálogo de demostración por sector (solo admin) |

### 4.6 Sectores Comerciales (`lib/initialData.ts`)
`cafeteria` · `ferreteria` · `restaurante` · `minimercado` · `papeleria`
Cada sector incluye 6–8 productos base con nombre, precio, costo, stock y categoría.

### 4.7 Cargue Masivo de Inventario — **EN DESARROLLO, ver §9**
Módulo nuevo para reabastecer inventario subiendo CSV, Excel, PDF o foto de una factura/remisión de compra, con emparejamiento automático contra el catálogo y revisión manual obligatoria antes de aplicar cambios. El detalle completo (historias de usuario, diseño técnico, estado de avance) está en `documentacion/historias_usuario_cargue_masivo.md` y en la sección §9 de este documento.

---

## 5. Flujo de Creación de Empresa

1. Nombre + selector de sector + checkbox "cargar productos demo".
2. INSERT en `companies` (con `industry`) → INSERT en `company_members` (como `admin`).
3. Si checkbox activo: INSERT masivo en `productos` del sector.

---

## 6. Sistema de Roles

| Rol | Permisos |
|---|---|
| `admin` | Todo: ventas, inventario, clientes, colaboradores, nómina, configuración, **confirmar cargues masivos de inventario** |
| `employee` | Ventas, inventario, clientes (sin gestión de equipo, nómina ni cargue masivo) |

---

## 7. Variables de Entorno

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

**Pendiente para el cargue masivo (§9):** una `GEMINI_API_KEY` que debe configurarse **solo como secreto de la Edge Function** en Supabase (no en `.env` del frontend), siguiendo el mismo patrón que ya usa la función `bright-responder` con `RESEND_API_KEY`.

## 8. Scripts

```bash
npm install    # Instalar dependencias
npm run dev    # Servidor local → http://localhost:5173
npm run build  # Build de producción
```

---

## 9. Cargue Masivo de Inventario por Documento — estado de avance (21 agosto 2026)

Épica completa de historias de usuario, actores, reglas de negocio y criterios de aceptación: `documentacion/historias_usuario_cargue_masivo.md`. Esta sección resume qué ya está construido en Supabase y qué falta en el frontend, para que cualquier persona que retome el trabajo sepa exactamente dónde continuar.

### 9.1 Objetivo

Permitir que un Administrador suba un documento (CSV, Excel, PDF o foto de una factura/remisión de compra), el sistema extraiga las líneas automáticamente, las empareje contra el catálogo existente, y solo después de que el Administrador revise y confirme, se actualice el stock (y opcionalmente el costo) de forma atómica — nunca de forma automática ni parcial.

### 9.2 ✅ Ya construido (base de datos, Supabase, 21 ago 2026)

- **Columna `productos.sku`** (texto, opcional) + índice `idx_productos_company_sku`, para reconocimiento exacto por código de proveedor a futuro (HU-CM-09).
- **Índice de trigramas `idx_productos_nombre_trgm`** sobre `productos.nombre`, para soportar emparejamiento por similitud de texto (HU-CM-03) sin necesidad de IA para ese paso.
- **Extensiones `pg_trgm` y `unaccent`** habilitadas.
- **Tabla `bulk_uploads`**: cabecera de cada carga confirmada (empresa, usuario, fecha, tipo de origen, archivo, estado, conteo de líneas aplicadas/creadas/omitidas). RLS: visible para miembros de la empresa, solo admin puede insertar.
- **Tabla `bulk_upload_items`**: detalle línea por línea de cada carga (producto, cantidad, costo, acción tomada, nivel de confianza). RLS equivalente a `bulk_uploads`.
- **Función `apply_bulk_restock(p_company_id, p_source_type, p_source_filename, p_lines)`**: RPC `security invoker` que recibe el arreglo de líneas ya revisadas y confirmadas por el usuario y, en una sola transacción, valida que quien llama sea admin de la empresa (`is_company_admin`), crea productos nuevos o suma stock/actualiza costo de productos existentes con bloqueo de fila (`FOR UPDATE`), registra cada línea en `bulk_upload_items`, y cierra la cabecera en `bulk_uploads` con el resumen. Si cualquier paso falla, toda la operación se revierte (RN-CM-03).
- **Corrección de seguridad relacionada:** políticas RLS de `INSERT` en `productos` y `ventas` ahora también validan pertenencia a la empresa, no solo el usuario (ver §3, "Row Level Security").

Formato esperado hoy por `p_lines` (arreglo JSON), para quien conecte el frontend:
```json
[
  {
    "producto_id": "uuid-o-null",
    "es_nuevo": false,
    "nombre": "Coca Cola 400ml",
    "descripcion": null,
    "categoria": null,
    "cantidad": 24,
    "costo_unitario": 1800,
    "precio": null,
    "confianza": "alta"
  }
]
```

### 9.3 ⏳ Pendiente (frontend y extracción — no iniciado)

1. **`src/lib/bulkUploadParsers.ts`** — parsers determinísticos de CSV y XLSX en el cliente (sin IA), que transformen el archivo a la misma estructura de línea que espera `apply_bulk_restock`.
2. **Edge Function `extract-purchase-document`** — recibe PDF/imagen, llama a Gemini **del lado del servidor** (la `GEMINI_API_KEY` nunca debe llegar al frontend, ver §7), devuelve las líneas estructuradas con nivel de confianza. Para PDF con texto seleccionable, extraer el texto primero y pasarlo como texto a la IA (más barato y confiable que usar visión).
3. **Lógica de emparejamiento automático** en el cliente o en una función de Postgres auxiliar: usar `pg_trgm`/`unaccent` (ya habilitados) para sugerir a qué `producto_id` corresponde cada `nombre` leído, marcando cada línea como coincidencia exacta / probable / sin coincidencia (HU-CM-03).
4. **`src/components/BulkUpload.tsx`** — pantalla nueva con 3 pasos (Subir → Revisar/Corregir en tabla editable → Confirmar), que arma el `p_lines` final y llama `supabase.rpc('apply_bulk_restock', {...})`. La revisión manual es **obligatoria**, no opcional (RN-CM-02): no debe existir un modo de carga 100% automático.
5. **Integración de navegación:** nueva entrada `'BulkUpload'` en el tipo `Screen` (`src/types.ts`), nuevo caso en `renderScreen()` de `App.tsx`, botón de acceso en `Products.tsx`, entrada en `Sidebar.tsx` visible solo si `activeMembership?.role === 'admin'`.
6. **Pantalla de historial** de cargues (lee `bulk_uploads`/`bulk_upload_items`) — puede vivir en Configuración o como vista propia (HU-CM-07).
7. **Decisión de negocio pendiente de confirmar con el usuario:** si una línea "sin coincidencia" debe poder crear un producto nuevo desde la misma pantalla de revisión (HU-CM-05) — el RPC ya soporta ambos casos (`es_nuevo: true/false`), falta la confirmación de producto para cerrar el criterio de aceptación.
8. **Conseguir la API key de Gemini** (Google AI Studio) y configurarla como secreto de la Edge Function en Supabase.

### 9.4 Hallazgos generales de la auditoría de Supabase (21 ago 2026, no bloquean el cargue masivo)

Encontrados al revisar el proyecto con el conector de Supabase; se dejan registrados para que el equipo decida cuándo atenderlos, no requieren acción inmediata:

- `pg_trgm` y `unaccent` quedaron instalados en el esquema `public` (mismo patrón que ya tenía `pg_net`); el linter de Supabase sugiere moverlos a un esquema `extensions` dedicado. Cosmético/bajo riesgo.
- Las funciones `handle_new_user`, `process_pending_invitations` y `get_dashboard_summary` no tienen `search_path` fijo — el linter de seguridad de Supabase lo marca como advertencia (riesgo bajo en este caso, pero es buena práctica fijarlo explícitamente en funciones `security definer`).
- La protección de "contraseña filtrada" (HaveIBeenPwned) está desactivada en Supabase Auth — se puede activar desde el dashboard sin tocar código.
- La tabla `cierres_caja` existe en producción con datos (2 filas) pero no estaba documentada en ninguna versión anterior de este manual; alguien del equipo debería confirmar qué pantalla la usa y documentarla.

---

## 10. Changelog

### 21 agosto 2026
| Módulo | Cambio |
|---|---|
| **Base de datos** | Corrección de políticas RLS de INSERT en `productos` y `ventas` (validaban solo usuario, no empresa) |
| **Base de datos** | Nuevas tablas `bulk_uploads` y `bulk_upload_items`, función `apply_bulk_restock`, columna `productos.sku`, extensiones `pg_trgm`/`unaccent` — base para el Cargue Masivo de Inventario (§9) |
| **Documentación** | Nuevo documento `historias_usuario_cargue_masivo.md` con épica completa |
| **Documentación** | Se documenta por primera vez la tabla `cierres_caja`, existente en producción pero no registrada antes |

### 28 junio 2026
| Módulo | Cambio |
|---|---|
| **Dashboard** | Filtros Día/Semana/Mes — todos los KPIs y gráficas responden al filtro |
| **Dashboard** | Listado completo de productos vendidos en el período seleccionado |
| **Dashboard** | Productividad del Equipo con perfiles reales desde Supabase |
| **Colaboradores** | Columna "Salario Mensual" editable inline, persistida en `company_members.salario` |
| **Colaboradores** | KPI "Nómina Total" = suma de todos los salarios del equipo |
| **Configuración** | Nueva pestaña "Base de Datos" para cargar catálogo en empresa existente |
| **Empresa** | Selector de sector comercial + opción de productos demo al crear empresa |
| **POS** | Fix: descuento de stock filtra por `company_id` (fix colisión multi-empresa) |
| **Global** | Formato moneda COP `$1.250.000` en toda la aplicación |
