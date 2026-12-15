'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { auth, isDemoConfig } from '../../lib/firebase/config';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  updateProfile,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import {
  signInWithGoogleTenant,
  syncAuthenticatedUserRecord,
  resolveActiveCompanyId,
  clearTenantMemoryCache,
} from '../../lib/firebase/tenantAuth';
import { apiSlice } from '../../store/apiSlice';
import { clearCart, setSelectedShops, setActiveSellingShopId } from '../../store/posSlice';
import { ShoppingBag, Lock, Mail, User as UserIcon, ArrowRight, ShieldCheck, Building2 } from 'lucide-react';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [verificationNotice, setVerificationNotice] = useState('');
  const [resendingEmail, setResendingEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  const router = useRouter();
  const dispatch = useDispatch();
  const isAuthenticatingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      // Skip auto-redirect while handleGoogleLogin / handleEmailAuth is actively syncing staff invites
      if (isAuthenticatingRef.current) return;

      if (fbUser) {
        const isPasswordUser = fbUser.providerData?.some((p) => p.providerId === 'password');
        if (isPasswordUser && !fbUser.emailVerified) {
          setVerificationNotice(
            `Please verify your email (${fbUser.email}) before continuing. Check your inbox and click the verification link, then sign in again.`
          );
          setCheckingSession(false);
          return;
        }
        try {
          let cid = await resolveActiveCompanyId();
          if (!cid) {
            // Also check pending staffInvites in case user refreshed mid-login
            cid = await syncAuthenticatedUserRecord(fbUser);
          }
          if (cid) {
            router.replace('/dashboard');
            return;
          } else {
            router.replace('/onboarding');
            return;
          }
        } catch (err: any) {
          if (err?.message) setError(err.message);
        }
      }
      setCheckingSession(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleGoogleLogin = async () => {
    setError('');
    if (isDemoConfig) {
      setError('Firebase configuration missing in .env.local.');
      return;
    }
    setGoogleLoading(true);
    isAuthenticatingRef.current = true;
    try {
      dispatch(apiSlice.util.resetApiState());
      dispatch(clearCart());
      dispatch(setSelectedShops([]));
      dispatch(setActiveSellingShopId(''));

      const { hasCompany } = await signInWithGoogleTenant();
      if (hasCompany) {
        router.replace('/dashboard');
      } else {
        router.replace('/onboarding');
      }
    } catch (err: any) {
      isAuthenticatingRef.current = false;
      console.error('Google Sign-In error:', err);
      let msg = err?.message || 'Google Sign-In failed. Please try again.';
      if (err?.code === 'auth/popup-closed-by-user') {
        msg = 'Google Sign-In popup was closed before completing.';
      } else if (err?.code === 'auth/popup-blocked') {
        msg = 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
      } else if (err?.code === 'auth/operation-not-allowed') {
        msg = 'Google Sign-In is not enabled yet in Firebase Console (Authentication → Sign-in method → Enable Google).';
      } else if (err?.code === 'auth/unauthorized-domain') {
        msg = 'This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).';
      }
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setVerificationNotice('');

    if (isDemoConfig) {
      setError('Firebase configuration missing in .env.local.');
      setLoading(false);
      return;
    }

    isAuthenticatingRef.current = true;
    try {
      clearTenantMemoryCache();
      dispatch(apiSlice.util.resetApiState());
      dispatch(clearCart());
      dispatch(setSelectedShops([]));
      dispatch(setActiveSellingShopId(''));

      let cred;
      if (isRegister) {
        cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {}
        isAuthenticatingRef.current = false;
        setVerificationNotice(
          `Verification link sent to ${cred.user.email}. Please check your inbox, verify your email, and then sign in.`
        );
        setIsRegister(false);
        return;
      } else {
        cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        // Refresh token/profile to pick up recent email verification clicks
        try {
          await cred.user.reload();
        } catch {}
        if (!cred.user.emailVerified) {
          isAuthenticatingRef.current = false;
          setVerificationNotice(
            `Your email (${cred.user.email}) is not verified yet. Please click the verification link in your inbox or resend it below.`
          );
          return;
        }
      }

      if (typeof window !== 'undefined') {
        localStorage.removeItem('selectedShops');
        localStorage.removeItem('token');
        localStorage.setItem('user_id', cred.user.uid);
        localStorage.setItem('user_email', cred.user.email || email.trim());
      }

      const companyId = await syncAuthenticatedUserRecord(cred.user);
      if (companyId) {
        router.replace('/dashboard');
      } else {
        router.replace('/onboarding');
      }
    } catch (err: any) {
      isAuthenticatingRef.current = false;
      console.error('Firebase Auth error:', err);
      let msg = err?.message || 'Authentication failed';
      if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found'
      ) {
        msg = 'Invalid email or password. Try signing in with Google or creating a new account.';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in instead.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-sm font-medium">Checking secure session...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-12">
      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xl shadow-border/50 text-card-foreground">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Al-amin POS</h1>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              Private Multi-Showroom Cloud POS Platform
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs font-medium text-destructive">
              {error}
            </div>
          )}

          {verificationNotice && (
            <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-900 space-y-2">
              <p>{verificationNotice}</p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={resendingEmail || !auth.currentUser}
                  onClick={async () => {
                    if (!auth.currentUser) return;
                    setResendingEmail(true);
                    try {
                      await sendEmailVerification(auth.currentUser);
                      setVerificationNotice(
                        `A new verification email has been sent to ${auth.currentUser.email}.`
                      );
                    } catch (e: any) {
                      setError(e?.message || 'Could not resend verification email. Try again in a minute.');
                    } finally {
                      setResendingEmail(false);
                    }
                  }}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                >
                  {resendingEmail ? 'Sending...' : 'Resend Verification Email'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    setVerificationNotice('');
                  }}
                  className="rounded-lg border border-amber-400 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          {/* Primary Google Sign-In CTA */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold text-foreground shadow-sm transition-all hover:bg-muted active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {googleLoading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                <span>Connecting with Google...</span>
              </>
            ) : (
              <>
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              or with email
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {isRegister && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Your Full Name
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground placeholder-muted-foreground transition-all focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    placeholder="e.g. Muhammad Al-amin"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                <input
                  type="email"
                  className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground placeholder-muted-foreground transition-all focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                <input
                  type="password"
                  className="w-full rounded-xl border border-input bg-background pl-10 pr-3.5 py-2.5 text-sm text-foreground placeholder-muted-foreground transition-all focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition-all hover:bg-primary/90 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                'Processing...'
              ) : isRegister ? (
                <>
                  Create Account & Setup Company
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  Sign In with Email
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 border-t border-border pt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
              }}
              className="text-xs font-medium text-primary hover:text-primary/80 hover:underline cursor-pointer"
            >
              {isRegister
                ? 'Already have an account? Sign in here'
                : 'Want to register with email instead? Create Account'}
            </button>
          </div>

          <div className="mt-5 rounded-xl bg-muted/50 px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] text-muted-foreground">
            <Building2 className="h-4 w-4 text-primary shrink-0" />
            <span>Create your own private company workspace. Your showroom data is 100% isolated.</span>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            <span>Encrypted Multi-Tenant Cloud POS</span>
          </div>
        </div>
      </div>
    </div>
  );
}
