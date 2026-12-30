// Contrato del catálogo público, versión 1 (`catalog.v1`).
//
// Es lo único que comparten el CRM y el sitio público del catálogo: el CRM lo publica
// (función `publish_catalog` en Supabase) y el sitio lo lee (`get_public_catalog`).
// Si cambia la forma, sube `version` y el sitio debe aceptar ambas durante la transición.
//
// Por diseño NO incluye costo, stock, SKU ni ids de usuario o empresa.

export type CatalogType = 'catalogo' | 'carta';

/**
 * Paleta de colores de acento; todos tienen contraste suficiente con texto blanco.
 * Misma lista que la restricción `catalogs_color_palette` de la base y que `theme.ts` del sitio.
 */
export const CATALOG_COLORS = [
  { id: 'azul', nombre: 'Azul', hex: '#003ec7' },
  { id: 'indigo', nombre: 'Índigo', hex: '#4338ca' },
  { id: 'verde', nombre: 'Verde', hex: '#047857' },
  { id: 'turquesa', nombre: 'Turquesa', hex: '#0f766e' },
  { id: 'rojo', nombre: 'Rojo', hex: '#b91c1c' },
  { id: 'naranja', nombre: 'Naranja', hex: '#c2410c' },
  { id: 'rosa', nombre: 'Rosa', hex: '#be185d' },
  { id: 'grafito', nombre: 'Grafito', hex: '#1f2937' },
] as const;

export type CatalogColor = (typeof CATALOG_COLORS)[number]['id'];

export interface CatalogProductV1 {
  nombre: string;
  descripcion: string | null;
  precio: number;
  imagen_url: string | null;
  /** Fotos adicionales. Ausente en copias publicadas antes de permitir varias. */
  imagenes?: string[];
}

export interface CatalogCategoryV1 {
  nombre: string;
  productos: CatalogProductV1[];
}

export interface CatalogV1 {
  version: 1;
  generated_at: string;
  empresa: {
    nombre: string;
    slug: string;
    tipo: CatalogType;
    /** Ausente en copias publicadas antes de existir el color: usar 'azul'. */
    color?: CatalogColor;
    descripcion: string | null;
    logo_url: string | null;
    portada_url?: string | null;
    /** Dígitos con indicativo de país, p. ej. 573001234567. */
    whatsapp: string | null;
    iva_incluido: boolean;
  };
  categorias: CatalogCategoryV1[];
}

/** Datos del catálogo de una empresa (fila de `catalogs`, sin la copia publicada). */
export interface CatalogRow {
  company_id: string;
  slug: string;
  tipo: CatalogType;
  color: CatalogColor;
  titulo: string;
  descripcion: string | null;
  logo_url: string | null;
  portada_url: string | null;
  whatsapp: string | null;
  precios_incluyen_iva: boolean;
  activo: boolean;
  consent_at: string | null;
  policy_version: string | null;
  published_at: string | null;
}

/** Respuesta de `catalog_status`. */
export interface CatalogStatus {
  configurado: boolean;
  activo?: boolean;
  published_at?: string | null;
  marcados?: number;
  visibles?: number;
  sin_stock?: number;
  hay_cambios?: boolean;
}

export const CATALOG_ROW_COLUMNS =
  'company_id, slug, tipo, color, titulo, descripcion, logo_url, portada_url, whatsapp, precios_incluyen_iva, activo, consent_at, policy_version, published_at';

// Misma lista que la restricción `catalogs_slug_reserved` de la base.
const RESERVED_SLUGS = ['admin', 'api', 'app', 'www', 'login', 'static', 'assets', 'public', 'catalogo', 'carta', 'resger', 'crm', 'demo', 'test'];

/**
 * Dirección base del sitio del catálogo. Va dentro de los QR impresos: si se cambia,
 * la anterior debe seguir activa y redirigir a la nueva.
 */
const CATALOG_BASE_URL: string = (
  (import.meta.env.VITE_CATALOG_BASE_URL as string | undefined) || 'https://catalogo-resger.vercel.app'
).replace(/\/+$/, '');

/** "Pan de Abril" → "pan-de-abril" */
export const slugify = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');

export const isValidSlug = (slug: string): boolean =>
  /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length >= 3 && slug.length <= 40 && !RESERVED_SLUGS.includes(slug);

export const slugProblem = (slug: string): string | null => {
  if (slug.length < 3) return 'La dirección debe tener al menos 3 caracteres.';
  if (slug.length > 40) return 'La dirección no puede pasar de 40 caracteres.';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Usa solo minúsculas, números y guiones (sin guiones al inicio, al final ni repetidos).';
  if (RESERVED_SLUGS.includes(slug)) return 'Esa dirección está reservada. Elige otra.';
  return null;
};

/** Celular colombiano de 10 dígitos (3XXXXXXXXX) → "573XXXXXXXXX". Devuelve null si no es válido. */
export const toWhatsappDigits = (input: string): string | null => {
  const digits = input.replace(/\D/g, '');
  return /^3\d{9}$/.test(digits) ? `57${digits}` : null;
};

/** "573001234567" → "3001234567" para mostrarlo en el campo. */
export const fromWhatsappDigits = (stored: string | null): string =>
  stored ? stored.replace(/^57/, '') : '';

export const catalogUrl = (slug: string): string => `${CATALOG_BASE_URL}/${slug}`;
