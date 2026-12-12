# Plan de corrección del código — RES-GER CRM

**Fecha:** 2026-12-05. Complementa a [auditoria_resger_crm.md](auditoria_resger_crm.md).
**No se modificó código.** Los fragmentos son guía: no están compilados ni probados.
**Medido:** build de producción, `tsc`, búsquedas y lectura de código. **No medido:** tiempos de carga ni comportamiento en ejecución. No leí línea por línea todo el JSX de presentación.

## Corrección a la auditoría anterior
`CreateClient`, `CreateProduct` y `EditProduct` **no se pueden abrir**: `Products` y `Clients` ignoran `onAddProduct`, `onEditProduct` y `onAddClient`, y `NewSale` ignora `onCreateClient`. Por tanto:
- "Subir imagen falla siempre": el único código que sube imágenes es inalcanzable. Hoy **no existe** forma de subir imágenes.
- "Crear producto no envía el costo": ocurre solo en la pantalla muerta. El formulario real (`Products.tsx`) **sí envía el costo**.

---

## 1. Código innecesario (borrar primero, riesgo bajo)

| Qué | Dónde | Acción |
|---|---|---|
| 3 pantallas inalcanzables (~735 líneas) | `CreateClient.tsx`, `CreateProduct.tsx`, `EditProduct.tsx` | Borrar, junto con sus `case` en `App.tsx`, `editingProduct`, los valores en `types.ts → Screen` y las props `on*`. Si quieres imágenes de producto, rescata antes la subida hacia `Products.tsx`. |
| Ruta RPC que nunca se llama | `Dashboard.tsx:66–82` | Borrar o usarla (ver §3). |
| 28 declaraciones sin uso | varios | `tsc --noUnusedLocals --noUnusedParameters` las lista. |
| Líneas duplicadas | `NewSale.tsx:337–338` | Borrar. |
| Menú vacío que nunca se pinta y bloque comentado | `Settings.tsx:229–244` y antes de `:720` | Borrar. |
| 7 dependencias sin uso | `@google/genai`, `express`, `@types/express`, `pg`, `dotenv`, `tsx`, `autoprefixer` | `npm uninstall`. `vite` además está duplicado. |
| Restos de plantilla | `metadata.json`, nombre `react-example`, ngrok y comentario en `vite.config.ts` | Limpiar. |

## 2. Errores nuevos encontrados en esta revisión

| Sev. | Error | Corrección |
|---|---|---|
| Alta | **Métrica inventada**: "Conversión 64.2% · +4.1% eficiencia" está escrita a mano (`SalesHistory.tsx:542`). | Quitar la tarjeta. |
| Alta | **Totales falsos**: "Histórico total" y "Transacciones totales" suman solo las 10 filas de la página (`:539–541`). | Agregado en la base. |
| Alta | **Buscador y filtros** del historial solo miran la página visible (`:464–488`). | Filtrar en la consulta. |
| Alta | **El IVA no se guarda**: `ventas` no tiene subtotal ni impuesto; el recibo del historial no puede mostrarlo. | Agregar columnas `subtotal` e `impuesto`. |
| Media | Todo usuario ve "Administrador de Sistema", "Super Admin" y "Verificado", también los empleados (`Settings.tsx:280–284`). | Mostrar el rol real. |
| Media | **Barra flotante del carrito**: el observador se registra mientras la pantalla carga y nunca se conecta (`NewSale.tsx:77–94`). | Ver abajo. |
| Media | **Tickets PDF de alto fijo** (200/240 mm) sin salto de página: con muchos productos (calculo ~15) se cortan. | Calcular el alto según las líneas. |
| Media | La fecha del recibo usa UTC: de noche sale el día siguiente (`NewSale.tsx:312`). | `new Date().toLocaleDateString('es-CO')`. |
| Media | El buscador superior puede mostrar resultados de una búsqueda anterior (sin cancelación). | Ver §3. |
| Baja | Clase mal escrita `rigitght-[-10%]` (`Auth.tsx:86`). | `right-[-10%]`. |

