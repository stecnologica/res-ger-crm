import React from 'react';
import { History, LayoutDashboard, LucideIcon, Package, ShoppingCart, Users } from 'lucide-react';
import { Screen } from '../types';

// Menú inferior para celular y tablet. En computador (lg) el menú es el Sidebar.

interface NavButtonProps {
  label: string;
  icon: LucideIcon;
  active: boolean;
  onClick: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ label, icon: Icon, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={`h-16 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
      active ? 'bg-brand-primary text-white' : 'text-white/60 hover:text-white hover:bg-white/5'
    }`}
  >
    <Icon className="w-5 h-5" />
    <span className="text-[10px] font-bold leading-none">{label}</span>
  </button>
);

const ITEMS: { label: string; icon: LucideIcon; screen: Screen }[] = [
  { label: 'Dash', icon: LayoutDashboard, screen: 'Dashboard' },
  { label: 'Clientes', icon: Users, screen: 'Clients' },
  { label: 'Productos', icon: Package, screen: 'Products' },
  { label: 'Historial', icon: History, screen: 'SalesHistory' },
  { label: 'POS', icon: ShoppingCart, screen: 'NewSale' },
];

interface BottomNavProps {
  currentScreen: Screen;
  onNavigate: (screen: Screen) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => (
  <nav
    aria-label="Navegación principal"
    className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 bg-brand-navy border-t border-white/10 pb-[env(safe-area-inset-bottom)]"
  >
    {ITEMS.map(({ screen, ...item }) => (
      <NavButton key={screen} {...item} active={currentScreen === screen || (screen === 'Products' && (currentScreen === 'BulkUpload' || currentScreen === 'Catalog'))} onClick={() => onNavigate(screen)} />
    ))}
  </nav>
);
