import { supabase } from './supabase';

// Almacén en Supabase Storage. Cada archivo vive en la carpeta de su empresa:
//   <company_id>/<identificador>.webp
// Las políticas de la base solo dejan escribir dentro de la carpeta de la empresa del usuario.
export const PRODUCT_IMAGES_BUCKET = 'product-images';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// El archivo original puede ser grande (fotos de celular); se reduce antes de subirlo.
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
// El almacén rechaza archivos de más de 2 MB.
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1200;

export const IMAGE_ACCEPT = ACCEPTED_TYPES.join(',');

/** Devuelve el motivo del rechazo, o null si el archivo se puede usar. */
export const validateImageFile = (file: File): string | null => {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Formato no permitido. Usa JPG, PNG o WEBP.';
  if (file.size > MAX_SOURCE_BYTES) return 'La imagen supera el tamaño máximo de 15 MB.';
  return null;
};

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Reduce la imagen a MAX_SIDE px y la convierte a WEBP (o JPEG si el navegador no sabe crear WEBP). */
const shrinkImage = async (file: File): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> => {
  let bitmap: ImageBitmap;
  try {
    // 'from-image' respeta la orientación EXIF de las fotos de celular.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bitmap = await createImageBitmap(file);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('No se pudo procesar la imagen en este navegador.');
  }
  // Fondo blanco: las transparencias de un PNG no deben quedar negras al convertirlas.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const webp = await canvasToBlob(canvas, 'image/webp', 0.82);
  // Algunos navegadores no crean WEBP y devuelven PNG sin avisar.
  if (webp && webp.type === 'image/webp') return { blob: webp, ext: 'webp' };

  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.85);
  if (!jpeg) throw new Error('No se pudo procesar la imagen.');
  return { blob: jpeg, ext: 'jpg' };
};

/** Sube la imagen a la carpeta de la empresa y devuelve su dirección pública y su ruta. */
export const uploadProductImage = async (companyId: string, file: File): Promise<{ url: string; path: string }> => {
  const { blob, ext } = await shrinkImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('La imagen sigue siendo demasiado pesada. Prueba con otra.');
  }

  const path = `${companyId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
  if (error) throw error;

  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
};

/** Ruta dentro del almacén a partir de la dirección pública; null si no es una imagen de este almacén. */
const pathFromPublicUrl = (url: string): string | null => {
  const marker = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  try {
    return decodeURIComponent(url.slice(index + marker.length).split('?')[0]);
  } catch {
    return null;
  }
};

/**
 * Borra una imagen del almacén. Nunca lanza: si falla, queda un archivo suelto,
 * lo cual es mejor que bloquear al usuario. Solo borra dentro de la carpeta de la empresa dada.
 */
export const removeProductImage = async (companyId: string, url?: string | null): Promise<void> => {
  if (!url) return;
  const path = pathFromPublicUrl(url);
  if (!path || !path.startsWith(`${companyId}/`)) return;
  const { error } = await supabase.storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
  if (error) console.error('No se pudo borrar la imagen anterior:', error.message);
};
