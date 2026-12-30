# Auditoría técnica — RES-GER CRM (v2, con base de datos)

**Fecha:** 2026-12-05 · **Rama:** `feature/cargue-masivos-productos-clientes` · **Proyecto Supabase:** `resger-crm` (Postgres 17)

**Método:** catálogo de Postgres (políticas, constraints, funciones, grants), advisors de Supabase, logs de API (24 h), código de la Edge Function, lectura del código fuente, `tsc` estricto, `npm audit`, búsqueda de secretos en el historial de git.
**No se modificó la base de datos ni el código.**

**Alcance real de la verificación:** los fallos de RLS se deducen del texto de las políticas; **no ejecuté ningún ataque** contra tu base. No hay Sonar, ESLint ni pruebas en el proyecto. No ejecuté la aplicación.

**Datos actuales:** 8 usuarios, 5 empresas, 112 productos, 10 ventas, 3 clientes. Hay datos expuestos hoy.

---

## 1. Críticos — atender ya

### C1. Cualquier usuario registrado puede volverse administrador de cualquier empresa
- `companies_select` es `USING (true)` para todos los roles: **incluso sin iniciar sesión** se listan todas las empresas y sus `id`.
- `members_insert` es `is_company_admin(company_id) OR user_id = auth.uid()`: cualquiera puede insertarse a sí mismo con `role = 'admin'` en la empresa que elija.
- Resultado: acceso total a clientes, ventas, salarios e inventario ajenos, con capacidad de borrarlos.

### C2. Políticas permisivas que se anulan entre sí
En Postgres las políticas permisivas se suman con **OR**: la más laxa gana.

| Tabla | Qué permite hoy |
|---|---|
| `clientes` | Insertar clientes en **cualquier** empresa (el insert solo exige `auth.uid() = user_id`). |
| `productos`, `clientes` | El autor puede **mover** su registro a otra empresa (update sin validar `company_id`) y conserva acceso tras salir de la empresa. |
| `ventas` | La política `ALL` deja a cualquier miembro **editar o borrar ventas** y registrarlas a nombre de otro vendedor. Anula la migración `fix_insert_rls_company_scope`. |
| `venta_items` | Cualquier miembro edita o borra líneas; no se valida que el producto sea de la misma empresa. |
| `cierres_caja` | Se puede registrar un cierre a nombre de otro usuario (p. ej. un admin). |
| `companies` | Un empleado puede renombrar la empresa o alterar el contador de SKU. |
| `company_members` | **Todos los empleados leen el salario de todos.** |
| `profiles` | Cualquier usuario registrado lee nombre y correo de **todos** los usuarios. |

### C3. Borrar un cliente o producto destruye el historial de ventas
`ventas.cliente_id` y `venta_items.producto_id` son `ON DELETE CASCADE`. El botón "eliminar cliente" (`Clients.tsx:131`) **borra todas sus ventas**; eliminar un producto borra sus líneas en ventas pasadas. La confirmación en pantalla no lo advierte.

### C4. Edge Function `bright-responder` abierta
> **Actualización 26 dic 2026:** se decidió retirar esta función en lugar de corregirla. Pasos para borrarla de Supabase: README, sección 9.

Es el hook de correo de Auth, publicada con `verify_jwt = false` y **sin verificar la firma del webhook**.
- Cualquiera puede llamarla para enviar un correo con la marca RESGER.
- `token_hash`, `email_action_type` y `redirect_to` vienen del llamante; los dos primeros se insertan **sin escapar** en el HTML (inyección de contenido → phishing).
- Registra el payload completo en logs, **incluido el token** de confirmación/recuperación.
- Hoy envía desde `onboarding@resend.dev`, que normalmente solo entrega al dueño de la cuenta Resend. Eso limita el abuso y también significa que tus usuarios probablemente **no reciben** los correos.

**Corrección:** verificar la firma con `standardwebhooks` y `SEND_EMAIL_HOOK_SECRET`, escapar valores, no registrar el payload, quitar CORS `*`, usar dominio propio.

