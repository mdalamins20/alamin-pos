import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, firebaseConfig } from './config';
import { clearAllCompanyReadCache } from './readCache';

export interface ActiveTenantSession {
  uid: string;
  email: string;
  name: string;
  photoURL: string;
  companyId: string | null;
  companyName: string | null;
  isOwner: boolean;
  role: { id: number; name: string };
}

let cachedTenantUid: string | null = null;
let cachedCompanyId: string | null = null;
let cachedCompanyName: string | null = null;

export const clearTenantMemoryCache = () => {
  cachedTenantUid = null;
  cachedCompanyId = null;
  cachedCompanyName = null;
  clearAllCompanyReadCache();
};

export const getCachedCompanyIdSync = (uid?: string | null): string | null => {
  if (!uid) return null;
  if (cachedTenantUid === uid && cachedCompanyId) {
    return cachedCompanyId;
  }
  return null;
};

export const setTenantMemoryCache = (uid: string, companyId: string | null, companyName?: string | null) => {
  cachedTenantUid = uid;
  cachedCompanyId = companyId;
  if (companyName !== undefined) {
    cachedCompanyName = companyName;
  }
  if (typeof window !== 'undefined') {
    if (companyId) {
      localStorage.setItem('company_id', companyId);
    } else {
      localStorage.removeItem('company_id');
    }
    if (companyName) {
      localStorage.setItem('company_name', companyName);
    }
  }
};

/**
 * Waits for Firebase Auth to finish hydrating its current user state.
 */
export const waitForAuthUser = (): Promise<FirebaseUser | null> => {
  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser);
  }
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
};

/**
 * Resolves the authenticated user's isolated companyId.
 * Returns null if the user is not signed in or hasn't completed company onboarding yet.
 */
export const resolveActiveCompanyId = async (forceRefresh = false): Promise<string | null> => {
  const user = await waitForAuthUser();
  if (!user) {
    clearTenantMemoryCache();
    return null;
  }

  if (!forceRefresh && cachedTenantUid === user.uid && cachedCompanyId) {
    return cachedCompanyId;
  }

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const data = userSnap.data();
      // C1: Immediately lock out disabled/removed staff accounts
      if (data.status === 'disabled') {
        await signOutTenant();
        return null;
      }
      const cid = data.companyId ? String(data.companyId) : null;
      const cname = data.companyName ? String(data.companyName) : null;
      setTenantMemoryCache(user.uid, cid, cname);
      return cid;
    }
  } catch (e) {
    console.error('Error resolving active companyId:', e);
  }

  return null;
};

/**
 * Requires an authenticated user with an active companyId.
 */
export const requireActiveCompanyId = async (): Promise<string> => {
  const companyId = await resolveActiveCompanyId();
  if (!companyId) {
    throw new Error('NO_COMPANY_ASSIGNED');
  }
  return companyId;
};

/**
 * Signs in using Google Auth Popup and checks if the user already has a company
 * or a pending staff invite from an existing company owner.
 */
export const signInWithGoogleTenant = async (): Promise<{
  user: FirebaseUser;
  hasCompany: boolean;
  companyId: string | null;
}> => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const cred = await signInWithPopup(auth, provider);
  const fbUser = cred.user;

  clearTenantMemoryCache();
  if (typeof window !== 'undefined') {
    localStorage.removeItem('selectedShops');
    localStorage.removeItem('token');
    localStorage.setItem('user_id', fbUser.uid);
    localStorage.setItem('user_email', fbUser.email || '');
  }

  const companyId = await syncAuthenticatedUserRecord(fbUser);
  return {
    user: fbUser,
    hasCompany: Boolean(companyId),
    companyId,
  };
};

/**
 * Syncs a newly signed-in user (Google or Email/Password) with Firestore:
 * - If users/{uid} exists with a companyId, caches and returns it.
 * - Else checks staffInvites/{emailLower} so invited staff automatically join their owner's company.
 * - Else creates a minimal profile without companyId so user is routed to /onboarding.
 */
