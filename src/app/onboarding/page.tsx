'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { auth } from '../../lib/firebase/config';
import {
  resolveActiveCompanyId,
  syncAuthenticatedUserRecord,
  createCompanyWorkspace,
  signOutTenant,
} from '../../lib/firebase/tenantAuth';
import { apiSlice } from '../../store/apiSlice';
import { clearCart, setSelectedShops, setActiveSellingShopId } from '../../store/posSlice';
import { fileToBase64 } from '../../lib/utils';
import { Building2, Store, Phone, MapPin, ShieldCheck, LogOut, ArrowRight, Upload } from 'lucide-react';
import toast from 'react-hot-toast';

export default function OnboardingPage() {
  const router = useRouter();
  const dispatch = useDispatch();

  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [showroomName, setShowroomName] = useState('');
  const [customShowroomTouched, setCustomShowroomTouched] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [logo, setLogo] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace('/login');
        return;
      }
      setFbUser(user);

      // If this user already belongs to a company OR has a pending staff invite, send directly to dashboard
      let existingCompanyId = await resolveActiveCompanyId(true);
      if (!existingCompanyId) {
        existingCompanyId = await syncAuthenticatedUserRecord(user);
      }
      if (existingCompanyId) {
        router.replace('/dashboard');
        return;
      }
      setChecking(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleCompanyNameChange = (val: string) => {
    setCompanyName(val);
    if (!customShowroomTouched) {
      setShowroomName(val);
    }
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024 * 2) {
      toast.error('Please upload an image smaller than 2MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setLogo(base64);
    } catch {
      toast.error('Failed to process logo image.');
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      toast.error('Please enter your Company / Business name.');
      return;
    }
    if (!phone.trim()) {
      toast.error('Please enter your Showroom phone number.');
      return;
    }

    setSubmitting(true);
    try {
      await createCompanyWorkspace({
        companyName: companyName.trim(),
        showroomName: showroomName.trim() || companyName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        logo,
      });

      dispatch(apiSlice.util.resetApiState());
      dispatch(clearCart());
      dispatch(setSelectedShops([]));
      dispatch(setActiveSellingShopId(''));
      toast.success('Your private company & showroom workspace is ready!');
      router.replace('/dashboard');
    } catch (err: any) {
      console.error('Company creation failed:', err);
      toast.error(err?.message || 'Failed to create company workspace. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    dispatch(apiSlice.util.resetApiState());
    dispatch(clearCart());
    dispatch(setSelectedShops([]));
    dispatch(setActiveSellingShopId(''));
    await signOutTenant();
    router.replace('/login');
  };

  if (checking) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-sm font-medium">Preparing your workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xl shadow-border/50 text-card-foreground">
          {/* Header with signed-in Google account badge */}
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-5">
            <div className="flex items-center gap-3">
              {fbUser?.photoURL ? (
                <img
                  src={fbUser.photoURL}
                  alt={fbUser.displayName || 'User'}
                  className="h-12 w-12 rounded-full border-2 border-primary/20 object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-lg">
                  {(fbUser?.displayName || fbUser?.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground truncate">
                  {fbUser?.displayName || 'Welcome!'}
                </p>
                <p className="text-xs text-muted-foreground truncate">{fbUser?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Switch Account
            </button>
          </div>

          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary mb-2">
              <Building2 className="h-3.5 w-3.5" />
              Step 1 of 1 — Private Workspace Setup
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Create Your Company & Showroom
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Set up your business details below. Your invoices, stock, sales, and customer records will be strictly private to your company.
            </p>
          </div>

          <form onSubmit={handleCreateWorkspace} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Company / Business Name *
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => handleCompanyNameChange(e.target.value)}
                    placeholder="e.g. Rahman Furniture"
                    className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Main Showroom Name *
                </label>
                <div className="relative">
                  <Store className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    required
                    value={showroomName}
                    onChange={(e) => {
                      setCustomShowroomTouched(true);
                      setShowroomName(e.target.value);
                    }}
                    placeholder="e.g. Main Branch"
                    className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Showroom Phone *
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 017XXXXXXXX"
                    className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Showroom Address
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Dhaka, Bangladesh"
                    className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Company / Showroom Logo (Optional)
              </label>
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-2.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors">
                  <Upload className="h-4 w-4 text-primary" />
                  <span>{logo ? 'Change Logo' : 'Upload Logo Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoChange}
                    className="hidden"
                  />
                </label>
                {logo && (
                  <div className="flex items-center gap-2">
                    <img
                      src={logo}
                      alt="Logo Preview"
                      className="h-12 w-12 rounded-lg border border-border object-contain bg-white p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setLogo('')}
                      className="text-xs font-medium text-destructive hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 flex items-start gap-2.5 text-xs text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <p>
                <strong>100% Data Privacy:</strong> Only you and staff members you explicitly invite can access this company&apos;s data. Other business owners cannot see your records.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-md transition-all hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                  <span>Creating Private Workspace...</span>
                </>
              ) : (
                <>
                  <span>Launch My Showroom POS</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
