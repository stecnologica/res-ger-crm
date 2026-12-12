// Reglas de entrada de los formularios. Los filtros se aplican mientras se escribe;
// las validaciones, al guardar. La base de datos no las exige.

const NOT_NAME_CHARS = /[^\p{L}\p{M} ]/gu;
const NOT_PHONE_CHARS = /[^0-9]/g;
const NOT_PRODUCT_NAME_CHARS = /[^\p{L}\p{M}0-9 ]/gu;

/** Nombre de persona o cliente: letras (con tildes y ñ) y espacios. */
export const filterPersonName = (value: string) => value.replace(NOT_NAME_CHARS, '');

/** Teléfono: solo dígitos. */
export const filterPhone = (value: string) => value.replace(NOT_PHONE_CHARS, '');

/** Nombre de producto: letras, números y espacios. */
export const filterProductName = (value: string) => value.replace(NOT_PRODUCT_NAME_CHARS, '');

export const isValidPersonName = (value: string) =>
  value.trim() !== '' && filterPersonName(value) === value;

/** Vacío es válido: cada formulario decide si el teléfono es obligatorio. */
export const isValidPhone = (value: string) => filterPhone(value) === value;

export const isValidProductName = (value: string) =>
  value.trim() !== '' && filterProductName(value) === value;

export const VALIDATION_MESSAGES = {
  personName: 'El nombre del cliente solo puede tener letras y espacios.',
  phone: 'El teléfono solo puede tener números.',
  productName: 'El nombre del producto solo puede tener letras, números y espacios.',
};