### C5. Venta no atómica y calculada en el navegador
`NewSale.tsx:272–301`: tres escrituras separadas; el `update` de stock no revisa errores; el stock se calcula con el valor leído al abrir la pantalla (dos cajas se pisan); precio, descuento y total los envía el cliente. En la base hay **1 venta sin ítems** (compatible con este fallo o con C3).

---

## 2. Errores funcionales confirmados

| # | Error | Evidencia |
|---|---|---|
| F1 | **No hay forma de subir imágenes** (corregido): el código que las sube está en pantallas inalcanzables, y además el bucket `product-images` no existe. | `storage.buckets` vacío; `Products.tsx` ignora `onAddProduct`/`onEditProduct` |
| F2 | **Dashboard: consulta con error 400.** `company_members` → `profile:profiles(...)` no tiene FK. Todos los vendedores aparecen como "Colaborador". | Log API `PGRST200`; `Dashboard.tsx:115, 225–248` |
| F3 | **Cargue masivo quedará en `processing` con contadores en 0**: `bulk_uploads` no tiene política de UPDATE y la RPC no es `security definer`. Latente: el front aún no la usa. | políticas + `apply_bulk_restock` |
| F4 | **Retirado:** `CreateProduct` no envía costo, pero esa pantalla es inalcanzable. El formulario real sí lo envía. `CreateClient`, `CreateProduct` y `EditProduct` son código muerto. | ver [plan de corrección](plan_correccion_codigo.md) |
| F5 | **Fechas desfasadas**: se agrupa por `toISOString()` (UTC); ventas de la noche en Colombia caen al día siguiente. La RPC usa `current_date` UTC. | `Dashboard.tsx:146–159` |
| F6 | **Totales truncables**: sumas hechas en el cliente sin paginar. Con el límite por defecto de la API (1 000 filas), cierres de caja y métricas saldrían incompletos. No verifiqué el límite de tu proyecto. | `SalesHistory.tsx:261–278`, `UserManagement.tsx:110`, `Clients.tsx:59` |
| F7 | `.in('venta_id', ids)` sin tope: con cientos de ventas la URL puede exceder el límite. | `Dashboard.tsx:174` |
| F8 | Editar un producto en el modal reasigna `user_id` al editor; si la API devuelve 0 filas, `data[0]` queda `undefined`. | `Products.tsx:125–149` |
| F9 | `activeCompany` posiblemente `null` al eliminar o reabastecer. | `tsc`: Clients.tsx:138, Products.tsx:175, 198 |
| F10 | El PDF de cierre descarga **todos los perfiles** de la plataforma. | `SalesHistory.tsx:361` |
| F11 | El buscador interpola el texto en un filtro `.or()`: una coma o paréntesis rompe la consulta. Impacto de seguridad bajo (el filtro de empresa y RLS se mantienen). | `TopBar.tsx:59` |

---

## 3. DDL y base de datos

