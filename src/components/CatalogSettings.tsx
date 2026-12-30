import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Globe, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCompany } from '../context/CompanyContext';
import { LEGAL_VERSION } from '../legal/content';
import { IMAGE_ACCEPT, removeProductImage, uploadProductImage, validateImageFile } from '../lib/productImages';
import {
  CATALOG_COLORS,
  CATALOG_ROW_COLUMNS,
  CatalogColor,
  CatalogRow,
  CatalogStatus,
  CatalogType,
  catalogUrl,
  fromWhatsappDigits,
  slugProblem,
  slugify,
  toWhatsappDigits,
} from '../lib/catalogContract';
import { CatalogShare } from './CatalogShare';

interface CatalogSettingsProps {
  onBack: () => void;
  onOpenProducts: () => void;
}

const inputClass =
  'w-full bg-[#fbf8ff] border border-[#c3c5d9]/50 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-[#003ec7]';
const labelClass = 'block text-xs font-semibold text-[#434656] mb-1 font-display';
const cardClass = 'bg-white rounded-xl border border-[#c3c5d9]/30 shadow-xs p-5 space-y-4';

const formatDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '';

export const CatalogSettings: React.FC<CatalogSettingsProps> = ({ onBack, onOpenProducts }) => {
  const { activeCompany, activeMembership } = useCompany();
  const companyId = activeCompany?.id;
  const isAdmin = activeMembership?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<CatalogRow | null>(null);
  const [status, setStatus] = useState<CatalogStatus | null>(null);

  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<CatalogType>('catalogo');
  const [color, setColor] = useState<CatalogColor>('azul');
  const [descripcion, setDescripcion] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [iva, setIva] = useState(true);
  const [activo, setActivo] = useState(false);
  const [consent, setConsent] = useState(false);

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoPreview, setLogoPreview] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [coverPreview, setCoverPreview] = useState('');
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fillForm = (row: CatalogRow | null) => {
    const name = activeCompany?.nombre || '';
    setTitulo(row?.titulo ?? name);
    setTipo(row?.tipo ?? 'catalogo');
    setColor(row?.color ?? 'azul');
    setDescripcion(row?.descripcion ?? '');
    setWhatsapp(fromWhatsappDigits(row?.whatsapp ?? null));
    setSlug(row?.slug ?? slugify(name));
    setSlugTouched(!!row);
    setIva(row?.precios_incluyen_iva ?? true);
    setActivo(row?.activo ?? false);
    setConsent(!!row?.consent_at);
    setLogoFile(null);
    setRemoveLogo(false);
    setCoverFile(null);
    setRemoveCover(false);
  };

  const fetchCatalog = async (): Promise<CatalogRow | null> => {
    const { data, error } = await supabase
      .from('catalogs')
      .select(CATALOG_ROW_COLUMNS)
      .eq('company_id', companyId!)
      .maybeSingle();
    if (error) throw error;
    return (data as CatalogRow | null) ?? null;
  };

  const fetchStatus = async () => {
    const { data, error } = await supabase.rpc('catalog_status', { p_company_id: companyId });
    if (error) throw error;
    setStatus(data as CatalogStatus);
  };

  /** Recarga lo guardado sin tocar lo que hay escrito en el formulario. */
  const refresh = async () => {
    const row = await fetchCatalog();
    setCatalog(row);
    if (row) await fetchStatus();
  };

  useEffect(() => {
    if (!companyId || !isAdmin) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const row = await fetchCatalog();
        if (cancelled) return;
        setCatalog(row);
        fillForm(row);
        if (row) await fetchStatus();
        else setStatus({ configurado: false });
      } catch (err: any) {
        if (!cancelled) setMessage({ type: 'error', text: 'No se pudo cargar el catálogo: ' + (err?.message || 'error desconocido') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [companyId, isAdmin]);

  // Vista previa del logo elegido; se libera al cambiarlo
  useEffect(() => {
    if (!logoFile) {
      setLogoPreview('');
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const currentLogo = removeLogo ? '' : (logoPreview || catalog?.logo_url || '');

  const handleLogoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) {
      setMessage({ type: 'error', text: problem });
      return;
    }
    setLogoFile(file);
    setRemoveLogo(false);
  };

  // Vista previa de la portada elegida; se libera al cambiarla
  useEffect(() => {
    if (!coverFile) {
      setCoverPreview('');
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const currentCover = removeCover ? '' : (coverPreview || catalog?.portada_url || '');

  const handleCoverSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) {
      setMessage({ type: 'error', text: problem });
      return;
    }
    setCoverFile(file);
    setRemoveCover(false);
  };

  const handleTituloChange = (value: string) => {
    setTitulo(value);
    // Mientras nadie edite la dirección a mano, sigue al nombre
    if (!catalog && !slugTouched) setSlug(slugify(value));
  };

  const dirty =
    !catalog ||
    logoFile !== null ||
    removeLogo ||
    coverFile !== null ||
    removeCover ||
    titulo.trim() !== catalog.titulo ||
    tipo !== catalog.tipo ||
    color !== catalog.color ||
    (descripcion.trim() || null) !== catalog.descripcion ||
    whatsapp.trim() !== fromWhatsappDigits(catalog.whatsapp) ||
    slug !== catalog.slug ||
    iva !== catalog.precios_incluyen_iva ||
    activo !== catalog.activo;

  const fail = (text: string) => setMessage({ type: 'error', text });

  const handleSave = async () => {
    if (!companyId) return;
    setMessage(null);

    const name = titulo.trim();
    if (!name) return fail('Escribe el nombre que verán tus clientes.');
    const slugIssue = slugProblem(slug);
    if (slugIssue) return fail(slugIssue);
    let whatsappDigits: string | null = null;
    if (whatsapp.trim()) {
      whatsappDigits = toWhatsappDigits(whatsapp);
      if (!whatsappDigits) return fail('El WhatsApp debe ser un celular colombiano de 10 dígitos, por ejemplo 3001234567.');
    }
    if (activo && !catalog?.consent_at && !consent) {
      return fail('Para mostrar el catálogo debes confirmar que la información publicada será pública.');
    }

    if (
      catalog?.published_at &&
      slug !== catalog.slug &&
      !window.confirm(
        `Vas a cambiar la dirección de "${catalog.slug}" a "${slug}". Los códigos QR impresos y los enlaces que ya compartiste dejarán de funcionar. ¿Continuar?`,
      )
    ) {
      return;
    }

    setSaving(true);
    let newLogoUrl: string | null = null;
    let newCoverUrl: string | null = null;
    try {
      let logo = removeLogo ? null : catalog?.logo_url ?? null;
      if (logoFile) {
        newLogoUrl = (await uploadProductImage(companyId, logoFile)).url;
        logo = newLogoUrl;
      }
      let cover = removeCover ? null : catalog?.portada_url ?? null;
      if (coverFile) {
        newCoverUrl = (await uploadProductImage(companyId, coverFile)).url;
        cover = newCoverUrl;
      }

      const values = {
        slug,
        tipo,
        color,
        titulo: name,
        descripcion: descripcion.trim() || null,
        logo_url: logo,
        portada_url: cover,
        whatsapp: whatsappDigits,
        precios_incluyen_iva: iva,
        activo,
        // El consentimiento se registra la primera vez que se activa y no se reescribe
        consent_at: catalog?.consent_at ?? (activo ? new Date().toISOString() : null),
        policy_version: catalog?.policy_version ?? (activo ? LEGAL_VERSION : null),
      };

      const { data, error } = catalog
        ? await supabase.from('catalogs').update(values).eq('company_id', companyId).select(CATALOG_ROW_COLUMNS).single()
        : await supabase.from('catalogs').insert({ company_id: companyId, ...values }).select(CATALOG_ROW_COLUMNS).single();
      if (error) throw error;

      const saved = data as CatalogRow;
      if (catalog?.logo_url && catalog.logo_url !== saved.logo_url) {
        await removeProductImage(companyId, catalog.logo_url);
      }
      if (catalog?.portada_url && catalog.portada_url !== saved.portada_url) {
        await removeProductImage(companyId, catalog.portada_url);
      }
      setCatalog(saved);
      fillForm(saved);
      await fetchStatus();
      setMessage({ type: 'success', text: 'Datos guardados.' });
    } catch (err: any) {
      await removeProductImage(companyId, newLogoUrl);
      await removeProductImage(companyId, newCoverUrl);
      if (err?.code === '23505') fail('Esa dirección ya la usa otra empresa. Elige otra.');
      else fail('No se pudo guardar: ' + (err?.message || 'error desconocido'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!companyId || !catalog) return;
    setMessage(null);
    setPublishing(true);
    try {
      const { data, error } = await supabase.rpc('publish_catalog', { p_company_id: companyId });
      if (error) throw error;
      await refresh();
      const count = (data as { productos: number }).productos;
      setMessage({
        type: 'success',
        text:
          `Publicado: ${count} producto${count === 1 ? '' : 's'}.` +
          (catalog.activo ? '' : ' Tu catálogo sigue oculto: actívalo y guarda para que el público lo vea.'),
      });
    } catch (err: any) {
      fail('No se pudo publicar: ' + (err?.message || 'error desconocido'));
    } finally {
      setPublishing(false);
    }
  };

  const setAllInCatalog = async (value: boolean) => {
    if (!companyId) return;
    const question = value
      ? 'Se incluirán en el catálogo todos los productos que tienen stock. ¿Continuar?'
      : 'Se quitarán todos los productos del catálogo. ¿Continuar?';
    if (!window.confirm(question)) return;

    setMessage(null);
    setBulkBusy(true);
    try {
      const update = supabase.from('productos').update({ en_catalogo: value }).eq('company_id', companyId);
      const { error } = value ? await update.gt('stock', 0) : await update;
      if (error) throw error;
      await fetchStatus();
      setMessage({ type: 'success', text: value ? 'Productos con stock incluidos. Pulsa Publicar para que el público los vea.' : 'Productos quitados del catálogo. Pulsa Publicar para aplicarlo.' });
    } catch (err: any) {
      fail('No se pudo actualizar los productos: ' + (err?.message || 'error desconocido'));
    } finally {
      setBulkBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Solo un administrador puede configurar el catálogo público.
        <button type="button" onClick={onBack} className="block mx-auto mt-3 font-bold text-brand-primary">
          Volver
        </button>
      </div>
    );
  }

  if (loading) {
    return <div className="p-10 text-center text-[#434656]">Cargando catálogo...</div>;
  }

  const published = !!catalog?.published_at;

  return (
    <div className="p-4 sm:p-8 max-w-[900px] mx-auto min-h-screen space-y-5">
      <div>
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-brand-primary mb-2">
          <ArrowLeft className="w-4 h-4" /> Volver
        </button>
        <h1 className="font-display text-2xl font-black text-[#191b25] tracking-tight">Catálogo público</h1>
        <p className="text-xs text-[#434656] mt-0.5">
          Una página web con tus productos para compartir con tus clientes. Lo que ven es una copia que se actualiza cuando pulsas Publicar.
        </p>
      </div>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 p-3 rounded-xl text-xs font-semibold ${
            message.type === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {message.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {message.text}
        </div>
      )}

      {/* Estado */}
      <section className={cardClass} aria-label="Estado del catálogo">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
            !catalog ? 'bg-slate-100 text-slate-600' : catalog.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
          }`}>
            {!catalog ? 'Sin configurar' : catalog.activo ? 'Visible al público' : 'Oculto'}
          </span>
          {catalog && (
            <span className="text-[11px] text-[#434656]">
              {published ? `Publicado el ${formatDate(catalog.published_at)}` : 'Aún no has publicado'}
            </span>
          )}
          {catalog && published && status?.hay_cambios && (
            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
              Cambios sin publicar
            </span>
          )}
        </div>

        {catalog && (
          <div className="flex items-start gap-2 text-xs text-[#434656]">
            <Globe className="w-4 h-4 shrink-0 text-[#003ec7]" />
            <div className="font-mono font-bold text-[#191b25] break-all">{catalogUrl(catalog.slug)}</div>
          </div>
        )}
      </section>

      {catalog && <CatalogShare catalog={catalog} />}

      {/* Datos del negocio */}
      <section className={cardClass} aria-label="Datos del catálogo">
        <h2 className="font-display text-sm font-extrabold text-[#191b25]">Datos del negocio</h2>

        <div>
          <label htmlFor="cat-titulo" className={labelClass}>Nombre que verán tus clientes *</label>
          <input id="cat-titulo" type="text" maxLength={80} value={titulo} onChange={(e) => handleTituloChange(e.target.value)} className={inputClass} />
        </div>

        <div>
          <span className={labelClass}>Formato</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([
              ['catalogo', 'Catálogo', 'Fotos en cuadrícula. Ideal para tiendas.'],
              ['carta', 'Carta', 'Lista por categorías. Ideal para comidas y bebidas.'],
            ] as const).map(([value, title, hint]) => (
              <label
                key={value}
                className={`flex items-start gap-2 p-3 rounded-xl border cursor-pointer text-xs ${
                  tipo === value ? 'border-[#003ec7] bg-[#003ec7]/5' : 'border-[#c3c5d9]/50 bg-white'
                }`}
              >
                <input type="radio" name="cat-tipo" checked={tipo === value} onChange={() => setTipo(value)} className="mt-0.5" />
                <span>
                  <span className="block font-bold text-[#191b25]">{title}</span>
                  <span className="text-[#434656]">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <span className={labelClass} id="cat-color-label">
            Color del catálogo: {CATALOG_COLORS.find((c) => c.id === color)?.nombre}
          </span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="cat-color-label">
            {CATALOG_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={color === c.id}
                aria-label={c.nombre}
                title={c.nombre}
                onClick={() => setColor(c.id)}
                style={{ backgroundColor: c.hex }}
                className={`w-9 h-9 rounded-full cursor-pointer transition-all ${
                  color === c.id ? 'ring-2 ring-offset-2 ring-[#191b25] scale-105' : 'hover:scale-105'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="cat-desc" className={labelClass}>Descripción breve</label>
          <textarea
            id="cat-desc"
            maxLength={500}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="ej. Panadería artesanal. Pedidos con un día de anticipación."
            className={`${inputClass} h-20 resize-none`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cat-wa" className={labelClass}>WhatsApp para pedidos</label>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#434656]">+57</span>
              <input
                id="cat-wa"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
                placeholder="3001234567"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="cat-slug" className={labelClass}>Dirección del catálogo *</label>
            <input
              id="cat-slug"
              type="text"
              maxLength={40}
              value={slug}
              onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }}
              placeholder="pan-de-abril"
              className={`${inputClass} font-mono`}
            />
            {catalog?.published_at && slug !== catalog.slug && (
              <p className="flex items-start gap-1 text-[11px] font-semibold text-amber-700 mt-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Si cambias la dirección, los QR impresos y los enlaces compartidos dejarán de funcionar.
              </p>
            )}
          </div>
        </div>

        <label className="flex items-start gap-2 text-xs text-[#434656] cursor-pointer">
          <input type="checkbox" checked={iva} onChange={(e) => setIva(e.target.checked)} className="mt-0.5" />
          <span>
            <span className="font-bold text-[#191b25]">Los precios ya incluyen IVA</span>
            <span className="block text-[#737688]">Se mostrará como aviso en el catálogo.</span>
          </span>
        </label>

        <div>
          <span className={labelClass}>Logo</span>
          <div className="flex items-center gap-4">
            {currentLogo ? (
              <img src={currentLogo} alt="Logo del negocio" className="w-16 h-16 rounded-xl object-cover border border-[#c3c5d9]/50 bg-slate-50 shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-[#fbf8ff] border border-dashed border-[#c3c5d9] flex items-center justify-center text-slate-300 shrink-0">
                <span className="material-symbols-outlined text-2xl">add_photo_alternate</span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={saving} className="px-3 py-1.5 border border-[#003ec7] text-[#003ec7] hover:bg-[#003ec7]/5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
                {currentLogo ? 'Cambiar logo' : 'Subir logo'}
              </button>
              {currentLogo && (
                <button type="button" onClick={() => { setLogoFile(null); setRemoveLogo(true); }} disabled={saving} className="px-3 py-1.5 border border-[#c3c5d9] text-[#434656] hover:bg-slate-50 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
                  Quitar
                </button>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept={IMAGE_ACCEPT} onChange={handleLogoSelected} className="hidden" aria-label="Seleccionar logo" />
          </div>
        </div>

        <div>
          <span className={labelClass}>Foto de portada</span>
          {currentCover ? (
            <img src={currentCover} alt="Portada del catálogo" className="w-full max-w-md h-32 rounded-xl object-cover border border-[#c3c5d9]/50 bg-slate-50" />
          ) : (
            <div className="w-full max-w-md h-32 rounded-xl bg-[#fbf8ff] border border-dashed border-[#c3c5d9] flex items-center justify-center text-slate-300">
              <span className="material-symbols-outlined text-3xl">panorama</span>
            </div>
          )}
          <p className="text-[10px] text-[#737688] mt-1">Una foto horizontal de tu negocio o tus productos. Aparece en la parte de arriba.</p>
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" onClick={() => coverInputRef.current?.click()} disabled={saving} className="px-3 py-1.5 border border-[#003ec7] text-[#003ec7] hover:bg-[#003ec7]/5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
              {currentCover ? 'Cambiar portada' : 'Subir portada'}
            </button>
            {currentCover && (
              <button type="button" onClick={() => { setCoverFile(null); setRemoveCover(true); }} disabled={saving} className="px-3 py-1.5 border border-[#c3c5d9] text-[#434656] hover:bg-slate-50 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
                Quitar portada
              </button>
            )}
          </div>
          <input ref={coverInputRef} type="file" accept={IMAGE_ACCEPT} onChange={handleCoverSelected} className="hidden" aria-label="Seleccionar foto de portada" />
        </div>

        {/* Visibilidad */}
        <div className="pt-4 border-t border-gray-100 space-y-3">
          <label className="flex items-start gap-2 text-xs text-[#434656] cursor-pointer">
            <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="mt-0.5" />
            <span>
              <span className="font-bold text-[#191b25]">Mostrar mi catálogo al público</span>
              <span className="block text-[#737688]">Si lo desmarcas y guardas, la página deja de mostrarse al instante.</span>
            </span>
          </label>

          {activo && !catalog?.consent_at && (
            <label className="flex items-start gap-2 text-xs text-[#434656] cursor-pointer p-3 rounded-xl bg-amber-50 border border-amber-100">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
              <span>
                Entiendo que el nombre, la descripción, los precios, las imágenes y el WhatsApp de los productos publicados serán visibles para cualquier persona en internet.
              </span>
            </label>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !dirty}
            className="px-5 py-2.5 bg-[#003ec7] hover:bg-[#0052ff] text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {catalog ? 'Guardar cambios' : 'Crear catálogo'}
          </button>
        </div>
      </section>

      {/* Productos y publicación */}
      {catalog && (
        <section className={cardClass} aria-label="Productos y publicación">
          <h2 className="font-display text-sm font-extrabold text-[#191b25]">Productos del catálogo</h2>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-[#fbf8ff] p-3">
              <div className="font-mono text-xl font-black text-[#191b25]">{status?.visibles ?? 0}</div>
              <div className="text-[10px] text-[#434656]">Se mostrarán</div>
            </div>
            <div className="rounded-xl bg-[#fbf8ff] p-3">
              <div className="font-mono text-xl font-black text-[#191b25]">{status?.marcados ?? 0}</div>
              <div className="text-[10px] text-[#434656]">Marcados</div>
            </div>
            <div className="rounded-xl bg-[#fbf8ff] p-3">
              <div className={`font-mono text-xl font-black ${(status?.sin_stock ?? 0) > 0 ? 'text-amber-600' : 'text-[#191b25]'}`}>{status?.sin_stock ?? 0}</div>
              <div className="text-[10px] text-[#434656]">Ocultos sin stock</div>
            </div>
          </div>
          <p className="text-[11px] text-[#737688]">
            Un producto solo se muestra si está marcado y tiene stock. Cuando se agota, deja de aparecer en la siguiente publicación.
          </p>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setAllInCatalog(true)} disabled={bulkBusy} className="px-3 py-1.5 border border-[#003ec7] text-[#003ec7] hover:bg-[#003ec7]/5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
              Incluir todos los que tienen stock
            </button>
            <button type="button" onClick={() => setAllInCatalog(false)} disabled={bulkBusy} className="px-3 py-1.5 border border-[#c3c5d9] text-[#434656] hover:bg-slate-50 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50">
              Quitar todos
            </button>
            <button type="button" onClick={onOpenProducts} className="px-3 py-1.5 text-[#003ec7] rounded-lg text-xs font-bold cursor-pointer hover:underline">
              Elegir uno por uno en Productos
            </button>
          </div>

          <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[#434656] max-w-md">
              {dirty
                ? 'Guarda los cambios de arriba antes de publicar.'
                : status?.hay_cambios || !published
                  ? 'Hay cambios que el público todavía no ve.'
                  : 'Lo que ve el público está al día.'}
            </p>
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing || dirty}
              className="px-5 py-2.5 bg-[#003ec7] hover:bg-[#0052ff] text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {publishing && <Loader2 className="w-4 h-4 animate-spin" />}
              Publicar ahora
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
