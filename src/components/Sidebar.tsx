'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../store';
import {
  Home,
  ShoppingCart,
  Package,
  Users,
  FileText,
  Settings,
  LogOut,
  Receipt,
  Wallet,
  ClipboardList,
  DollarSign,
  Files,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { openWhatsNewDialog } from './WhatsNewModal';
import toast from 'react-hot-toast';
import { getImageUrl } from '../lib/utils';
import {
  useGetAuthProfileQuery,
  useGetShopsQuery,
  useGetCompanyQuery,
  apiSlice,
} from '../store/apiSlice';
import {
  clearCart,
  setSelectedShops as setReduxSelectedShops,
  setActiveSellingShopId,
} from '../store/posSlice';
import { signOutTenant } from '../lib/firebase/tenantAuth';
import { clearAllCompanyReadCache } from '../lib/firebase/readCache';
import { canPerform, isOwnerOrAdmin } from '../lib/permissions';

const navItems = [
  { name: 'Dashboard', href: '/dashboard', icon: Home },
  { name: 'POS', href: '/pos', icon: ShoppingCart },
  { name: 'Sales Orders', href: '/sales', icon: ClipboardList },
  { name: 'Customer Dues', href: '/dues', icon: Wallet },
  { name: 'Invoices', href: '/invoices', icon: Files },
  { name: 'Inventory', href: '/inventory', icon: Package },
  { name: 'Purchases', href: '/purchases', icon: Receipt },
  { name: 'Customers', href: '/customers', icon: Users },
  { name: 'Users Management', href: '/users', icon: ClipboardList },
  { name: 'Expenses', href: '/expenses', icon: DollarSign },
  { name: 'Reports', href: '/reports', icon: FileText },
  { name: 'Settings', href: '/settings', icon: Settings },
];

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useDispatch();

  const { data: profile, isLoading, isError } = useGetAuthProfileQuery({});
  const { data: company } = useGetCompanyQuery({});
  const { data: shops } = useGetShopsQuery({});
  const reduxSelectedShops = useSelector((state: RootState) => state.pos.selectedShops);

  const [selectedShops, setSelectedShops] = useState<string[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';

  useEffect(() => {
    const saved = localStorage.getItem('selectedShops');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const normalized = parsed.map(String);
          setSelectedShops(normalized);
          dispatch(setReduxSelectedShops(normalized));
          return;
        }
      } catch {}
    }
    setSelectedShops([]);
    dispatch(setReduxSelectedShops([]));
  }, [dispatch, company?.id]);

  // Sanitize BOTH local & Redux selectedShops against live company shops so stale shop IDs from another company NEVER hide data
  useEffect(() => {
    if (!Array.isArray(shops) || shops.length === 0) return;
    const validIds = new Set(shops.map((s: any) => String(s.id)));
    const source = reduxSelectedShops.length > 0 ? reduxSelectedShops : selectedShops;
    if (source.length === 0) return;
    const cleaned = source.filter((id) => validIds.has(String(id)));
    if (cleaned.length !== source.length || cleaned.length !== selectedShops.length) {
      setSelectedShops(cleaned);
      dispatch(setReduxSelectedShops(cleaned));
      if (typeof window !== 'undefined') {
        if (cleaned.length > 0) {
          localStorage.setItem('selectedShops', JSON.stringify(cleaned));
        } else {
          localStorage.removeItem('selectedShops');
        }
      }
    }
  }, [shops, selectedShops, reduxSelectedShops, dispatch]);

  useEffect(() => {
    if (company?.name && typeof window !== 'undefined') {
      localStorage.setItem('company_name', company.name);
    }
  }, [company?.name]);

  const handleLogout = async () => {
    dispatch(apiSlice.util.resetApiState());
    dispatch(clearCart());
    dispatch(setReduxSelectedShops([]));
    dispatch(setActiveSellingShopId(''));
    await signOutTenant();
    router.replace('/login');
  };

  const handleManualSync = () => {
    if (isSyncing) return;
    setIsSyncing(true);
    clearAllCompanyReadCache();
    dispatch(apiSlice.util.resetApiState());
    toast.success('Synced latest data from cloud!');
    setTimeout(() => setIsSyncing(false), 800);
  };

  useEffect(() => {
    if (isError) {
      handleLogout();
    }
  }, [isError]);

  const handleShopToggle = (shopId: string) => {
    let newSelected = [...selectedShops];
    if (newSelected.includes(shopId)) {
      newSelected = newSelected.filter((id) => id !== shopId);
    } else {
      newSelected.push(shopId);
    }
    setSelectedShops(newSelected);
    localStorage.setItem('selectedShops', JSON.stringify(newSelected));
  };

  const handleApplyShops = () => {
    localStorage.setItem('selectedShops', JSON.stringify(selectedShops));
    dispatch(setReduxSelectedShops(selectedShops));
    setDropdownOpen(false);
    const label =
      selectedShops.length === 0 || (shops && selectedShops.length >= shops.length)
        ? 'All Showrooms'
        : `${selectedShops.length} Showroom(s)`;
    toast.success(`Active filter applied: ${label}`);
  };

  const roleName = typeof profile?.role === 'object' ? profile?.role?.name : profile?.role;
  const isAdmin = isOwnerOrAdmin(profile);

  const checkAccess = (itemName: string) => {
    if (isLoading || !profile) return false;
    return canPerform(profile, itemName, 'view');
  };

  const brandName = company?.name || profile?.companyName || 'Al-amin POS';
  const brandLogo = company?.logo ? getImageUrl(company.logo) : '/images/logo.png';

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="no-print fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col bg-card border-r border-border shadow-sm transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-center border-b border-border gap-3 px-4">
          <img
            src={brandLogo}
            alt={brandName}
            className="h-8 w-8 rounded object-contain shrink-0"
          />
          <span className="font-bold text-lg text-primary tracking-tight truncate" title={brandName}>
            {brandName}
          </span>
        </div>

        {isAdmin && (
          <div className="p-4 border-b border-border relative shrink-0">
            <button
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="w-full text-left bg-muted px-3 py-2 rounded-md text-sm font-medium flex justify-between items-center cursor-pointer"
            >
              <span>Select Shops ({selectedShops.length || 'All'})</span>
              <span className="text-xs">▼</span>
            </button>

            {dropdownOpen && (
              <div className="absolute top-14 left-4 right-4 bg-card border border-border rounded-md shadow-lg z-50 max-h-60 overflow-y-auto">
                <div className="p-2 space-y-1">
                  {shops?.map((shop: any) => (
                    <label
                      key={shop.id}
                      className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded cursor-pointer text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={selectedShops.includes(String(shop.id))}
                        onChange={() => handleShopToggle(String(shop.id))}
                        className="rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <span className="truncate">{shop.name}</span>
                    </label>
                  ))}
                  {(!shops || shops.length === 0) && (
                    <p className="px-2 py-1.5 text-xs text-muted-foreground">No showrooms yet</p>
                  )}
                </div>
                <div className="p-2 border-t border-border">
                  <button
                    type="button"
                    onClick={handleApplyShops}
                    className="w-full bg-primary text-primary-foreground text-xs py-1.5 rounded cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {profile && (
          <div className="p-4 border-b border-border text-center shrink-0">
            <Link
              href={`/users/view?id=${profile.id}`}
              scroll={false}
              className="flex flex-col items-center group block"
            >
              <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center overflow-hidden mb-2 border-2 border-transparent group-hover:border-primary transition-colors">
                {profile.profilePicture ? (
                  <img
                    src={
                      profile.profilePicture.startsWith('http')
                        ? profile.profilePicture
                        : getImageUrl(profile.profilePicture)
                    }
                    alt={profile.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Users className="w-7 h-7 text-muted-foreground" />
                )}
              </div>
              <p className="font-semibold text-sm group-hover:text-primary transition-colors truncate max-w-full">
                {profile.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {profile.isOwner ? 'Company Owner' : roleName || 'Staff'}
              </p>
            </Link>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-3">
          <ul className="space-y-1.5 px-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                cleanPath === item.href || cleanPath.startsWith(`${item.href}/`);
              if (!checkAccess(item.name)) return null;

              return (
                <li key={item.name}>
                  <Link
                    href={item.href}
                    scroll={false}
                    onClick={onClose}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <Icon size={18} className="shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border p-3 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose?.();
              openWhatsNewDialog();
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
          >
            <Sparkles size={16} className="text-amber-600 shrink-0" />
            <span>What&apos;s New</span>
          </button>
          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <RefreshCw size={16} className={isSyncing ? 'animate-spin text-primary' : ''} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Cloud Data'}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