```ts
// NewSale.tsx — observador del carrito
useEffect(() => {
  const el = cartRef.current;
  if (!el) return;
  const observer = new IntersectionObserver(([e]) => setIsCartVisible(e.isIntersecting));
  observer.observe(el);
  return () => observer.disconnect();
}, [loading]);
```

---

## 3. Rendimiento

**Línea base (build):** JavaScript principal **1 598 kB (465 kB gzip)** en un solo bloque; logo **811 kB**; CSS 69 kB. No hay `lazy`, `memo`, `useCallback` ni cancelación de peticiones.

En orden de beneficio esperado:

**1. Logo.** Redimensionar al tamaño real (se muestra a 64 px de alto) y exportar en WebP. Es el arreglo más barato.

**2. Cargar pantallas y PDF bajo demanda.**
```tsx
const SalesHistory = lazy(() =>
  import('./components/SalesHistory').then(m => ({ default: m.SalesHistory })));

<Suspense fallback={<Spinner />}>{renderScreen()}</Suspense>

// y dentro de la función que genera el PDF:
const { default: jsPDF } = await import('jspdf');
```
Hacer lo mismo con Dashboard (Recharts).

**3. Que la base haga las sumas.** Hoy `Dashboard` trae filas y suma en el navegador, `UserManagement` descarga **todas** las ventas y `Clients` igual. Crear RPCs (`get_dashboard_summary(p_company_id, p_from, p_to)` con zona `America/Bogota`, `get_sales_by_member`, `get_client_metrics`). Además evita el truncado de filas.

**4. Paginar productos y clientes**, y pedir columnas concretas en lugar de `select('*')`.

**5. Caché de datos.** Cada cambio de pantalla desmonta y vuelve a consultar todo. TanStack Query lo resuelve y quita casi todos los `useEffect` + `loading` manuales.

**6. Contexto de empresa.** Recarga cuando cambia el objeto `user` y recrea el valor en cada render.
```ts
useEffect(() => { refreshMemberships(); }, [user?.id]);
const value = useMemo(() => ({ activeCompany, activeMembership, memberships, loading,
  setActiveCompany, refreshMemberships }), [activeCompany, memberships, loading]);
```
(`setActiveCompany` y `refreshMemberships` deben ir en `useCallback`.)

**7. Cancelar búsquedas viejas** (`TopBar.tsx`): bandera `let cancelled = false`, no guardar resultados si es `true`, y activarla en la limpieza del efecto.

**8. Fuentes.** `index.css` importa 4 familias de Google Fonts con muchos pesos, incluida Material Symbols completa, además de usar `lucide-react`. Dejar un solo sistema de iconos y menos pesos.

---

## 4. Código espagueti

**Síntomas:** `NewSale` 1 294 líneas y `SalesHistory` 1 206; consultas, reglas, PDF y JSX juntos; un generador de PDF de 150 líneas escrito dentro de un `onClick` en el JSX (`SalesHistory.tsx:895–1047`).

**Estructura objetivo (por contexto):**
```
src/modules/sales/
  domain/cart.ts              # totales, descuento, límites de stock (TS puro)
  infrastructure/salesRepo.ts # único archivo que habla con Supabase
  application/useCheckout.ts  # caso de uso
  ui/NewSalePage.tsx, ProductGrid.tsx, CartPanel.tsx, ReceiptModal.tsx
src/shared/pdf/ticket.ts      # un solo generador de ticket
```

```ts
// domain/cart.ts
export function cartTotals(items: CartItem[], ivaRate: number, discountPercent: number) {
  const subtotal = items.reduce((s, i) => s + i.product.precio * i.quantity, 0);
  const taxes = subtotal * (ivaRate / 100);
  const discountAmount = (subtotal + taxes) * (discountPercent / 100);
  return { subtotal, taxes, discountAmount, total: subtotal + taxes - discountAmount };
}

// infrastructure/salesRepo.ts  (requiere la RPC de la propuesta 02)
export async function createSale(input: CreateSaleInput) {
  const { data, error } = await supabase.rpc('create_sale', toRpcParams(input));
  if (error) throw error;
  return data;
}
```

