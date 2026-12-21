# 📋 Manual Técnico — RES-GER CRM
**Versión:** 3.0 | **Actualizado:** 21 diciembre 2026
**Stack:** React 19 + TypeScript + Vite + Supabase + TailwindCSS 4 + Recharts

---

## 1. Descripción General

**RES-GER CRM** es un sistema de gestión comercial multi-empresa para negocios locales colombianos. Gestión de ventas (POS), inventario, clientes, colaboradores, analíticas de desempeño y catálogo público en línea.

Soporta múltiples empresas por usuario y múltiples usuarios por empresa, con roles **Administrador** y **Empleado**.

Producción: Vercel publica desde la rama **`develop`**. Cualquier cambio unido a `develop` queda en línea.

---

## 2. Arquitectura

```
res-ger-crm/
├── src/
│   ├── components/
│   │   ├── Dashboard.tsx        # Dashboard analítico con filtros de período
│   │   ├── NewSale.tsx          # Punto de Venta (POS)
│   │   ├── Products.tsx         # Gestión de inventario
│   │   ├── ProductPhotos.tsx    # Galería de fotos de un producto
│   │   ├── BulkUpload.tsx       # Cargue masivo desde CSV o Excel
│   │   ├── CatalogSettings.tsx  # Configuración del catálogo público
│   │   ├── SalesHistory.tsx     # Historial y facturas PDF
│   │   ├── Clients.tsx          # CRM de clientes
│   │   ├── UserManagement.tsx   # Colaboradores, nómina y productividad
│   │   ├── Settings.tsx         # Configuración
│   │   ├── Auth.tsx             # Ingreso y registro
│   │   ├── ResetPassword.tsx    # Cambio de contraseña
│   │   ├── ConsentCheckbox.tsx  # Casilla de autorización de datos
│   │   ├── LegalModal.tsx       # Política de privacidad y términos
│   │   ├── TopBar.tsx           # Barra superior y selector de empresa
│   │   ├── Sidebar.tsx          # Menú de escritorio
│   │   └── BottomNav.tsx        # Menú inferior de celular y tableta
│   ├── context/CompanyContext.tsx
│   ├── legal/content.ts         # Texto legal y su versión
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── idleClock.ts, inactivity.ts   # Cierre de sesión por inactividad
│   │   ├── validation.ts                 # Reglas de entrada de formularios
│   │   ├── bulkUploadParsers.ts          # Lectura de CSV y XLSX
│   │   ├── catalogContract.ts            # Contrato con el sitio del catálogo
│   │   ├── productImages.ts              # Imágenes en Storage
│   │   ├── formatCurrency.ts             # formatCOP()
│   │   └── initialData.ts                # Sectores y datos de demostración
│   └── App.tsx                  # Enrutador principal
```

> `CreateProduct.tsx` y `EditProduct.tsx` son pantallas antiguas sin uso. Están pendientes de eliminar.

El sitio público de catálogos es un proyecto aparte (`catalogo-resger`). Ver [catalogo_publico.md](catalogo_publico.md).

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
| `productos` | Inventario por empresa |
| `catalogs` | Configuración y copia publicada del catálogo, una por empresa |
| `clientes` | Clientes por empresa |
| `ventas` / `venta_items` | Cabecera y líneas de cada venta |
| `cierres_caja` | Cierres de caja (falta confirmar qué pantalla la usa) |
| `pilot_registrations` | Registros del formulario de la landing |
| `bulk_uploads` / `bulk_upload_items` | Auditoría de cada cargue masivo |

### Columnas clave

```sql
-- company_members
salario        NUMERIC(12,2) DEFAULT 0

-- productos
stock_minimo   INTEGER        -- umbral de stock crítico
costo          NUMERIC        -- para la utilidad del Dashboard
sku            TEXT           -- código, se numera automáticamente
imagen_url     TEXT           -- foto principal
imagenes_extra TEXT[]         -- hasta 4 fotos más
en_catalogo    BOOLEAN        -- visible en el catálogo si además tiene stock
```

### Funciones y RPC

