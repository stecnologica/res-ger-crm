import QRCode from 'qrcode';
import jsPDF from 'jspdf';
import { CATALOG_COLORS, CatalogRow, catalogUrl } from './catalogContract';

type PosterCatalog = Pick<CatalogRow, 'slug' | 'tipo' | 'color' | 'titulo' | 'logo_url' | 'whatsapp'>;

/**
 * QR en PNG (data URL). Siempre negro sobre blanco y con margen de 4 módulos: es lo que leen
 * mejor las cámaras. El nivel Q tolera un 25 % de daño, útil en carteles impresos que se gastan.
 */
export const catalogQrPng = (slug: string, width = 1024): Promise<string> =>
  QRCode.toDataURL(catalogUrl(slug), {
    width,
    margin: 4,
    errorCorrectionLevel: 'Q',
    color: { dark: '#000000', light: '#ffffff' },
  });

const posterCopy = (catalog: PosterCatalog) => ({
  headline: catalog.tipo === 'carta' ? 'Escanea y mira nuestra carta' : 'Escanea y mira nuestro catálogo',
  hint: catalog.whatsapp ? 'Haz tu pedido por WhatsApp' : 'Apunta la cámara de tu celular al código',
});

/** El logo se guarda en WEBP, que jsPDF no admite: se pasa a PNG. Sin logo el cartel sigue sirviendo. */
const loadLogo = async (url: string | null): Promise<{ data: string; ratio: number } | null> => {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    const ratio = bitmap.width / bitmap.height;
    bitmap.close();
    return { data: canvas.toDataURL('image/png'), ratio };
  } catch {
    return null;
  }
};

/** Las fuentes incluidas en jsPDF solo tienen caracteres latinos; un emoji saldría como símbolos raros. */
const latinOnly = (text: string) => text.replace(/[^\u0020-\u00ff]/g, '').replace(/\s+/g, ' ').trim();

/** Cartel tamaño carta, listo para imprimir. */
export const buildCatalogPoster = async (catalog: PosterCatalog): Promise<jsPDF> => {
  const [qr, logo] = await Promise.all([catalogQrPng(catalog.slug), loadLogo(catalog.logo_url)]);
  const { headline, hint } = posterCopy(catalog);
  const accent = CATALOG_COLORS.find((c) => c.id === catalog.color)?.hex ?? CATALOG_COLORS[0].hex;

  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const center = width / 2;
  const textWidth = width - 40;

  doc.setFillColor(accent);
  doc.rect(0, 0, width, 10, 'F');
  doc.rect(0, height - 10, width, 10, 'F');

  let y = 22;
  if (logo) {
    const box = 36;
    const w = logo.ratio >= 1 ? box : box * logo.ratio;
    const h = logo.ratio >= 1 ? box / logo.ratio : box;
    doc.addImage(logo.data, 'PNG', center - w / 2, y + (box - h) / 2, w, h, undefined, 'FAST');
    y += box + 6;
  } else {
    y += 12;
  }

  // El nombre puede tener hasta 80 caracteres: se reduce la letra hasta que quepa en dos líneas
  doc.setFont('helvetica', 'bold');
  doc.setTextColor('#191b25');
  const title = latinOnly(catalog.titulo);
  let size = 34;
  doc.setFontSize(size);
  let lines: string[] = doc.splitTextToSize(title, textWidth);
  while (lines.length > 2 && size > 16) {
    size -= 2;
    doc.setFontSize(size);
    lines = doc.splitTextToSize(title, textWidth);
  }
  const lineHeight = size * 0.42;
  doc.text(lines, center, y + lineHeight * 0.8, { align: 'center', lineHeightFactor: 1.15 });
  y += lines.length * lineHeight + 8;

  doc.setFontSize(20);
  doc.setTextColor(accent);
  doc.text(headline, center, y + 5, { align: 'center' });
  y += 11;

  const qrSize = 120;
  doc.addImage(qr, 'PNG', center - qrSize / 2, y, qrSize, qrSize, undefined, 'FAST');
  y += qrSize + 6;

  doc.setFontSize(16);
  doc.setTextColor('#191b25');
  doc.text(hint, center, y, { align: 'center' });

  // La dirección escrita sirve a quien no pueda escanear
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor('#434656');
  doc.text(catalogUrl(catalog.slug).replace(/^https?:\/\//, ''), center, y + 9, { align: 'center' });

  return doc;
};
