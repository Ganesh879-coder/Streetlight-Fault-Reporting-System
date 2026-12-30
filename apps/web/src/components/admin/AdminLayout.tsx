import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Bot,
  Map,
  Compass,
  Wrench,
  Users,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type AdminSection =
  | 'overview'
  | 'complaints'
  | 'ai-verification'
  | 'map'
  | 'streetlights'
  | 'maintenance'
  | 'residents'
  | 'analytics'
  | 'audit-logs'
  | 'settings';

interface AdminLayoutProps {
  currentSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentSection,
  onSelectSection,
  searchQuery = '',
  onSearchQueryChange,
  children,
}) => {
  const { user, logout } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const menuItems = [
    { id: 'overview' as AdminSection, label: 'Overview', icon: LayoutDashboard },
    { id: 'complaints' as AdminSection, label: 'Complaints', icon: FileText },
    { id: 'ai-verification' as AdminSection, label: 'AI Verification', icon: Bot },
    { id: 'map' as AdminSection, label: 'Citywide Map', icon: Map },
    { id: 'streetlights' as AdminSection, label: 'Streetlight Inventory', icon: Compass },
    { id: 'maintenance' as AdminSection, label: 'Maintenance Work Orders', icon: Wrench },
    { id: 'residents' as AdminSection, label: 'Resident Management', icon: Users },
    { id: 'analytics' as AdminSection, label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'audit-logs' as AdminSection, label: 'Security & Audit Logs', icon: ShieldCheck },
    { id: 'settings' as AdminSection, label: 'Municipal Settings', icon: Settings },
  ];

  return (
    <div className="sc-admin-portal">
      {/* Sidebar for Desktop */}
      <aside className={`sc-admin-sidebar ${isCollapsed ? 'is-collapsed' : ''}`}>
        <div className="sc-admin-sidebar-header">
          {!isCollapsed && (
            <div className="flex items-center gap-2">
              <div className="sc-admin-brand-mark">
                SC
              </div>
              <div className="leading-tight">
                <span className="font-bold text-sm tracking-tight text-white block">Streetlight Care</span>
                <span className="text-[10px] text-sky-400 font-medium uppercase tracking-wider block">Admin Console</span>
              </div>
            </div>
          )}
          {isCollapsed && (
            <div className="sc-admin-brand-mark mx-auto">
              SC
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="sc-admin-collapse-btn"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav className="sc-admin-nav-list" aria-label="Admin Navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentSection === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => onSelectSection(item.id)}
                className={`sc-admin-nav-btn ${isActive ? 'active' : ''}`}
                title={isCollapsed ? item.label : undefined}
              >
                <Icon size={18} className="shrink-0" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sc-admin-sidebar-footer">
          {!isCollapsed ? (
            <div className="flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="text-xs font-semibold text-white truncate">{user?.fullName || 'Administrator'}</p>
                <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 transition-colors"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => logout()}
              className="w-full flex justify-center p-2 rounded-lg text-rose-400 hover:bg-rose-950/40"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={18} />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="sc-admin-mobile-bar">
        <div className="flex items-center gap-2">
          <div className="sc-admin-brand-mark">
            SC
          </div>
          <div>
            <span className="font-bold text-sm text-white block">Streetlight Care</span>
            <span className="text-[10px] text-sky-400 uppercase tracking-wider block">Admin Console</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="sc-admin-mobile-toggle"
          aria-label={isMobileMenuOpen ? 'Close admin menu' : 'Open admin menu'}
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {isMobileMenuOpen && (
        <div className="sc-admin-mobile-drawer">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentSection === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  onSelectSection(item.id);
                  setIsMobileMenuOpen(false);
                }}
                className={`sc-admin-nav-btn ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content Area */}
      <div className="sc-admin-content-wrap">
        <header className="sc-admin-topbar">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-semibold text-sky-400 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200 uppercase tracking-wide">
              Belagavi Civic Study Area
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">
              Streetlight Monitoring & Maintenance Console
            </span>
          </div>

          <div className="flex items-center gap-3">
            {onSearchQueryChange && (
              <div className="relative hidden lg:block">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    onSearchQueryChange(e.target.value);
                    if (currentSection !== 'complaints' && e.target.value.trim()) {
                      onSelectSection('complaints');
                    }
                  }}
                  placeholder="Search complaints..."
                  className="pl-9 pr-4 py-1.5 text-xs bg-slate-900 rounded-lg border border-slate-700 focus:border-sky-500 focus:outline-none w-64 transition-all"
                />
              </div>
            )}

            <div className="flex items-center gap-2 border-l border-slate-700 pl-3">
              <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 text-sky-400 flex items-center justify-center font-bold text-xs uppercase">
                {user?.fullName?.charAt(0) || 'A'}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-white leading-tight">{user?.fullName || 'Administrator'}</p>
                <p className="text-[10px] text-slate-400">Administrator</p>
              </div>
            </div>
          </div>
        </header>

        <main className="sc-admin-main">
          {children}
        </main>
      </div>
    </div>
  );
};