| Función | Uso |
|---|---|
| `create_company` | Crea la empresa y su administrador en un solo paso |
| `find_profile_by_email` | Busca un usuario al invitar colaboradores |
| `get_dashboard_summary` | Indicadores del Dashboard en una llamada |
| `apply_bulk_restock` | Aplica un cargue masivo confirmado, todo o nada |
| `publish_catalog`, `catalog_status`, `get_public_catalog` | Catálogo público |
| `build_catalog_snapshot` | Uso interno del catálogo |
| `is_company_admin`, `get_user_companies` | Apoyo para las reglas de acceso |
| `handle_new_user`, `process_pending_invitations` | Disparadores al registrarse un usuario |
| `assign_product_sku`, `next_product_sku` | Numeración automática de productos |

### Seguridad de filas (RLS)

RLS está activo en todas las tablas de `public`.

**Aplicado:**
- 21 ago 2026: las políticas de `INSERT` de `productos` y `ventas` validan que la empresa sea del usuario.
- 12 dic 2026: alta de empresa y búsqueda por correo mediante funciones, y ajuste de claves foráneas.

**⚠️ Pendiente (prioridad alta):** falta restringir mejor el acceso entre empresas en algunas reglas. La propuesta está en `documentacion/sql/propuesta_01_seguridad_rls.sql` (archivo local). Aplicar después de probarla.

### Storage

Bucket `product-images` (lectura pública, 2 MB, JPG/PNG/WEBP), con una carpeta por empresa.

### Extensiones

`pg_trgm` y `unaccent` (preparadas para emparejar nombres por similitud), además de las estándar de Supabase.

---

## 4. Módulos

### 4.1 Dashboard 360°
- Filtros Día / Semana / Mes.
- KPIs: ventas, transacciones, utilidad estimada y alertas de stock.
- Gráficas de rendimiento y Top 5 de productos, productividad del equipo y listado de productos vendidos.

### 4.2 Punto de Venta (POS)
- Carrito, búsqueda de productos y cliente manual o desde la base.
- ⚠️ **Deuda técnica:** la venta, sus líneas y el stock se guardan en llamadas separadas. Si una falla, los datos pueden quedar incompletos. Conviene una función transaccional como `apply_bulk_restock`.

### 4.3 Historial de Ventas
- Filtros por fecha, cliente y vendedor; PDF en formato COP; anulación con restauración de stock.

### 4.4 Colaboradores y Nómina
- Salario mensual editable, nómina total, ranking de productividad e invitaciones por correo.

### 4.5 Configuración
Perfil de la empresa, IVA por defecto, soporte, carga de datos de demostración (solo admin), acceso a Gestión de Equipo y al Catálogo público.

### 4.6 Sectores comerciales (`lib/initialData.ts`)
`cafeteria` · `ferreteria` · `restaurante` · `minimercado` · `papeleria`

### 4.7 Cargue masivo de inventario
- Botón **Cargar factura** en Productos (solo admin).
- Acepta `.csv` y `.xlsx`, máximo 5 MB y 500 líneas. Incluye plantilla descargable.
- Las líneas se revisan antes de confirmar; se aplican con `apply_bulk_restock`.
- Pendiente: leer PDF y fotos de facturas (ver §9).

### 4.8 Catálogo público e imágenes
- Hasta 5 fotos por producto, reducidas en el navegador antes de subir.
- Pantalla **Catálogo público** (solo admin) con formato, color, logo, portada, WhatsApp y publicación.
- Detalle en [catalogo_publico.md](catalogo_publico.md) y [manual_usuario_catalogo.md](manual_usuario_catalogo.md).

### 4.9 Cierre de sesión por inactividad
- Tras **30 minutos** sin actividad se cierra la sesión, con aviso un minuto antes.
- La marca de actividad se guarda en el navegador (`resger_last_activity`), así que también aplica al volver después de cerrar la pestaña.

### 4.10 Navegación en celular y tableta
Menú inferior fijo (`BottomNav.tsx`) en pantallas menores a 1024 px.

### 4.11 Privacidad
- Política de privacidad y términos en `legal/content.ts` (versión `1.0`), con casillas de autorización.
- La landing tiene una **copia** del texto; al cambiarlo hay que actualizar ambos y subir `LEGAL_VERSION`.
- Pendiente: NIT, dirección y teléfono del responsable, plazo de conservación, cláusula del catálogo y revisión de un abogado.