**Orden:** (1) borrar código muerto, (2) extraer `ticket.ts`, (3) generar tipos con `supabase gen types` y quitar `any`, (4) repositorios, (5) partir `NewSale` y `SalesHistory`, (6) el resto.

**Reglas para que no vuelva** (en ESLint y CI): `no-restricted-imports` de `lib/supabase` en `ui/`; `max-lines` 300; `max-lines-per-function` 60; `complexity` 10; `react-hooks/exhaustive-deps`; `no-explicit-any`; `strict: true`. Pruebas con Vitest empezando por `cart.ts`.

Un componente `Spinner`, un `notify()` en lugar de 41 `alert()` y un traductor único del error `23505` eliminan la mayor parte de la repetición.

---

## 5. Vulnerabilidades

| Orden | Problema | Corrección |
|---|---|---|
| 1 | Cualquiera puede hacerse admin de otra empresa; cruces entre empresas; borrados en cascada. | [propuesta 01](sql/propuesta_01_seguridad_rls.sql) + cambios en `App.tsx` y `UserManagement.tsx`. |
| 2 | `bright-responder` sin verificar firma. | Ver abajo. |
| 3 | Precio y total decididos por el navegador. | [propuesta 02](sql/propuesta_02_integridad.sql) (`create_sale`). **Con la propuesta actual no basta:** la RPC es `security invoker` y el insert directo sigue permitido, así que se puede saltar. Hay que pasarla a `security definer` (validando la membresía y que el cliente sea de la empresa) y solo entonces retirar el insert directo en `ventas`/`venta_items`. Retirarlo antes rompería la RPC. |
| 4 | Todos los empleados leen los salarios. | Tabla aparte con política solo-admin. No está en las propuestas SQL. |
| 5 | 14 vulnerabilidades en dependencias. | Quitar las sin uso, luego `npm audit fix` y probar. |
| 6 | `npm run dev` usa `--host=0.0.0.0` (visible en la red local) con una versión de Vite con avisos de lectura de archivos en Windows. | Quitar `--host` y actualizar Vite. |
| 7 | El PDF de cierre descarga todos los perfiles (`SalesHistory.tsx:361`). | `.in('id', idsDeVendedores)`. |
| 8 | Texto del buscador dentro de `.or()`. | `query.replace(/[,()%\\]/g, ' ').trim()` |
| 9 | Contraseña mínima de 6 en el cliente; protección de filtradas desactivada. | Subir el mínimo en Supabase Auth y activar la protección. |
| 10 | Roles controlados solo en pantalla. | Toda regla debe estar en RLS o RPC. |

```ts
// bright-responder: rechazar llamadas no firmadas
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

const secret = Deno.env.get("SEND_EMAIL_HOOK_SECRET")!.replace("v1,whsec_", "");
const raw = await req.text();
const payload = new Webhook(secret).verify(raw, Object.fromEntries(req.headers));
// Si la firma no es válida, verify lanza error -> responder 401.
// No registrar el payload; escapar todo valor insertado en el HTML; quitar CORS "*".
```
El secreto se genera al configurar el *Send Email Hook* en Supabase Auth.

---

## 6. Plan de trabajo

| Etapa | Contenido | Cómo comprobar |
|---|---|---|
| 1. Seguridad | §5 puntos 1, 2, 7, 9 | Dos empresas de prueba: ninguna ve ni escribe datos de la otra. Advisors sin avisos críticos. |
| 2. Limpieza | §1 | `tsc` estricto sin declaraciones sin uso; build correcto. |
| 3. Errores | §2 + venta atómica | Dos cajas vendiendo el mismo producto; ticket con 30 líneas. |
| 4. Rendimiento | §3 | Comparar el build con la línea base y medir con Lighthouse. |
| 5. Arquitectura | §4 | Reglas ESLint en verde en CI; pruebas del dominio. |

Antes de la etapa 1, probar en una copia de la base: las propuestas SQL no se han ejecutado.