export const syncAuthenticatedUserRecord = async (fbUser: FirebaseUser): Promise<string | null> => {
  const userRef = doc(db, 'users', fbUser.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists()) {
    const data = userSnap.data();
    // C1: Immediately revoke disabled/removed staff accounts
    if (data.status === 'disabled') {
      await signOutTenant();
      throw new Error('Your staff account has been disabled by the Company Owner.');
    }
    // Keep Google avatar synced if user doesn't have a custom profile picture
    if (fbUser.photoURL && !data.profilePicture) {
      try {
        await setDoc(userRef, { profilePicture: fbUser.photoURL }, { merge: true });
      } catch {}
    }
    if (data.companyId) {
      setTenantMemoryCache(fbUser.uid, String(data.companyId), data.companyName || null);
      return String(data.companyId);
    }
  }

  // H4: Only allow claiming staffInvites when the user's email is verified
  const emailLower = (fbUser.email || '').trim().toLowerCase();
  if (emailLower && fbUser.emailVerified) {
    try {
      const inviteRef = doc(db, 'staffInvites', emailLower);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const inv = inviteSnap.data();
        if (inv.companyId) {
          const staffProfile = {
            id: fbUser.uid,
            name: inv.name || fbUser.displayName || emailLower.split('@')[0],
            email: fbUser.email || emailLower,
            profilePicture: fbUser.photoURL || inv.profilePicture || '',
            companyId: String(inv.companyId),
            companyName: inv.companyName || '',
            isOwner: false,
            roleId: Number(inv.roleId) || 3,
            role: typeof inv.role === 'object' ? inv.role : { id: Number(inv.roleId) || 3, name: inv.role || 'CASHIER' },
            shopId: inv.shopId ? String(inv.shopId) : '',
            permissions: inv.permissions || {},
            salesTarget: Number(inv.salesTarget) || 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          await setDoc(userRef, staffProfile, { merge: true });

          // Also mirror in company's staff subcollection using UID
          try {
            await setDoc(
              doc(db, 'companies', String(inv.companyId), 'staff', fbUser.uid),
              staffProfile,
              { merge: true }
            );
            // Remove temporary placeholder staff doc if one was created before login
            if (inv.placeholderStaffId && inv.placeholderStaffId !== fbUser.uid) {
              await deleteDoc(doc(db, 'companies', String(inv.companyId), 'staff', String(inv.placeholderStaffId)));
            }
            await deleteDoc(inviteRef);
          } catch (mirrorErr) {
            console.warn('Staff invite cleanup warning:', mirrorErr);
          }

          setTenantMemoryCache(fbUser.uid, String(inv.companyId), inv.companyName || null);
          return String(inv.companyId);
        }
      }
    } catch (invErr) {
      console.warn('No staff invite found or readable:', invErr);
    }
  }

  // No company yet -> ensure base user record exists and route to onboarding
  if (!userSnap.exists()) {
    await setDoc(userRef, {
      id: fbUser.uid,
      name: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
      email: fbUser.email || '',
      profilePicture: fbUser.photoURL || '',
      companyId: null,
      companyName: null,
      isOwner: false,
      roleId: 1,
      role: { id: 1, name: 'Admin' },
      createdAt: serverTimestamp(),
    });
  }

  setTenantMemoryCache(fbUser.uid, null, null);
  return null;
};

/**
 * Creates a completely isolated company workspace, primary showroom, default payment methods,
 * and binds the logged-in user as the Company Owner/Admin.
 */
