# Catálogo público: documentación técnica

**Actualizado:** 21 de diciembre de 2026.
**Guía para el usuario:** [manual_usuario_catalogo.md](manual_usuario_catalogo.md).

## 1. Estado

| Parte | Estado |
|---|---|
| Base de datos (Supabase `xqyyicehzbwkroyylznd`) | Migraciones aplicadas en producción |
| CRM (`res-ger-crm`, rama `feature/publicar-producto-imagen`) | Construido; al escribir este documento, sin commit y sin publicar en `develop` |
| Sitio (`catalogo-resger`) | Construido; al escribir este documento, sin repositorio ni despliegue |

## 2. Cómo se conecta

```
CRM (Vercel)  ──Publicar──►  Supabase  ◄──get_public_catalog(slug)──  Sitio (Vercel)
 administrador                 copia                                    cliente ──► WhatsApp
```

El CRM y el sitio no se llaman entre sí. Publicar guarda una **copia** (`catalogs.snapshot`) y el sitio la lee al cargar, así que publicar no requiere volver a desplegar nada. El CRM solo usa la dirección del sitio (`VITE_CATALOG_BASE_URL`) para mostrar el enlace.

## 3. Base de datos

### Migraciones

| Migración | Qué hace | Script local |
|---|---|---|
| `product_images_storage` | Almacén `product-images` y sus políticas | `sql/fase_1_imagenes_storage.sql` |
| `catalogo_fase_2` | `productos.en_catalogo`, tabla `catalogs` y funciones | `sql/fase_2_catalogo.sql` |
| `catalogo_color` | `catalogs.color` | `sql/fase_3_color_catalogo.sql` |
| `catalogo_fotos_portada` | `productos.imagenes_extra` y `catalogs.portada_url` | `sql/fase_4_fotos_portada.sql` |

> La carpeta `documentacion/sql/` está en `.gitignore`: esos scripts existen en el equipo donde se hicieron, no en GitHub. El historial de migraciones está en Supabase.

### Columnas nuevas en `productos`

| Columna | Detalle |
|---|---|
| `en_catalogo` | `boolean`, por defecto `false` |
| `imagenes_extra` | `text[]`, máximo 4. La foto principal sigue en `imagen_url` |

### Tabla `catalogs` (una fila por empresa)

`company_id`, `slug` (único), `tipo` (`catalogo` \| `carta`), `color`, `titulo`, `descripcion`, `logo_url`, `portada_url`, `whatsapp` (con indicativo, p. ej. `573001234567`), `precios_incluyen_iva`, `activo`, `consent_at`, `policy_version`, `snapshot`, `published_at`, `created_at`, `updated_at`.

Restricciones: formato y palabras reservadas del `slug`, formato del WhatsApp, color dentro de la paleta y consentimiento obligatorio para estar activo. `snapshot` y `published_at` no se pueden escribir desde el cliente; solo los cambia `publish_catalog`.

### Funciones

| Función | Quién puede | Para qué |
|---|---|---|
| `publish_catalog(company_id)` | Administrador de la empresa | Genera y guarda la copia |
| `catalog_status(company_id)` | Administrador de la empresa | Contadores y si hay cambios sin publicar |
| `get_public_catalog(slug)` | Cualquiera (anónimo) | Devuelve la copia si el catálogo está activo |
| `build_catalog_snapshot(company_id)` | Solo uso interno | Arma la copia |

### Almacén de imágenes

Bucket `product-images`: lectura pública, máximo 2 MB por archivo, JPG, PNG o WEBP. Cada archivo vive en `<company_id>/<uuid>.webp` y solo los miembros de esa empresa pueden subir, cambiar o borrar en su carpeta. El CRM reduce cada imagen a un máximo de 1200 px antes de subirla.

Los archivos no se pueden borrar con SQL; hay que usar la API de Storage.

## 4. Contrato `catalog.v1`

Es el único punto compartido entre CRM y sitio. Está en `src/lib/catalogContract.ts` (CRM) y copiado en `src/lib/catalog.ts` (sitio).

```json
{
  "version": 1,
  "generated_at": "2026-12-21T15:00:00Z",
  "empresa": {
    "nombre": "Pan de Abril",
    "slug": "pan-de-abril",
    "tipo": "catalogo",
    "color": "verde",
    "descripcion": "Panadería artesanal",
    "logo_url": "https://…",
    "portada_url": "https://…",
    "whatsapp": "573001234567",
    "iva_incluido": true
  },
  "categorias": [
    {
      "nombre": "Panadería",
      "productos": [
        { "nombre": "Croissant", "descripcion": null, "precio": 5200, "imagen_url": "https://…", "imagenes": [] }
      ]
    }
  ]
}
```