### 4.12 Validaciones de formularios
| Campo | Regla |
|---|---|
| Nombre de persona o cliente | Letras y espacios |
| Teléfono | Solo números |
| Nombre de producto | Letras, números y espacios |

La base de datos no exige estas reglas. **Pendiente de decidir:** el nombre de producto no admite puntos ni guiones, así que "1.5L" queda como "15L".

---

## 5. Flujo de Creación de Empresa

1. Nombre, sector y opción de cargar productos de demostración.
2. `create_company` crea la empresa y registra al usuario como `admin`.
3. Si se eligió, se insertan los productos del sector.

---

## 6. Sistema de Roles

| Rol | Permisos |
|---|---|
| `admin` | Todo, incluidos colaboradores, nómina, cargue masivo y catálogo público |
| `employee` | Ventas, inventario y clientes; sin gestión de equipo, nómina, cargue masivo ni catálogo |

---

## 7. Variables de Entorno

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
VITE_CATALOG_BASE_URL=https://direccion-del-sitio-de-catalogos
```

`VITE_CATALOG_BASE_URL` es opcional: sin ella la pantalla del catálogo muestra solo la ruta. Las variables se leen al compilar, así que tras cambiarlas en Vercel hay que volver a desplegar.

Las claves privadas (`service_role`, proveedores de correo o de IA) nunca van en el frontend ni en la documentación; solo como secretos del servidor.

## 8. Scripts

```bash
npm install     # Instalar dependencias
npm run dev     # Servidor local → http://localhost:3000
npm run build   # Build de producción
npm run lint    # Revisión de tipos
```

---

## 9. Pendientes

| Prioridad | Tema |
|---|---|
| Alta | Fase de seguridad de acceso entre empresas (§3) |
| Alta | Venta atómica en el POS (§4.2) |
| Media | Datos legales pendientes y cláusula del catálogo (§4.11) |
| Media | Leer facturas en PDF o foto con IA en una Edge Function (ver `historias_usuario_cargue_masivo.md`) |
| Media | Envío de correos: hoy usa el remitente de pruebas del proveedor y la función necesita refuerzo |
| Baja | Eliminar pantallas sin uso y dependencias que no se usan (ver `plan_correccion_codigo.md`) |
| Baja | Los productos con ventas o cargues no se pueden eliminar; se dejan en stock 0 |

Sin verificar en esta actualización: protección de contraseñas filtradas en Supabase Auth y avisos del revisor de Supabase sobre funciones antiguas.

---

## 10. Changelog

### Diciembre 2026
| Módulo | Cambio |
|---|---|
| **Privacidad** | Nueva política y términos, casillas de autorización |
| **Seguridad** | Funciones `create_company` y `find_profile_by_email`; ajuste de claves foráneas |
| **Sesión** | Cierre por inactividad de 30 minutos |
| **Navegación** | Menú inferior para celular y tableta |
| **Formularios** | Validaciones de nombres y teléfonos |
| **Inventario** | Cargue masivo desde CSV y Excel |
| **Productos** | Hasta 5 fotos por producto en Storage, una carpeta por empresa |
| **Catálogo** | Configuración y publicación desde el CRM; sitio público con carrito y pedido por WhatsApp |

> Al escribir esta versión, los cambios de **Productos** y **Catálogo** están aplicados en la base de datos pero sin publicar en `develop`.

### 21 agosto 2026
| Módulo | Cambio |
|---|---|
| **Base de datos** | Corrección de políticas de `INSERT` en `productos` y `ventas` |
| **Base de datos** | Tablas `bulk_uploads` y `bulk_upload_items`, función `apply_bulk_restock`, columna `productos.sku`, extensiones `pg_trgm` y `unaccent` |
| **Documentación** | Historias de usuario del cargue masivo |

### 28 junio 2026
| Módulo | Cambio |
|---|---|
| **Dashboard** | Filtros Día/Semana/Mes, listado de productos vendidos y productividad del equipo |
| **Colaboradores** | Salario mensual editable y nómina total |
| **Configuración** | Carga de catálogo de demostración en empresas existentes |
| **Empresa** | Selector de sector y productos de demostración |
| **POS** | El descuento de stock filtra por empresa |
| **Global** | Formato de moneda COP |