export const createCompanyWorkspace = async (params: {
  companyName: string;
  showroomName: string;
  phone: string;
  address: string;
  logo?: string;
}): Promise<{ companyId: string; shopId: string }> => {
  const user = await waitForAuthUser();
  if (!user) {
    throw new Error('You must be signed in to create a company.');
  }

  const companyName = params.companyName.trim();
  const showroomName = params.showroomName.trim() || companyName;
  const phone = params.phone.trim();
  const address = params.address.trim();
  const logo = params.logo || '';

  // Deterministic, collision-free company ID tied to a new Firestore doc
  const companyRef = doc(collection(db, 'companies'));
  const companyId = companyRef.id;

  // 1. Create the company document (ownerId = current user's UID)
  await setDoc(companyRef, {
    id: companyId,
    name: companyName,
    ownerId: user.uid,
    ownerName: user.displayName || user.email?.split('@')[0] || 'Owner',
    ownerEmail: user.email || '',
    phone,
    address,
    logo,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2. Bind the user's profile doc to this company as Owner & Admin
  const ownerProfile = {
    id: user.uid,
    name: user.displayName || user.email?.split('@')[0] || companyName,
    email: user.email || '',
    profilePicture: user.photoURL || '',
    companyId,
    companyName,
    isOwner: true,
    roleId: 1,
    role: { id: 1, name: 'Admin' },
    salesTarget: 0,
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'users', user.uid), ownerProfile, { merge: true });

  // 3. Mirror owner inside companies/{companyId}/staff/{uid} so Users Management lists them cleanly
  await setDoc(doc(db, 'companies', companyId, 'staff', user.uid), ownerProfile, { merge: true });

  // 4. Create the primary showroom under companies/{companyId}/shops
  const shopRef = await addDoc(collection(db, 'companies', companyId, 'shops'), {
    companyId,
    name: showroomName,
    address,
    phone,
    phone2: '',
    email: user.email || '',
    logo,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 5. Initialize default general settings for this company
  await setDoc(doc(db, 'companies', companyId, 'settings', 'general'), {
    appName: companyName,
    currency: '৳',
    vatPercentage: 0,
    invoiceHeader: companyName,
    invoiceFooter: `Thank you for shopping with ${companyName}!`,
    updatedAt: serverTimestamp(),
  });

  // 6. Initialize default payment methods for this company
  const defaultMethods = [
    { id: 'pm-cash', name: 'CASH', isActive: true },
    { id: 'pm-bkash', name: 'BKASH', isActive: true },
    { id: 'pm-nagad', name: 'NAGAD', isActive: true },
    { id: 'pm-card', name: 'CARD', isActive: true },
  ];
  await Promise.all(
    defaultMethods.map((pm) =>
      setDoc(doc(db, 'companies', companyId, 'paymentMethods', pm.id), {
        ...pm,
        createdAt: serverTimestamp(),
      })
    )
  );

  // Cache company & default to All Showrooms (empty filter) so all new data is immediately visible
  setTenantMemoryCache(user.uid, companyId, companyName);
  if (typeof window !== 'undefined') {
    localStorage.removeItem('selectedShops');
  }

  return { companyId, shopId: shopRef.id };
};

/**
 * Creates a real Firebase Authentication Email/Password account for a newly added staff member
 * using an isolated temporary secondary Firebase App instance so the Admin/Owner's active
 * session is NEVER signed out or affected. Works 100% on the free Firebase Spark plan.
 */
export const createStaffAuthAccount = async (
  email: string,
  password: string,
  displayName?: string
): Promise<'created' | 'already_exists'> => {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPassword = password.trim();

  if (!cleanEmail) {
    throw new Error('A valid email address is required.');
  }
  if (cleanPassword.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const secondaryAppName = `staff-creator-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, cleanPassword);
    if (displayName?.trim()) {
      try {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      } catch {}
    }
    // H4: Send verification email so staff can securely verify & claim their invite
    try {
      await sendEmailVerification(cred.user);
    } catch (verifyErr) {
      console.warn('Could not send staff verification email:', verifyErr);
    }
    return 'created';
  } catch (err: any) {
    if (err?.code === 'auth/email-already-in-use') {
      return 'already_exists';
    }
    if (err?.code === 'auth/weak-password') {
      throw new Error('Password must be at least 6 characters long.');
    }
    if (err?.code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    }
    if (err?.code === 'auth/operation-not-allowed') {
      throw new Error('Email/Password sign-in is disabled in Firebase Console.');
    }
    throw err;
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {}
    try {
      await deleteApp(secondaryApp);
    } catch {}
  }
};

/**
 * Full, clean logout: signs out of Firebase Auth, wipes tenant cache & localStorage.
 */
export const signOutTenant = async () => {
  clearTenantMemoryCache();
  try {
    await signOut(auth);
  } catch (e) {
    console.warn('Sign out warning:', e);
  }
  if (typeof window !== 'undefined') {
    localStorage.removeItem('token');
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_email');
    localStorage.removeItem('company_id');
    localStorage.removeItem('company_name');
    localStorage.removeItem('selectedShops');
  }
};