| # | Sev. | Hallazgo |
|---|---|---|
| D1 | Alta | **Deriva repo ↔ base.** La base registra 3 migraciones (`fix_insert_rls_company_scope`, `bulk_restock_schema`, `product_sku_auto_sequence`) que no están en el repo; los 2 SQL del repo no figuran como migraciones. `ventas_metodo_pago_check` está en el repo y **no existe** en la base. |
| D2 | Alta | Sin CHECK en `stock`, `precio`, `costo`, `cantidad`, `total`, `descuento`, `company_members.role`. |
| D3 | Media | `company_id` admite NULL en `productos`, `ventas`, `clientes`, `company_members` (hoy 0 filas nulas). |
| D4 | Media | Sin FK de `user_id` / `profiles.id` hacia `auth.users`. |
| D5 | Media | `companies.owner_id` es NULL en **5 de 5** empresas: el front nunca lo envía. |
| D6 | Media | `handle_new_user` asigna invitaciones **al registrarse**, antes de confirmar el correo. Si "Confirm email" estuviera desactivado, bastaría conocer un correo invitado. No pude verificar ese ajuste. |
| D7 | Baja | FKs sin índice: `ventas.cliente_id`, `cierres_caja.company_id`, `bulk_uploads.company_id`, `bulk_upload_items.producto_id`. |
| D8 | Baja | Índices duplicados: `idx_company_members_company_user`, `idx_productos_company_sku`. |
| D9 | Baja | 27 avisos `auth_rls_initplan` (usar `(select auth.uid())`) y 61 de políticas permisivas múltiples. |
| D10 | Baja | `anon` y `authenticated` tienen todos los privilegios de tabla (incluido TRUNCATE): RLS es la única barrera. |
| D11 | Baja | 3 funciones sin `search_path` fijo; extensiones `pg_net`, `pg_trgm`, `unaccent` en `public`. |
| D12 | Baja | `process_pending_invitations` no tiene trigger (código muerto). `get_dashboard_summary` existe y el front no la usa. |
| D13 | Baja | `pilot_registrations` admite inserts anónimos sin límite (spam; contiene datos personales). La app no la usa. |
| D14 | Config | **Protección de contraseñas filtradas desactivada** ([guía](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)). |

