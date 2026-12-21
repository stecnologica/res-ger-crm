import React, { useRef } from 'react';
import { IMAGE_ACCEPT, validateImageFile } from '../lib/productImages';

/** Foto del formulario: ya guardada (solo `url`) o recién elegida (`file` + vista previa en `url`). */
export interface ProductPhoto {
  url: string;
  file?: File;
}

/** La principal más 4 adicionales; la base de datos tiene el mismo límite. */
export const MAX_PRODUCT_PHOTOS = 5;

interface ProductPhotosProps {
  photos: ProductPhoto[];
  onChange: (photos: ProductPhoto[]) => void;
  disabled?: boolean;
}

export const ProductPhotos: React.FC<ProductPhotosProps> = ({ photos, onChange, disabled }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const problems: string[] = [];
    const added: ProductPhoto[] = [];
    for (const file of files) {
      const problem = validateImageFile(file);
      if (problem) {
        problems.push(`${file.name}: ${problem}`);
      } else if (photos.length + added.length < MAX_PRODUCT_PHOTOS) {
        added.push({ file, url: URL.createObjectURL(file) });
      } else {
        problems.push(`${file.name}: solo se permiten ${MAX_PRODUCT_PHOTOS} fotos por producto.`);
      }
    }
    if (problems.length > 0) alert(problems.join('\n'));
    if (added.length > 0) onChange([...photos, ...added]);
  };

  const remove = (index: number) => {
    const photo = photos[index];
    if (photo.file) URL.revokeObjectURL(photo.url);
    onChange(photos.filter((_, i) => i !== index));
  };

  const makeMain = (index: number) =>
    onChange([photos[index], ...photos.filter((_, i) => i !== index)]);

  return (
    <div>
      <span className="block text-xs font-semibold text-[#434656] mb-1 font-display">
        Fotos del producto ({photos.length}/{MAX_PRODUCT_PHOTOS})
      </span>
      <div className="flex flex-wrap gap-3">
        {photos.map((photo, index) => (
          <div key={photo.url} className="w-20 space-y-1">
            <img
              src={photo.url}
              alt={index === 0 ? 'Foto principal' : `Foto ${index + 1}`}
              className={`w-20 h-20 rounded-xl object-cover bg-slate-50 border-2 ${index === 0 ? 'border-[#003ec7]' : 'border-[#c3c5d9]/50'}`}
            />
            {index === 0 ? (
              <span className="block text-center text-[10px] font-bold text-[#003ec7]">Principal</span>
            ) : (
              <button type="button" onClick={() => makeMain(index)} disabled={disabled} className="block w-full text-[10px] font-bold text-[#003ec7] hover:underline cursor-pointer disabled:opacity-50">
                Hacer principal
              </button>
            )}
            <button type="button" onClick={() => remove(index)} disabled={disabled} aria-label={`Quitar foto ${index + 1}`} className="block w-full text-[10px] font-bold text-rose-700 hover:underline cursor-pointer disabled:opacity-50">
              Quitar
            </button>
          </div>
        ))}
        {photos.length < MAX_PRODUCT_PHOTOS && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="w-20 h-20 rounded-xl bg-[#fbf8ff] border border-dashed border-[#c3c5d9] flex flex-col items-center justify-center text-[#003ec7] cursor-pointer hover:bg-[#003ec7]/5 disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-2xl">add_photo_alternate</span>
            <span className="text-[10px] font-bold">Agregar</span>
          </button>
        )}
      </div>
      <p className="text-[10px] text-[#737688] mt-1">JPG, PNG o WEBP. Se reducen automáticamente para que carguen rápido.</p>
      <input ref={inputRef} type="file" multiple accept={IMAGE_ACCEPT} onChange={handleSelected} className="hidden" aria-label="Seleccionar fotos del producto" />
    </div>
  );
};
