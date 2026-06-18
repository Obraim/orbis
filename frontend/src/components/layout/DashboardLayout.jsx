import { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Package, FileText, CreditCard,
  Router, Wifi, BarChart2, Settings, Bell, LogOut,
  Menu, X, ChevronDown,
} from 'lucide-react';
import { useAuthStore } from '../../store/auth.store.js';
import { authService } from '../../services/api.js';
import toast from 'react-hot-toast';

const NAV = [
  { to: '/dashboard',     icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/subscribers',   icon: Users,            label: 'Subscribers' },
  { to: '/packages',      icon: Package,          label: 'Packages' },
  { to: '/invoices',      icon: FileText,         label: 'Invoices' },
  { to: '/payments',      icon: CreditCard,       label: 'Payments' },
  { to: '/mikrotik',      icon: Router,           label: 'MikroTik' },
  { to: '/hotspot',       icon: Wifi,             label: 'Hotspot' },
  { to: '/reports',       icon: BarChart2,        label: 'Reports' },
  { to: '/notifications', icon: Bell,             label: 'Notifications' },
  { to: '/settings',      icon: Settings,         label: 'Settings' },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, tenant, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await authService.logout().catch(() => {});
    logout();
    navigate('/login');
    toast.success('Logged out');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-orbis-900">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-orbis-800">
        <div className="w-8 h-8 flex-shrink-0">
          <svg viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="9" fill="#3C3489"/>
            <ellipse cx="18" cy="18" rx="11" ry="4.5" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
            <ellipse cx="18" cy="18" rx="4.5" ry="11" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
            <circle cx="18" cy="18" r="8" stroke="#EF9F27" strokeWidth="0.8" fill="none" strokeDasharray="2 2"/>
            <circle cx="18" cy="18" r="2" fill="#EF9F27"/>
            <circle cx="26" cy="18" r="1.8" fill="#EEEDFE"/>
          </svg>
        </div>
        <div>
          <div className="text-orbis-50 font-semibold text-base tracking-widest">ORBIS</div>
          <div className="text-orbis-400 text-xs truncate max-w-[140px]">{tenant?.name}</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {NAV.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-orbis-600 text-white'
                  : 'text-orbis-300 hover:bg-orbis-800 hover:text-white'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User */}
      <div className="px-3 py-4 border-t border-orbis-800">
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg">
          <div className="w-8 h-8 rounded-full bg-orbis-600 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
            {user?.name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-orbis-100 text-sm font-medium truncate">{user?.name}</div>
            <div className="text-orbis-400 text-xs truncate">{user?.role}</div>
          </div>
          <button onClick={handleLogout} className="text-orbis-400 hover:text-white transition-colors" title="Logout">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex flex-col w-56 flex-shrink-0">
        <SidebarContent />
      </div>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-56 z-50">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-gray-200 px-4 lg:px-6 h-14 flex items-center justify-between flex-shrink-0">
          <button
            className="lg:hidden text-gray-500 hover:text-gray-900"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-3">
            <NavLink to="/notifications" className="text-gray-400 hover:text-gray-700">
              <Bell size={18} />
            </NavLink>
            <div className="h-6 w-px bg-gray-200" />
            <div className="text-sm text-gray-600 font-medium">{user?.name}</div>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
