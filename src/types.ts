import { LucideIcon } from 'lucide-react';

export type Screen = 'Dashboard' | 'Clients' | 'Products' | 'NewSale' | 'SalesHistory' | 'CreateClient' | 'CreateProduct' | 'EditProduct' | 'Settings' | 'UserManagement' | 'BulkUpload' | 'Catalog';

export interface NavItem {
  label: string;
  icon: LucideIcon;
  screen: Screen;
}

export interface Company {
  id: string;
  nombre: string;
  /** Sector comercial; vacío en empresas creadas antes de guardarlo */
  sector?: string | null;
  owner_id: string;
  created_at: string;
}

export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string;
  role: 'admin' | 'employee';
  created_at: string;
  company?: Company;
}

export interface Client {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  direccion: string;
  created_at: string;
  user_id: string;
  company_id: string;
}

export interface Product {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  costo: number;
  stock: number;
  stock_minimo: number;
  categoria?: string;
  imagen_url?: string;
  /** El producto forma parte del catálogo público (solo sale si además tiene stock y se publica). */
  en_catalogo?: boolean;
  /** Fotos adicionales (máximo 4); la principal es `imagen_url`. */
  imagenes_extra?: string[];
  created_at: string;
  user_id: string;
  company_id: string;
}

export interface Sale {
  id: string;
  cliente_id: string;
  total: number;
  descuento?: number;
  metodo_pago?: 'efectivo' | 'tarjeta' | 'transferencia';
  created_at: string;
  user_id: string;
  company_id: string;
  clientes?: {
    nombre: string;
    email: string;
  };
}

export interface SaleItem {
  id: string;
  venta_id: string;
  producto_id: string;
  cantidad: number;
  precio_unitario: number;
  productos?: {
    nombre: string;
  };
}