`color`, `portada_url` e `imagenes` son opcionales: las copias publicadas antes de existir no los traen. La copia **nunca** incluye costo, stock, código ni identificadores.

La paleta de colores está en tres lugares que deben coincidir: `catalogContract.ts`, `theme.ts` del sitio y la restricción `catalogs_color_palette`.

## 5. Cambios en el CRM

| Archivo | Qué hace |
|---|---|
| `components/CatalogSettings.tsx` | Pantalla "Catálogo público" (solo administradores) |
| `components/ProductPhotos.tsx` | Galería de hasta 5 fotos en el formulario del producto |
| `components/Products.tsx` | Guardado de fotos, interruptor "Mostrar en catálogo" y acceso a la pantalla |
| `lib/catalogContract.ts` | Tipos, paleta, validación de la dirección y del WhatsApp |
| `lib/productImages.ts` | Validar, reducir, subir y borrar imágenes |
| `App.tsx`, `types.ts`, `Settings.tsx`, `BottomNav.tsx` | Navegación y campos nuevos |

Si falla el guardado de un producto, las fotos recién subidas se borran. Al quitar una foto o eliminar un producto, sus archivos se borran.

El sitio está descrito en el `README.md` del proyecto `catalogo-resger`.

## 6. Despliegue

1. Subir `catalogo-resger` a un repositorio e importarlo en Vercel con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
2. En el proyecto del CRM en Vercel, agregar `VITE_CATALOG_BASE_URL` con la dirección del sitio.
3. Unir la rama del CRM con `develop` (publica en producción). Si la variable se agrega después, hay que hacer **Redeploy**.

## 7. Seguridad

- El público no tiene acceso a `catalogs` ni puede publicar; solo ejecuta `get_public_catalog`.
- El sitio usa únicamente la clave `anon`. La clave `service_role` nunca debe ir en él.
- El sitio dibuja todo como texto y solo carga imágenes del almacén `product-images`.
- `vercel.json` define `Content-Security-Policy` y otras cabeceras.
- Ocultar el interruptor a los empleados es una restricción de la pantalla; la base no impide que un miembro cambie `en_catalogo` con una llamada directa. Publicar sí está restringido a administradores.
- Hay una fase de seguridad general del CRM **pendiente** (ver el manual técnico).

## 8. Decisiones tomadas

- Se publica una copia en lugar de abrir la tabla `productos` al público.
- Un producto sale solo si está marcado **y** tiene stock. No se muestra como "Agotado".
- Todo empieza oculto.
- Los pedidos van por WhatsApp. El 21 de diciembre de 2026 se agregó el carrito.
- Los datos del cliente no se guardan en ningún servidor.

## 9. Pruebas

**Hechas:**
- Permisos y reglas de la base, con pruebas que se deshacen al terminar (administrador, empleado, usuario ajeno y anónimo).
- Sitio con datos simulados en celular, tableta y computador: dos formatos, búsqueda, galería, carrito, formulario, mensaje de WhatsApp, errores y contenido malintencionado.
- CRM con datos simulados: configuración del catálogo, fotos, portada, borrado de archivos y rol de empleado.
- Sitio contra Supabase real: carga de un catálogo publicado.

**No hechas:**
- Subida de fotos reales desde el CRM al almacén, verificada por quien desarrolló.
- Envío de un pedido desde un celular.
- Funcionamiento ya desplegado en Vercel.

## 10. Límites y pendientes

- El pedido no se registra en el CRM ni descuenta inventario.
- No se valida el stock al pedir.
- La vista previa del enlace en WhatsApp no muestra nombre ni foto del negocio.
- El carrito identifica cada producto por categoría y nombre.
- Pendiente: botón **Copiar enlace** y código QR en el CRM.
- Pendiente: cláusula del catálogo en los términos de uso, con revisión de un abogado.
- Ideas acordadas para después: pedidos guardados en el CRM, chat guiado, IA y API de WhatsApp.

## 11. Cómo revertir

- **Ocultar un catálogo:** desmarcar "Mostrar mi catálogo al público" y guardar.
- **Base de datos:** cada uno de los cuatro scripts del catálogo explica en su encabezado cómo deshacerlo. Borrar columnas elimina sus datos.
