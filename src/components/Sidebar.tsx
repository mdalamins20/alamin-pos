'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Home, ShoppingCart, Package, Users, FileText, Settings, LogOut, Receipt, Wallet, ClipboardList, DollarSign, Files } from 'lucide-react';
import { getImageUrl } from '../lib/utils';
import { useGetAuthProfileQuery, useGetShopsQuery } from '../store/apiSlice';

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
  const { data: profile, isLoading, isError } = useGetAuthProfileQuery({});
  const { data: shops } = useGetShopsQuery({});
  
  const [selectedShops, setSelectedShops] = useState<number[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('selectedShops');
    if (saved) {
      try {
        setSelectedShops(JSON.parse(saved));
      } catch(e) {}
    }
  }, []);

  useEffect(() => {
    if (isError) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
  }, [isError]);

  const handleShopToggle = (shopId: number) => {
    let newSelected = [...selectedShops];
    if (newSelected.includes(shopId)) {
      newSelected = newSelected.filter(id => id !== shopId);
    } else {
      newSelected.push(shopId);
    }
    
    // If empty, default to primary shop if we want, or just empty
    setSelectedShops(newSelected);
    localStorage.setItem('selectedShops', JSON.stringify(newSelected));
  };

  const handleApplyShops = () => {
    window.location.reload();
  };

  const roleName = typeof profile?.role === 'object' ? profile?.role?.name : profile?.role;
  const isAdmin = true; // Granted Administrator access as requested

  // Admin gets access to all POS features unconditionally
  const checkAccess = (itemName: string) => {
    if (isLoading) return true;
    if (isAdmin) return true;
    if (!profile?.permissions) return true;
    try {
      const perms = typeof profile.permissions === 'string' ? JSON.parse(profile.permissions) : profile.permissions;
      const itemPerms = perms[itemName];
      return itemPerms ? itemPerms.view !== false : true;
    } catch {
      return true;
    }
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}
      
      <div className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 flex-col bg-card border-r border-border shadow-sm transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
      <div className="flex h-16 items-center justify-center border-b border-border gap-3">
        <img src="/images/logo.png" alt="Logo" className="h-8 w-auto object-contain" />
        <span className="font-bold text-xl text-primary tracking-tight">Al-amin POS</span>
      </div>
      
      {isAdmin && (
        <div className="p-4 border-b border-border relative">
          <button 
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="w-full text-left bg-muted px-3 py-2 rounded-md text-sm font-medium flex justify-between items-center"
          >
            <span>Select Shops ({selectedShops.length || 'All'})</span>
            <span className="text-xs">▼</span>
          </button>
          
          {dropdownOpen && (
            <div className="absolute top-14 left-4 right-4 bg-card border border-border rounded-md shadow-lg z-50 max-h-60 overflow-y-auto">
              <div className="p-2 space-y-1">
                {shops?.map((shop: any) => (
                  <label key={shop.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded cursor-pointer text-sm">
                    <input 
                      type="checkbox" 
                      checked={selectedShops.includes(shop.id)}
                      onChange={() => handleShopToggle(shop.id)}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <span className="truncate">{shop.name}</span>
                  </label>
                ))}
              </div>
              <div className="p-2 border-t border-border">
                <button 
                  onClick={handleApplyShops}
                  className="w-full bg-primary text-primary-foreground text-xs py-1.5 rounded"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {profile && (
        <div className="p-4 border-b border-border text-center">
          <Link href={`/users/${profile.id}`} className="flex flex-col items-center group block">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center overflow-hidden mb-2 border-2 border-transparent group-hover:border-primary transition-colors">
              {profile.profilePicture ? (
                <img src={getImageUrl(profile.profilePicture)} alt={profile.name} className="w-full h-full object-cover" />
              ) : (
                <Users className="w-8 h-8 text-muted-foreground" />
              )}
            </div>
            <p className="font-semibold text-sm group-hover:text-primary transition-colors">{profile.name}</p>
            <p className="text-xs text-muted-foreground">{roleName || 'Administrator'}</p>
          </Link>
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-2 px-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            if (!checkAccess(item.name)) return null;

            return (
              <li key={item.name}>
                <Link
                  href={item.href}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 transition-colors ${
                    isActive ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'
                  }`}
                >
                  <Icon size={20} />
                  <span>{item.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="border-t border-border p-4">
        <button
          onClick={() => {
            localStorage.removeItem('token');
            window.location.href = '/login';
          }}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-destructive hover:bg-destructive/10 transition-colors"
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </div>
      </div>
    </>
  );
}