Referencia de los avisos: [linter de Supabase](https://supabase.com/docs/guides/database/database-linter). Los avisos sobre `handle_new_user` y `process_pending_invitations` ejecutables por `anon` son de bajo riesgo real: Postgres no permite invocar funciones de trigger directamente.

---

## 4. Clean Architecture y DDD

### Estado actual
**No hay arquitectura por capas.** UI, consultas, reglas de negocio y PDF conviven en el mismo componente. No existen `domain`, `application`, `infrastructure`, repositorios ni servicios. No se usa Redux ni Saga.

| Principio | Estado |
|---|---|
| Regla de dependencia | Incumplida: 16 archivos de UI importan Supabase. |
| Dominio independiente | No existe; `types.ts` son formas de tablas y casi no se usa (63 `any`). |
| Invariantes protegidas | No: "stock ≥ 0", "total = suma de líneas", "solo admin agrega miembros" no se garantizan en ningún lado. |
| Casos de uso | Implícitos en manejadores de clic (`handleCheckout`, `handlePerformClosure`). |
| Lenguaje ubicuo | Mezcla español (tablas) e inglés (código, datos demo `name/price`). |
| Testabilidad | Nula: sin pruebas y sin lógica separada de la UI. |

### Contextos delimitados propuestos
| Contexto | Agregado raíz | Invariantes |
|---|---|---|
| Identidad y acceso | Empresa (miembros, invitaciones) | Solo un admin agrega miembros; siempre queda un admin. |
| Catálogo e inventario | Producto | Stock ≥ 0; SKU único por empresa. |
| Ventas (POS) | Venta (líneas) | Atómica; total calculado por el servidor; no se borra, se anula. |
| Clientes | Cliente | Teléfono/correo únicos por empresa. |
| Caja | Cierre | Periodos sin solape; total calculado en servidor. |
| Cargue masivo | Cargue | Solo admin; estado final consistente. |

### Estructura objetivo
```
src/
  modules/<contexto>/
    domain/          # entidades, value objects, reglas (TS puro, sin React ni Supabase)
    application/     # casos de uso + interfaces de repositorio
    infrastructure/  # repositorios Supabase (único lugar que importa supabase)
    ui/              # componentes y hooks
  shared/            # errores, formato, tipos generados
```
Migrar **contexto por contexto**, empezando por Ventas. Con Supabase, las invariantes críticas deben vivir además en la base (constraints, RLS, RPC): el navegador no es confiable.

**Redux/Saga:** no lo recomiendo; para estado de servidor basta TanStack Query sobre los repositorios.

---

## 5. Calidad (equivalente a Sonar) y código basura

**Sonar no se ejecutó:** no hay `sonar-project.properties`, scanner, ESLint, pruebas ni CI. Las cifras siguientes son de `tsc` y búsquedas.

- `tsc` normal pasa; con `--strict --noUnusedLocals --noUnusedParameters` hay **36 errores** (8 de tipo, 28 declaraciones sin uso). La versión anterior de este informe decía 41; era un conteo erróneo.
- Tamaño: `NewSale.tsx` 1 294 líneas, `SalesHistory.tsx` 1 206, `UserManagement.tsx` 811, `Settings.tsx` 726, `Dashboard.tsx` 646.
- 63 `any`, 41 `alert()`, 27 `console.error`.
- Duplicación: PDF (3 sitios), alta de cliente (3), formulario de producto (3), carga de datos demo (2).
- Cobertura de pruebas: **0 %**.

**Código muerto**
- `Dashboard.tsx`: `fetchDashboardData` nunca se llama (la ruta RPC está muerta). `applyDashboardSummary` sí se usa, al contrario de lo que decía la versión anterior.
- `NewSale.tsx`: imports sin uso (`htmlToImage` y otro) y líneas 335–338 duplicadas.
- `SalesHistory.tsx`: 8 imports sin uso; `setPaymentFilter` nunca se usa (filtro de pago a medias).
- `Settings.tsx` (`Bell`, `Camera`, rama `never`), `UserManagement.tsx` (`isAdmin`, parámetro `userId`), `App.tsx`, `CreateClient`, `EditProduct`, `Sidebar`, `TopBar`: imports/variables sin uso.
- `lib/initialData.ts`: import sin uso; costos `2.30` y `5.00` en productos de miles.

**Sobrantes:** nombre `react-example`, `metadata.json`, comentario de AI Studio y URL ngrok en `vite.config.ts`, `lang="en"`, script `clean` con `rm -rf` (falla en Windows), README que dice React 18 (es 19), `Prompt Maestro….md` sin versionar en la raíz.

**Dependencias:** `npm audit` → 14 vulnerabilidades (1 crítica, 9 altas, 2 moderadas, 2 bajas). La crítica (`proxy-addr`) llega por `express` y `protobufjs` por `@google/genai`, **ambos sin uso**. Sin uso además: `pg`, `dotenv`, `tsx`, `autoprefixer`, `@types/express`. `ws`, `dompurify` y `vite` requieren actualización.

**Lo que está bien:** RLS activo en las 12 tablas; `.env` ignorado y sin claves JWT, `re_` o `sb_secret_` en el historial; sin `dangerouslySetInnerHTML` ni `eval`; el código usa solo la anon key.

---

## 6. Plan de remediación

| Fase | Acción | Entregable |
|---|---|---|
| **0 (hoy)** | Revisar membresías no autorizadas; proteger la Edge Function; activar protección de contraseñas filtradas. | consulta al inicio de la propuesta 01 |
| **1 (urgente)** | RLS, FKs sin cascada, `create_company`. Cambios en `App.tsx` y `UserManagement.tsx` en el mismo despliegue. | `sql/propuesta_01_seguridad_rls.sql` |
| **2** | Constraints, `create_sale`, bucket de imágenes; cambiar `NewSale.tsx`; corregir F2, F4, F9, F10. | `sql/propuesta_02_integridad.sql` |
| **3** | Dependencias, código muerto, `strict: true`, versionar el esquema con Supabase CLI. | — |
| **4** | Mover salarios a una tabla solo-admin; capas por contexto; ESLint, Vitest, Sonar y CI. | — |

**Las propuestas SQL no están aplicadas ni probadas.** Probarlas en una copia antes de producción. Pendiente de decisión de negocio: ¿los empleados pueden borrar productos y clientes? La propuesta 01 mantiene el comportamiento actual.

**Sobre "sin errores ni vulnerabilidades":** ninguna auditoría puede garantizarlo. Lo alcanzable es cerrar los hallazgos de arriba y sostenerlo con pruebas de RLS, ESLint, Sonar y CI.
