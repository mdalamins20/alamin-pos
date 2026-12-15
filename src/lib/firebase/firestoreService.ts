import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
  increment,
  CollectionReference,
  DocumentReference,
} from 'firebase/firestore';
import { db } from './config';
import { aggregateFinancialWindow } from '../accounting';
import {
  waitForAuthUser,
  resolveActiveCompanyId,
  requireActiveCompanyId,
  createStaffAuthAccount,
} from './tenantAuth';
import {
  cachedCompanyRead,
  invalidateCompanyCache,
  clearAllCompanyReadCache,
} from './readCache';
import {
  Company,
  Product,
  Customer,
  Sale,
  Category,
  Shop,
  User,
  PaymentMethod,
  Expense,
} from '../../types/pos';

// Clean legacy demo/mock data from localStorage
if (typeof window !== 'undefined') {
  if (localStorage.getItem('alamin_pos_seeded')) {
    localStorage.removeItem('alamin_pos_seeded');
    localStorage.removeItem('alamin_pos_products');
    localStorage.removeItem('alamin_pos_customers');
    localStorage.removeItem('alamin_pos_users');
    localStorage.removeItem('alamin_pos_categories');
    localStorage.removeItem('alamin_pos_shops');
    localStorage.removeItem('alamin_pos_sales');
    localStorage.removeItem('alamin_pos_expenses');
    localStorage.removeItem('alamin_pos_suppliers');
    localStorage.removeItem('alamin_pos_purchases');
  }
}

/**
 * Recursively cleanses data to ensure no `undefined` values are passed to Firestore,
 * preventing: "Unsupported field value: undefined"
 */
export const cleanFirestoreData = (obj: any): any => {
  if (obj === undefined) return null;
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj;

  // Preserve Firestore FieldValue instances (serverTimestamp, deleteField, etc.)
  if (
    typeof obj._methodName === 'string' ||
    (obj.constructor?.name &&
      (obj.constructor.name.includes('FieldValue') || obj.constructor.name.includes('Timestamp')))
  ) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => {
      if (item === undefined) return null;
      const cleaned = cleanFirestoreData(item);
      return cleaned === undefined ? null : cleaned;
    });
  }

  const cleaned: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) {
      cleaned[key] = null;
    } else {
      const cleanedVal = cleanFirestoreData(val);
      cleaned[key] = cleanedVal === undefined ? null : cleanedVal;
    }
  }
  return cleaned;
};

// Helper to convert Firestore Timestamps into serializable ISO strings
export const serializeDoc = <T = any>(d: any): T => {
  if (!d) return d;
  const data = typeof d.data === 'function' ? d.data() : d;
  const id = d.id || data?.id;
  const result: any = { ...data };
  if (id) result.id = id;

  for (const key of Object.keys(result)) {
    const val = result[key];
    if (val && typeof val === 'object') {
      if (typeof val.toDate === 'function') {
        result[key] = val.toDate().toISOString();
      } else if (val.seconds !== undefined && val.nanoseconds !== undefined) {
        result[key] = new Date(val.seconds * 1000).toISOString();
      } else if (Array.isArray(val)) {
        result[key] = val.map((item) => (item && typeof item === 'object' ? serializeDoc(item) : item));
      } else if (val.constructor === Object) {
        result[key] = serializeDoc(val);
      }
    }
  }
  return result as T;
};

// Tenant-scoped Firestore path builders: strictly isolates all data inside companies/{companyId}/...
const companyCol = (companyId: string, subcollection: string): CollectionReference =>
  collection(db, 'companies', companyId, subcollection);

const companyDoc = (companyId: string, subcollection: string, docId: string): DocumentReference =>
  doc(db, 'companies', companyId, subcollection, docId);

const getScopedCompanyId = async (): Promise<string | null> => {
  return resolveActiveCompanyId();
};

// 0. COMPANY PROFILE (Tenant Root)
export const firestoreGetCompany = async (): Promise<Company | null> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return null;
    return cachedCompanyRead(companyId, 'company', async () => {
      const snap = await getDoc(doc(db, 'companies', companyId));
      if (!snap.exists()) return null;
      return serializeDoc<Company>(snap);
    });
  } catch (e) {
    console.error('Error fetching company:', e);
    return null;
  }
};

export const firestoreUpdateCompany = async (patch: Partial<Company>): Promise<Company | null> => {
  const companyId = await requireActiveCompanyId();
  const ref = doc(db, 'companies', companyId);
  await updateDoc(ref, cleanFirestoreData({
    ...patch,
    updatedAt: serverTimestamp(),
  }));

  // Keep user's cached companyName in sync if name changed
  if (patch.name) {
    const user = await waitForAuthUser();
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), { companyName: patch.name });
        if (typeof window !== 'undefined') {
          localStorage.setItem('company_name', patch.name);
        }
      } catch {}
    }
  }

  invalidateCompanyCache(companyId, ['company']);
  const updated = await getDoc(ref);
  return serializeDoc<Company>(updated);
};

// 1. PRODUCTS (Company-Isolated Firestore)
export const firestoreGetProducts = async (shopId?: string): Promise<Product[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    let products = await cachedCompanyRead(companyId, 'products', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'products'));
      return snapshot.docs.map((d) => serializeDoc<Product>(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      products = products.filter((p) => !p.shopId || String(p.shopId) === String(shopId));
    }

    try {
      const cats = await firestoreGetCategories();
      const catMap = new Map(cats.map((c) => [String(c.id), c]));
      products = products.map((p) => {
        if (!p.category && p.categoryId && catMap.has(String(p.categoryId))) {
          return { ...p, category: catMap.get(String(p.categoryId)) };
        }
        return p;
      });
    } catch (catErr) {
      console.warn('Category join error:', catErr);
    }

    return products;
  } catch (e) {
    console.error('Error fetching products from Firestore:', e);
    return [];
  }
};

export const firestoreGetProductByBarcode = async (barcode: string, shopId?: string): Promise<Product | null> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return null;

    const q = shopId
      ? query(companyCol(companyId, 'products'), where('barcode', '==', barcode), where('shopId', '==', shopId))
      : query(companyCol(companyId, 'products'), where('barcode', '==', barcode));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return serializeDoc<Product>(snapshot.docs[0]);
    }
    return null;
  } catch (e) {
    console.error('Error fetching barcode from Firestore:', e);
    return null;
  }
};

export const firestoreCreateProduct = async (productData: Omit<Product, 'id'>): Promise<Product> => {
  const companyId = await requireActiveCompanyId();
  const cleanBarcode = String(productData.barcode || '').trim();
  if (cleanBarcode) {
    const existingProducts = await firestoreGetProducts();
    const dup = existingProducts.find(
      (p) => p.barcode && String(p.barcode).trim().toLowerCase() === cleanBarcode.toLowerCase()
    );
    if (dup) {
      throw new Error(`A product with Barcode/SKU "${cleanBarcode}" already exists (${dup.name}).`);
    }
  }
  const docRef = await addDoc(
    companyCol(companyId, 'products'),
    cleanFirestoreData({
      ...productData,
      barcode: cleanBarcode || '',
      companyId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['products']);
  return { ...productData, barcode: cleanBarcode || '', id: docRef.id } as Product;
};

export const firestoreUpdateProduct = async (id: string, patch: Partial<Product>): Promise<Product> => {
  const companyId = await requireActiveCompanyId();
  if (patch.barcode !== undefined) {
    const cleanBarcode = String(patch.barcode || '').trim();
    if (cleanBarcode) {
      const existingProducts = await firestoreGetProducts();
      const dup = existingProducts.find(
        (p) =>
          String(p.id) !== String(id) &&
          p.barcode &&
          String(p.barcode).trim().toLowerCase() === cleanBarcode.toLowerCase()
      );
      if (dup) {
        throw new Error(`A product with Barcode/SKU "${cleanBarcode}" already exists (${dup.name}).`);
      }
    }
    patch = { ...patch, barcode: cleanBarcode };
  }
  const productRef = companyDoc(companyId, 'products', id);
  await updateDoc(
    productRef,
    cleanFirestoreData({
      ...patch,
      updatedAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['products']);
  const updatedDoc = await getDoc(productRef);
  return serializeDoc<Product>(updatedDoc);
};

export const firestoreAdjustProductStock = async (
  id: string,
  delta: number,
  reason = 'Manual Stock Adjustment'
): Promise<Product> => {
  const companyId = await requireActiveCompanyId();
  const numericDelta = Number(delta);
  if (!Number.isFinite(numericDelta) || numericDelta === 0) {
    throw new Error('Stock adjustment must be a non-zero number.');
  }
  const productRef = companyDoc(companyId, 'products', id);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(productRef);
    if (!snap.exists()) {
      throw new Error('Product not found.');
    }
    const currentStock = Number(snap.data().stock) || 0;
    const nextStock = currentStock + numericDelta;
    if (nextStock < 0) {
      throw new Error(`Cannot reduce stock below 0 (current stock: ${currentStock}).`);
    }
    transaction.update(productRef, {
      stock: nextStock,
      updatedAt: serverTimestamp(),
    });
  });
  invalidateCompanyCache(companyId, ['products']);
  const updatedDoc = await getDoc(productRef);
  return serializeDoc<Product>({ ...updatedDoc.data(), id: updatedDoc.id, lastAdjustmentReason: reason });
};

export const firestoreDeleteProduct = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  await deleteDoc(companyDoc(companyId, 'products', id));
  invalidateCompanyCache(companyId, ['products']);
  return true;
};

// 2. CUSTOMERS (Company-Isolated Firestore)
export const firestoreGetCustomer = async (id: string): Promise<Customer | null> => {
  try {
    const all = await firestoreGetCustomers();
    const found = all.find((c) => String(c.id) === String(id));
    if (found) return found;
    const companyId = await getScopedCompanyId();
    if (!companyId) return null;
    const snap = await getDoc(companyDoc(companyId, 'customers', String(id)));
    return snap.exists() ? serializeDoc<Customer>(snap) : null;
  } catch {
    return null;
  }
};

export const firestoreGetCustomers = async (shopId?: string): Promise<Customer[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    let customers = await cachedCompanyRead(companyId, 'customers', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'customers'));
      return snapshot.docs.map((d) => serializeDoc<Customer>(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      customers = customers.filter((c) => !c.shopId || String(c.shopId) === String(shopId));
    }
    return customers;
  } catch (e) {
    console.error('Error fetching customers from Firestore:', e);
    return [];
  }
};

export const firestoreCreateCustomer = async (custData: Omit<Customer, 'id'>): Promise<Customer> => {
  const companyId = await requireActiveCompanyId();
  const cleanPhone = String(custData.phone || '').trim();
  if (cleanPhone) {
    const existing = await firestoreGetCustomers();
    const dup = existing.find((c) => String(c.phone || '').trim() === cleanPhone);
    if (dup) {
      throw new Error(`A customer with phone "${cleanPhone}" already exists (${dup.name}).`);
    }
  }
  const docRef = await addDoc(
    companyCol(companyId, 'customers'),
    cleanFirestoreData({
      ...custData,
      name: String(custData.name || '').trim(),
      phone: cleanPhone,
      companyId,
      totalDue: Number(custData.totalDue) || 0,
      loyaltyPoints: Number(custData.loyaltyPoints) || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['customers']);
  return { ...custData, id: docRef.id } as Customer;
};

export const firestoreUpdateCustomer = async (id: string, patch: Partial<Customer>): Promise<Customer> => {
  const companyId = await requireActiveCompanyId();
  if (patch.phone !== undefined) {
    const cleanPhone = String(patch.phone || '').trim();
    if (cleanPhone) {
      const existing = await firestoreGetCustomers();
      const dup = existing.find(
        (c) => String(c.id) !== String(id) && String(c.phone || '').trim() === cleanPhone
      );
      if (dup) {
        throw new Error(`Another customer with phone "${cleanPhone}" already exists (${dup.name}).`);
      }
    }
    patch = { ...patch, phone: cleanPhone };
  }
  const custRef = companyDoc(companyId, 'customers', id);
  await updateDoc(
    custRef,
    cleanFirestoreData({
      ...patch,
      updatedAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['customers']);
  const snap = await getDoc(custRef);
  return serializeDoc<Customer>(snap);
};

export const firestoreDeleteCustomer = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  await deleteDoc(companyDoc(companyId, 'customers', id));
  invalidateCompanyCache(companyId, ['customers']);
  return true;
};

// 3. CATEGORIES (Company-Isolated Firestore)
export const firestoreGetCategories = async (shopId?: string): Promise<Category[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    let categories = await cachedCompanyRead(companyId, 'categories', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'categories'));
      return snapshot.docs.map((d) => serializeDoc<Category>(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      categories = categories.filter((c) => !c.shopId || String(c.shopId) === String(shopId));
    }
    return categories;
  } catch (e) {
    console.error('Error fetching categories from Firestore:', e);
    return [];
  }
};

export const firestoreCreateCategory = async (catData: Omit<Category, 'id'>): Promise<Category> => {
  const companyId = await requireActiveCompanyId();
  const cleanName = String(catData.name || '').trim();
  if (!cleanName) {
    throw new Error('Category name is required.');
  }
  const existing = await firestoreGetCategories();
  const targetShop = String(catData.shopId || '');
  const dup = existing.find(
    (c) =>
      String(c.name || '').trim().toLowerCase() === cleanName.toLowerCase() &&
      String(c.shopId || '') === targetShop
  );
  if (dup) {
    throw new Error(`Category "${cleanName}" already exists.`);
  }
  const docRef = await addDoc(
    companyCol(companyId, 'categories'),
    cleanFirestoreData({
      ...catData,
      name: cleanName,
      companyId,
      createdAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['categories']);
  return { ...catData, name: cleanName, id: docRef.id } as Category;
};

export const firestoreUpdateCategory = async (id: string, patch: Partial<Category>): Promise<Category> => {
  const companyId = await requireActiveCompanyId();
  if (patch.name !== undefined) {
    const cleanName = String(patch.name || '').trim();
    if (!cleanName) {
      throw new Error('Category name is required.');
    }
    const existing = await firestoreGetCategories();
    const current = existing.find((c) => String(c.id) === String(id));
    const targetShop = String(patch.shopId !== undefined ? patch.shopId || '' : current?.shopId || '');
    const dup = existing.find(
      (c) =>
        String(c.id) !== String(id) &&
        String(c.name || '').trim().toLowerCase() === cleanName.toLowerCase() &&
        String(c.shopId || '') === targetShop
    );
    if (dup) {
      throw new Error(`Category "${cleanName}" already exists.`);
    }
    patch = { ...patch, name: cleanName };
  }
  const catRef = companyDoc(companyId, 'categories', id);
  await updateDoc(catRef, cleanFirestoreData({ ...patch, updatedAt: serverTimestamp() }));
  invalidateCompanyCache(companyId, ['categories']);
  const snap = await getDoc(catRef);
  return serializeDoc<Category>(snap);
};

export const firestoreDeleteCategory = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  const products = await firestoreGetProducts();
  const linkedProducts = products.filter((p) => String(p.categoryId || '') === String(id));
  if (linkedProducts.length > 0) {
    throw new Error(
      `Cannot delete this category because ${linkedProducts.length} product(s) still belong to it. Reassign or remove those products first.`
    );
  }
  await deleteDoc(companyDoc(companyId, 'categories', id));
  invalidateCompanyCache(companyId, ['categories']);
  return true;
};

// 4. SHOPS / SHOWROOMS (Company-Isolated Firestore)
export const firestoreGetShops = async (): Promise<Shop[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    return cachedCompanyRead(companyId, 'shops', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'shops'));
      return snapshot.docs.map((d) => serializeDoc<Shop>(d));
    });
  } catch (e) {
    console.error('Error fetching shops from Firestore:', e);
    return [];
  }
};

export const firestoreCreateShop = async (shopData: Omit<Shop, 'id'>): Promise<Shop> => {
  const companyId = await requireActiveCompanyId();
  const cleanName = String(shopData.name || '').trim();
  if (!cleanName) {
    throw new Error('Showroom name is required.');
  }
  const existingShops = await firestoreGetShops();
  const dupShop = existingShops.find(
    (s) => String(s.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (dupShop) {
    throw new Error(`A showroom named "${cleanName}" already exists.`);
  }
  const docRef = await addDoc(
    companyCol(companyId, 'shops'),
    cleanFirestoreData({
      ...shopData,
      name: cleanName,
      companyId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  const shopId = docRef.id;
  const rawCategories = Array.isArray((shopData as any).categories) ? (shopData as any).categories : [];
  for (const cat of rawCategories) {
    const catName = typeof cat === 'string' ? cat : cat?.name || '';
    if (catName.trim()) {
      await addDoc(companyCol(companyId, 'categories'), {
        name: catName.trim(),
        description: cat?.description || '',
        shopId,
        companyId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  invalidateCompanyCache(companyId, ['shops', 'categories']);
  return { ...shopData, id: shopId, companyId } as Shop;
};

export const firestoreUpdateShop = async (id: string, patch: Partial<Shop>): Promise<Shop> => {
  const companyId = await requireActiveCompanyId();
  const shopRef = companyDoc(companyId, 'shops', id);
  await updateDoc(shopRef, cleanFirestoreData({ ...patch, updatedAt: serverTimestamp() }));

  const rawCategories = Array.isArray((patch as any).categories) ? (patch as any).categories : [];
  for (const cat of rawCategories) {
    const catName = typeof cat === 'string' ? cat : cat?.name || '';
    if (catName.trim()) {
      const existingQ = query(
        companyCol(companyId, 'categories'),
        where('name', '==', catName.trim()),
        where('shopId', '==', id)
      );
      const existingSnap = await getDocs(existingQ);
      if (existingSnap.empty) {
        await addDoc(companyCol(companyId, 'categories'), {
          name: catName.trim(),
          description: cat?.description || '',
          shopId: id,
          companyId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  invalidateCompanyCache(companyId, ['shops', 'categories']);
  const updated = await getDoc(shopRef);
  return serializeDoc<Shop>(updated);
};

export const firestoreDeleteShop = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  const [products, sales] = await Promise.all([firestoreGetProducts(), firestoreGetSales()]);
  const linkedProducts = products.filter((p) => String(p.shopId || '') === String(id));
  if (linkedProducts.length > 0) {
    throw new Error(
      `Cannot delete this showroom because ${linkedProducts.length} product(s) are assigned to it.`
    );
  }
  const linkedSales = sales.filter((s) => String(s.shopId || '') === String(id));
  if (linkedSales.length > 0) {
    throw new Error(
      `Cannot delete this showroom because ${linkedSales.length} historical sale(s) belong to it.`
    );
  }
  await deleteDoc(companyDoc(companyId, 'shops', id));
  invalidateCompanyCache(companyId, ['shops']);
  return true;
};

// 5. STAFF USERS & REAL AUTH PROFILE (Company-Isolated Firestore)
export const firestoreGetUsers = async (): Promise<User[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    return cachedCompanyRead(companyId, 'staff', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'staff'));
      return snapshot.docs.map((d) => serializeDoc<User>(d));
    });
  } catch (e) {
    console.error('Error fetching company staff from Firestore:', e);
    return [];
  }
};

const parseUserPayload = (userData: any): any => {
  if (typeof FormData !== 'undefined' && userData instanceof FormData) {
    const obj: any = {};
    userData.forEach((value, key) => {
      if (key === 'permissions') {
        try {
          obj[key] = JSON.parse(value as string);
        } catch {
          obj[key] = value;
        }
      } else if (key !== 'profilePicture' && key !== 'password') {
        obj[key] = value;
      }
    });
    return obj;
  }
  const cloned = { ...userData };
  delete cloned.password;
  return cloned;
};

const resolveRoleObject = (roleId: any, role: any) => {
  if (typeof role === 'object' && role?.name) return role;
  const numId = Number(roleId) || 3;
  if (numId === 1) return { id: 1, name: 'ADMIN' };
  if (numId === 2) return { id: 2, name: 'MANAGER' };
  return { id: 3, name: role || 'CASHIER' };
};

export const firestoreCreateUser = async (userData: any): Promise<User & { authStatus?: 'created' | 'already_exists' | 'invite_only' }> => {
  const companyId = await requireActiveCompanyId();

  // Extract raw password before parseUserPayload strips it (password is NEVER stored in Firestore)
  let rawPassword = '';
  if (typeof FormData !== 'undefined' && userData instanceof FormData) {
    rawPassword = String(userData.get('password') || '').trim();
  } else if (userData && typeof userData === 'object') {
    rawPassword = String(userData.password || '').trim();
  }

  const parsed = parseUserPayload(userData);
  const emailLower = (parsed.email || '').trim().toLowerCase();

  // If admin provided a password, create the real Firebase Auth account FIRST via secondary app
  // so invalid emails / weak passwords fail cleanly before writing anything to Firestore.
  let authStatus: 'created' | 'already_exists' | 'invite_only' = 'invite_only';
  if (rawPassword) {
    if (!emailLower) {
      throw new Error('A valid email address is required when setting a password.');
    }
    authStatus = await createStaffAuthAccount(emailLower, rawPassword, parsed.name);
  }

  const staffRef = doc(companyCol(companyId, 'staff'));
  const roleId = parsed.roleId ? Number(parsed.roleId) : 3;
  const roleObj = resolveRoleObject(roleId, parsed.role);

  // Fetch companyName to attach cleanly to staff & invite
  let companyName = '';
  try {
    const compSnap = await getDoc(doc(db, 'companies', companyId));
    if (compSnap.exists()) {
      companyName = compSnap.data().name || '';
    }
  } catch {}

  const finalUser = {
    ...parsed,
    id: parsed.id || staffRef.id,
    companyId,
    companyName,
    isOwner: false,
    roleId,
    role: roleObj,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(staffRef, cleanFirestoreData(finalUser));

  // Create a secure sign-in invite keyed by lowercase email so this staff member
  // automatically joins this owner's company when they log in with Email/Password OR Google
  if (emailLower) {
    const currentUser = await waitForAuthUser();
    await setDoc(
      doc(db, 'staffInvites', emailLower),
      cleanFirestoreData({
        email: emailLower,
        name: parsed.name || emailLower.split('@')[0],
        companyId,
        companyName,
        roleId,
        role: roleObj,
        shopId: parsed.shopId || '',
        permissions: parsed.permissions || {},
        profilePicture: parsed.profilePicture || '',
        placeholderStaffId: staffRef.id,
        invitedBy: currentUser?.uid || '',
        createdAt: serverTimestamp(),
      })
    );
  }

  invalidateCompanyCache(companyId, ['staff']);
  return { ...serializeDoc<User>({ ...finalUser, id: staffRef.id }), authStatus };
};

export const firestoreUpdateUser = async (id: string, userData: any): Promise<User> => {
  const companyId = await requireActiveCompanyId();
  const parsed = parseUserPayload(userData?.formData || userData);
  const roleId = parsed.roleId ? Number(parsed.roleId) : undefined;
  const patchData: any = {
    ...parsed,
    ...(roleId ? { roleId, role: resolveRoleObject(roleId, parsed.role) } : {}),
    updatedAt: serverTimestamp(),
  };

  const staffRef = companyDoc(companyId, 'staff', id);
  await updateDoc(staffRef, cleanFirestoreData(patchData));

  // If this staff member has already linked their auth account (id === uid), mirror role/permissions
  try {
    const globalUserRef = doc(db, 'users', id);
    const globalSnap = await getDoc(globalUserRef);
    if (globalSnap.exists() && globalSnap.data().companyId === companyId) {
      await updateDoc(globalUserRef, cleanFirestoreData(patchData));
    }
  } catch (e) {
    console.warn('Global user mirror update skipped:', e);
  }

  invalidateCompanyCache(companyId, ['staff']);
  const snap = await getDoc(staffRef);
  return serializeDoc<User>(snap);
};

export const firestoreDeleteUser = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  const staffRef = companyDoc(companyId, 'staff', id);
  const staffSnap = await getDoc(staffRef);

  if (staffSnap.exists()) {
    const staffData = staffSnap.data();
    // Prevent deleting the company owner
    if (staffData.isOwner) {
      throw new Error('Cannot delete the Company Owner account.');
    }
    const emailLower = (staffData.email || '').trim().toLowerCase();
    if (emailLower) {
      try {
        await deleteDoc(doc(db, 'staffInvites', emailLower));
      } catch {}
    }
  }

  await deleteDoc(staffRef);

  // Immediately revoke access on the global users/{uid} document (C1)
  try {
    const globalUserRef = doc(db, 'users', id);
    const globalSnap = await getDoc(globalUserRef);
    if (globalSnap.exists() && globalSnap.data().companyId === companyId) {
      await updateDoc(globalUserRef, {
        status: 'disabled',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (e) {
    console.warn('Global user status disable skipped (unclaimed staff doc):', e);
  }

  invalidateCompanyCache(companyId, ['staff']);
  return true;
};

export const firestoreSetUserTarget = async (
  userId: string,
  target: number,
  month?: number,
  year?: number
): Promise<any> => {
  const companyId = await requireActiveCompanyId();
  const staffRef = companyDoc(companyId, 'staff', userId);
  const snapBefore = await getDoc(staffRef);
  const existingTargets = Array.isArray(snapBefore.data()?.targets) ? [...snapBefore.data()?.targets] : [];

  if (month && year) {
    const idx = existingTargets.findIndex((t: any) => Number(t.year) === Number(year) && Number(t.month) === Number(month));
    if (idx >= 0) {
      existingTargets[idx] = { year: Number(year), month: Number(month), amount: Number(target) };
    } else {
      existingTargets.push({ year: Number(year), month: Number(month), amount: Number(target) });
    }
  }

  const updateData: any = {
    salesTarget: Number(target),
    targets: existingTargets,
    updatedAt: serverTimestamp(),
  };
  if (month && year) {
    updateData[`target_${year}_${month}`] = Number(target);
  }
  await updateDoc(staffRef, cleanFirestoreData(updateData));
  invalidateCompanyCache(companyId, ['staff']);
  const snap = await getDoc(staffRef);
  return serializeDoc(snap);
};

export const firestoreGetAuthProfile = async (): Promise<User | null> => {
  try {
    const currentUser = await waitForAuthUser();
    if (!currentUser) return null;

    const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      let companyName = data.companyName || '';

      if (data.companyId && !companyName) {
        try {
          const compSnap = await getDoc(doc(db, 'companies', String(data.companyId)));
          if (compSnap.exists()) {
            companyName = compSnap.data().name || '';
          }
        } catch {}
      }

      return serializeDoc<User>({
        id: currentUser.uid,
        ...data,
        name: data.name || currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
        email: data.email || currentUser.email || '',
        profilePicture: data.profilePicture || currentUser.photoURL || '',
        companyName,
        role: typeof data.role === 'object' ? data.role : { id: 1, name: data.role || 'Admin' },
      });
    }

    return {
      id: currentUser.uid,
      name: currentUser.displayName || currentUser.email?.split('@')[0] || 'User',
      email: currentUser.email || '',
      profilePicture: currentUser.photoURL || '',
      companyId: undefined,
      roleId: 1,
      role: { id: 1, name: 'Admin' },
    };
  } catch (e) {
    console.error('Error loading auth profile:', e);
    return null;
  }
};

// 6. PAYMENT METHODS (Company-Isolated Firestore)
export const firestoreGetPaymentMethods = async (): Promise<PaymentMethod[]> => {
  const defaults: PaymentMethod[] = [
    { id: 'pm-cash', name: 'CASH', isActive: true },
    { id: 'pm-bkash', name: 'BKASH', isActive: true },
    { id: 'pm-nagad', name: 'NAGAD', isActive: true },
    { id: 'pm-bank', name: 'BANK', isActive: true },
    { id: 'pm-card', name: 'CARD', isActive: true },
  ];

  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return defaults;

    return cachedCompanyRead(companyId, 'paymentMethods', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'paymentMethods'));
      if (snapshot.empty) {
        for (const pm of defaults) {
          await setDoc(companyDoc(companyId, 'paymentMethods', pm.id), pm);
        }
        return defaults;
      }
      return snapshot.docs.map((d) => serializeDoc<PaymentMethod>(d));
    });
  } catch {
    return defaults;
  }
};

export const firestoreCreatePaymentMethod = async (pmData: any): Promise<PaymentMethod> => {
  const companyId = await requireActiveCompanyId();
  const cleanName = String(pmData.name || '').trim().toUpperCase();
  if (!cleanName) {
    throw new Error('Payment method name is required.');
  }
  const existing = await firestoreGetPaymentMethods();
  const dup = existing.find(
    (pm) => String(pm.name || '').trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (dup) {
    throw new Error(`Payment method "${cleanName}" already exists.`);
  }
  const docRef = await addDoc(
    companyCol(companyId, 'paymentMethods'),
    cleanFirestoreData({
      ...pmData,
      name: cleanName,
      companyId,
      isActive: pmData.isActive !== false,
      createdAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['paymentMethods']);
  return { ...pmData, name: cleanName, id: docRef.id };
};

export const firestoreUpdatePaymentMethod = async (
  id: string,
  patch: Partial<PaymentMethod>
): Promise<PaymentMethod> => {
  const companyId = await requireActiveCompanyId();
  if (patch.name !== undefined) {
    const cleanName = String(patch.name || '').trim().toUpperCase();
    if (!cleanName) {
      throw new Error('Payment method name is required.');
    }
    const existing = await firestoreGetPaymentMethods();
    const dup = existing.find(
      (pm) =>
        String(pm.id) !== String(id) &&
        String(pm.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (dup) {
      throw new Error(`Payment method "${cleanName}" already exists.`);
    }
    patch = { ...patch, name: cleanName };
  }
  const pmRef = companyDoc(companyId, 'paymentMethods', id);
  await updateDoc(pmRef, cleanFirestoreData({ ...patch, updatedAt: serverTimestamp() }));
  invalidateCompanyCache(companyId, ['paymentMethods']);
  const snap = await getDoc(pmRef);
  return serializeDoc<PaymentMethod>(snap);
};

export const firestoreDeletePaymentMethod = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  await deleteDoc(companyDoc(companyId, 'paymentMethods', id));
  invalidateCompanyCache(companyId, ['paymentMethods']);
  return true;
};

// 7. EXPENSES (Company-Isolated Firestore)
export const firestoreGetExpenses = async (shopId?: string): Promise<Expense[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    const all = await cachedCompanyRead(companyId, 'expenses', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'expenses'));
      return snapshot.docs.map((d) => serializeDoc<Expense>(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      return all.filter((e) => !e.shopId || String(e.shopId) === String(shopId));
    }
    return all;
  } catch (e) {
    console.error('Error fetching expenses from Firestore:', e);
    return [];
  }
};

export const firestoreCreateExpense = async (expData: Omit<Expense, 'id'>): Promise<Expense> => {
  const companyId = await requireActiveCompanyId();
  const numericAmount = Number(expData.amount) || 0;
  const docRef = await addDoc(
    companyCol(companyId, 'expenses'),
    cleanFirestoreData({
      ...expData,
      amount: numericAmount,
      companyId,
      date: expData.date || new Date().toISOString(),
      createdAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['expenses']);
  return { ...expData, amount: numericAmount, id: docRef.id } as Expense;
};

export const firestoreUpdateExpense = async (id: string, patch: Partial<Expense>): Promise<Expense> => {
  const companyId = await requireActiveCompanyId();
  const expRef = companyDoc(companyId, 'expenses', id);
  const cleanPatch: any = { ...patch, updatedAt: serverTimestamp() };
  if (patch.amount !== undefined) {
    cleanPatch.amount = Number(patch.amount) || 0;
  }
  await updateDoc(expRef, cleanFirestoreData(cleanPatch));
  invalidateCompanyCache(companyId, ['expenses']);
  const snap = await getDoc(expRef);
  return serializeDoc<Expense>(snap);
};

export const firestoreDeleteExpense = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  await deleteDoc(companyDoc(companyId, 'expenses', id));
  invalidateCompanyCache(companyId, ['expenses']);
  return true;
};

// 8. SALES & CHECKOUT (ATOMIC COMPANY-ISOLATED FIRESTORE TRANSACTION)
export const firestoreCreateSale = async (saleData: any): Promise<Sale> => {
  const companyId = await requireActiveCompanyId();

  const rawItems = Array.isArray(saleData.items) ? saleData.items : [];
  if (rawItems.length === 0) {
    throw new Error('Cannot complete checkout with an empty cart.');
  }

  let prefix = 'INV';
  try {
    const settings = await firestoreGetSettings();
    if (settings?.invoicePrefix && String(settings.invoicePrefix).trim()) {
      prefix = String(settings.invoicePrefix).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'INV';
    }
  } catch {}

  const saleRef = doc(companyCol(companyId, 'sales'));
  const saleId = saleRef.id;

  const items = rawItems.map((item: any) => {
    const isCustom =
      !item.productId ||
      String(item.productId).startsWith('custom-') ||
      String(item.id || '').startsWith('custom-');
    const prodId = isCustom ? null : String(item.productId || item.id || '');
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const unitPrice = Math.max(0, Number(item.unitPrice ?? item.price) || 0);
    const total = Math.round(quantity * unitPrice * 100) / 100;
    const name = String(item.name || item.customName || 'Product');

    return {
      productId: prodId,
      name,
      customName: item.customName ? String(item.customName) : null,
      quantity,
      unitPrice,
      purchasePrice: Number(item.purchasePrice) || 0,
      total,
    };
  });

  const computedSubTotal = items.reduce((sum: number, i: any) => sum + i.total, 0);
  const totalAmount = Number(saleData.totalAmount) > 0 ? Number(saleData.totalAmount) : computedSubTotal;
  const discount = Math.min(totalAmount, Math.max(0, Number(saleData.discount) || 0));
  const loyaltyPointsUsed = saleData.customerId ? Math.max(0, Math.floor(Number(saleData.loyaltyPointsUsed) || 0)) : 0;
  const loyaltyDiscount = Math.min(
    Math.max(0, totalAmount - discount),
    Math.max(0, Number(saleData.loyaltyDiscount ?? loyaltyPointsUsed) || 0)
  );
  const taxableAmount = Math.max(0, totalAmount - discount - loyaltyDiscount);
  const vatPercent = Math.min(100, Math.max(0, Number(saleData.vatPercent) || 0));
  const vat =
    saleData.vat !== undefined
      ? Math.max(0, Number(saleData.vat) || 0)
      : Math.round(taxableAmount * (vatPercent / 100) * 100) / 100;
  const deliveryCharge = Math.max(0, Number(saleData.deliveryCharge) || 0);
  const netTotal = Math.max(0, Math.round((taxableAmount + vat + deliveryCharge) * 100) / 100);

  // H5: Distinguish tendered cash from actual paid amount (never overstate cash collected)
  const tendered = Math.max(0, Number(saleData.tendered ?? saleData.paid) || 0);
  const paid = Math.round(Math.min(tendered, netTotal) * 100) / 100;
  const change = Math.round(Math.max(0, tendered - netTotal) * 100) / 100;
  const due = Math.max(0, Math.round((netTotal - paid) * 100) / 100);

  // H6: Enforce customer selection on credit/due sales
  const customerId = saleData.customerId ? String(saleData.customerId) : null;
  if (due > 0 && !customerId) {
    throw new Error('Customer is required for due/credit sales. Please select a customer or collect the full amount.');
  }

  const pointsEarned = customerId ? Math.floor(paid / 100) : 0;
  const pointsRedeemed = customerId ? loyaltyPointsUsed : 0;

  const finalSale: any = {
    ...cleanFirestoreData(saleData),
    id: saleId,
    companyId,
    invoiceNo: `${prefix}-PENDING`,
    customerId,
    shopId: saleData.shopId ? String(saleData.shopId) : null,
    sellerId: saleData.sellerId ? String(saleData.sellerId) : null,
    sellerName: saleData.sellerName || 'Staff',
    totalAmount,
    discount,
    vatPercent,
    vat,
    deliveryCharge,
    loyaltyPointsUsed: pointsRedeemed,
    loyaltyDiscount,
    pointsEarned,
    pointsRedeemed,
    netTotal,
    tendered,
    paid,
    change,
    due,
    paymentMethod: saleData.paymentMethod || 'CASH',
    status: due > 0 ? 'DUE' : 'COMPLETED',
    items,
    createdAt: new Date().toISOString(),
  };

  // Resolve Shop metadata without embedding large base64 logos into every sale doc (H9)
  let shopToAttach: any = null;
  try {
    const shopsList = await firestoreGetShops();
    const matchedShop =
      (finalSale.shopId && shopsList.find((s) => String(s.id) === String(finalSale.shopId))) ||
      shopsList[0];
    if (matchedShop) {
      shopToAttach = {
        id: matchedShop.id,
        name: matchedShop.name || 'Showroom',
        address: matchedShop.address || '',
        phone: matchedShop.phone || '',
        phone2: matchedShop.phone2 || '',
        email: matchedShop.email || '',
        logo: '',
      };
      finalSale.shopId = matchedShop.id;
    }
  } catch (e) {
    console.warn('Error fetching shop for sale:', e);
  }
  finalSale.shop = shopToAttach;

  // C3: Offline atomic writeBatch using increment() — NEVER silently skip stock/due updates
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    finalSale.invoiceNo = `${prefix}-OFF-${Date.now().toString().slice(-6)}`;
    const batch = writeBatch(db);
    for (const item of items) {
      if (item.productId) {
        const productRef = companyDoc(companyId, 'products', String(item.productId));
        batch.update(productRef, {
          stock: increment(-item.quantity),
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (customerId && (due > 0 || pointsEarned > 0 || pointsRedeemed > 0)) {
      const custRef = companyDoc(companyId, 'customers', customerId);
      batch.update(custRef, {
        totalDue: increment(due),
        loyaltyPoints: increment(pointsEarned - pointsRedeemed),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(saleRef, {
      ...cleanFirestoreData(finalSale),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    invalidateCompanyCache(companyId, ['sales', 'products', 'customers']);
    return serializeDoc<Sale>(finalSale);
  }

  // Online atomic transaction: invoice counter (H1), stock check (H2), minPrice (M3), COGS snapshot (H8), points check (M7)
  const counterRef = companyDoc(companyId, 'counters', 'invoice');
  await runTransaction(db, async (transaction) => {
    // Step 1: ALL READS FIRST
    const counterSnap = await transaction.get(counterRef);

    // Aggregate quantities per unique productId so duplicate lines are checked accurately
    const qtyByProduct = new Map<string, { qty: number; minUnitPrice: number }>();
    for (const item of items) {
      if (item.productId) {
        const pid = String(item.productId);
        const existing = qtyByProduct.get(pid);
        if (existing) {
          existing.qty += item.quantity;
          existing.minUnitPrice = Math.min(existing.minUnitPrice, item.unitPrice);
        } else {
          qtyByProduct.set(pid, { qty: item.quantity, minUnitPrice: item.unitPrice });
        }
      }
    }

    const productUpdates: { ref: DocumentReference; newStock: number }[] = [];
    const costSnapshotByProduct = new Map<string, number>();

    for (const [pid, req] of qtyByProduct.entries()) {
      const productRef = companyDoc(companyId, 'products', pid);
      const productSnap = await transaction.get(productRef);
      if (!productSnap.exists()) {
        throw new Error(`Product not found in inventory (ID: ${pid}).`);
      }
      const pData = productSnap.data();
      const currentStock = Number(pData.stock) || 0;
      if (currentStock < req.qty) {
        throw new Error(
          `Insufficient stock for "${pData.name || 'Product'}": only ${currentStock} available, requested ${req.qty}.`
        );
      }
      const minPrice = Number(pData.minPrice) || 0;
      if (minPrice > 0 && req.minUnitPrice < minPrice) {
        throw new Error(
          `Price for "${pData.name || 'Product'}" (৳${req.minUnitPrice}) cannot be lower than minimum price (৳${minPrice}).`
        );
      }
      costSnapshotByProduct.set(pid, Number(pData.purchasePrice) || 0);
      productUpdates.push({
        ref: productRef,
        newStock: currentStock - req.qty,
      });
    }

    // Attach snapshotted purchasePrice onto every sale item (H8)
    for (const item of finalSale.items) {
      if (item.productId && costSnapshotByProduct.has(String(item.productId))) {
        item.purchasePrice = costSnapshotByProduct.get(String(item.productId))!;
      }
    }

    let customerUpdate: { ref: DocumentReference; newDue: number; newPoints: number } | null = null;
    if (customerId) {
      const custRef = companyDoc(companyId, 'customers', customerId);
      const custSnap = await transaction.get(custRef);
      if (!custSnap.exists()) {
        throw new Error('Selected customer record no longer exists.');
      }
      const custData = custSnap.data();
      const currentPoints = Number(custData.loyaltyPoints) || 0;
      if (pointsRedeemed > currentPoints) {
        throw new Error(
          `Insufficient loyalty points: customer has ${currentPoints} points, tried to redeem ${pointsRedeemed}.`
        );
      }
      finalSale.customer = {
        id: custSnap.id,
        name: custData.name || 'Customer',
        phone: custData.phone || '',
        address: custData.address || '',
      };
      if (due > 0 || pointsEarned > 0 || pointsRedeemed > 0) {
        const currentDue = Number(custData.totalDue) || 0;
        customerUpdate = {
          ref: custRef,
          newDue: Math.max(0, Math.round((currentDue + due) * 100) / 100),
          newPoints: Math.max(0, currentPoints - pointsRedeemed + pointsEarned),
        };
      }
    }

    // Compute next atomic invoice sequence number (H1)
    const nextSeq = (counterSnap.exists() ? Number(counterSnap.data()?.seq) || 0 : 0) + 1;
    finalSale.invoiceNo = `${prefix}-${String(nextSeq).padStart(5, '0')}`;

    // Step 2: ALL WRITES AFTER READS
    transaction.set(
      counterRef,
      {
        seq: nextSeq,
        prefix,
        companyId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    for (const pu of productUpdates) {
      transaction.update(pu.ref, {
        stock: pu.newStock,
        updatedAt: serverTimestamp(),
      });
    }

    if (customerUpdate) {
      transaction.update(customerUpdate.ref, {
        totalDue: customerUpdate.newDue,
        loyaltyPoints: customerUpdate.newPoints,
        updatedAt: serverTimestamp(),
      });
    }

    const cleanedSale = cleanFirestoreData(finalSale);
    transaction.set(saleRef, {
      ...cleanedSale,
      createdAt: serverTimestamp(),
    });
  });

  invalidateCompanyCache(companyId, ['sales', 'products', 'customers']);
  return serializeDoc<Sale>(finalSale);
};

export const firestoreGetSales = async (shopId?: string): Promise<Sale[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    let sales = await cachedCompanyRead(companyId, 'sales', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'sales'));
      return snapshot.docs.map((d) => serializeDoc<Sale>(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      sales = sales.filter((s) => !s.shopId || String(s.shopId) === String(shopId));
    }

    const shopsList = await firestoreGetShops();
    const shopsMap = new Map<string, any>();
    shopsList.forEach((sh) => {
      shopsMap.set(String(sh.id), sh);
    });
    const defaultShop = shopsList.length > 0 ? shopsList[0] : null;

    sales = sales.map((sale) => {
      let saleShop = sale.shop;
      if (!saleShop || !saleShop.name) {
        saleShop = (sale.shopId && shopsMap.get(String(sale.shopId))) || defaultShop || null;
      }
      return {
        ...sale,
        shop: saleShop,
        sellerName: sale.sellerName || 'Staff',
      };
    });

    sales.sort((a, b) => (new Date(b.createdAt || 0).getTime() || 0) - (new Date(a.createdAt || 0).getTime() || 0));
    return sales;
  } catch (e) {
    console.error('Error fetching sales from Firestore:', e);
    return [];
  }
};

export const firestoreGetDues = async (shopId?: string): Promise<Sale[]> => {
  const sales = await firestoreGetSales(shopId);
  return sales.filter((s) => s.status !== 'RETURNED' && (s.due || 0) > 0);
};

export const firestoreReturnSale = async (saleId: string, reason = 'Customer Return / Cancelled'): Promise<any> => {
  const companyId = await requireActiveCompanyId();
  const saleRef = companyDoc(companyId, 'sales', saleId);

  const result = await runTransaction(db, async (transaction) => {
    // 1. ALL READS FIRST
    const saleSnap = await transaction.get(saleRef);
    if (!saleSnap.exists()) {
      throw new Error('Invoice not found.');
    }
    const sale = saleSnap.data() as any;
    if (sale.status === 'RETURNED') {
      throw new Error('This invoice has already been returned/cancelled.');
    }

    const items = Array.isArray(sale.items) ? sale.items : [];
    const productRestores: { ref: DocumentReference; newStock: number }[] = [];
    for (const item of items) {
      if (item.productId) {
        const productRef = companyDoc(companyId, 'products', String(item.productId));
        const productSnap = await transaction.get(productRef);
        if (productSnap.exists()) {
          const currentStock = Number(productSnap.data().stock) || 0;
          productRestores.push({
            ref: productRef,
            newStock: currentStock + (Number(item.quantity) || 1),
          });
        }
      }
    }

    let customerAdjust: { ref: DocumentReference; newDue: number; newPoints: number } | null = null;
    if (sale.customerId) {
      const custRef = companyDoc(companyId, 'customers', String(sale.customerId));
      const custSnap = await transaction.get(custRef);
      if (custSnap.exists()) {
        const custData = custSnap.data();
        const curDue = Number(custData.totalDue) || 0;
        const curPoints = Number(custData.loyaltyPoints) || 0;
        const saleDue = Number(sale.due) || 0;
        const salePaid = Number(sale.paid) || 0;
        const pointsEarned =
          sale.pointsEarned !== undefined ? Number(sale.pointsEarned) || 0 : Math.floor(salePaid / 100);
        const pointsRedeemed = Number(sale.pointsRedeemed ?? sale.loyaltyPointsUsed ?? 0) || 0;
        customerAdjust = {
          ref: custRef,
          newDue: Math.max(0, Math.round((curDue - saleDue) * 100) / 100),
          newPoints: Math.max(0, curPoints - pointsEarned + pointsRedeemed),
        };
      }
    }

    // 2. ALL WRITES AFTER READS
    for (const pr of productRestores) {
      transaction.update(pr.ref, {
        stock: pr.newStock,
        updatedAt: serverTimestamp(),
      });
    }

    if (customerAdjust) {
      transaction.update(customerAdjust.ref, {
        totalDue: customerAdjust.newDue,
        loyaltyPoints: customerAdjust.newPoints,
        updatedAt: serverTimestamp(),
      });
    }

    const prevNote = sale.note ? `${String(sale.note).trim()} | ` : '';
    const returnNote = reason ? `${prevNote}RETURNED: ${reason}` : `${prevNote}RETURNED`;
    transaction.update(saleRef, {
      status: 'RETURNED',
      due: 0,
      note: returnNote,
      returnedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: saleId,
      ...sale,
      status: 'RETURNED',
      due: 0,
      note: returnNote,
      returnedAt: new Date().toISOString(),
    };
  });

  invalidateCompanyCache(companyId, ['sales', 'products', 'customers']);
  return serializeDoc(result);
};

export const firestorePayDue = async (saleId: string, amount: number, paymentMethod: string): Promise<any> => {
  const companyId = await requireActiveCompanyId();
  const saleRef = companyDoc(companyId, 'sales', String(saleId));
  const cleanMethod = String(paymentMethod || 'CASH').trim() || 'CASH';

  const txResult = await runTransaction(db, async (transaction) => {
    // 1. ALL READS FIRST
    const saleSnap = await transaction.get(saleRef);
    if (!saleSnap.exists()) {
      throw new Error('Invoice not found.');
    }

    const sale = { id: saleSnap.id, ...saleSnap.data() } as any;
    const prevPaid = Number(sale.paid || 0);
    const prevDue = Number(sale.due || 0);
    const requestedAmount = Number(amount) || 0;

    if (prevDue <= 0) {
      throw new Error('This invoice has no remaining due balance.');
    }
    if (requestedAmount <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    const payAmount = Math.round(Math.min(requestedAmount, prevDue) * 100) / 100;
    const updatedPaid = Math.round((prevPaid + payAmount) * 100) / 100;
    const updatedDue = Math.max(0, Math.round((prevDue - payAmount) * 100) / 100);
    const nextStatus = updatedDue <= 0 ? 'COMPLETED' : 'DUE';

    let custUpdate: { ref: DocumentReference; newDue: number; newPoints: number } | null = null;
    if (sale.customerId) {
      const custRef = companyDoc(companyId, 'customers', String(sale.customerId));
      const custSnap = await transaction.get(custRef);
      if (custSnap.exists()) {
        const cd = custSnap.data();
        const curDue = Number(cd.totalDue) || 0;
        const curPoints = Number(cd.loyaltyPoints) || 0;
        custUpdate = {
          ref: custRef,
          newDue: Math.max(0, Math.round((curDue - payAmount) * 100) / 100),
          newPoints: curPoints + Math.floor(payAmount / 100),
        };
      }
    }

    const nowIso = new Date().toISOString();
    const paymentRecord = {
      id: `pay-${Date.now()}`,
      amount: payAmount,
      paymentMethod: cleanMethod,
      date: nowIso,
      createdAt: nowIso,
    };

    const existingPayments = Array.isArray(sale.payments) ? [...sale.payments] : [];
    const payments = [...existingPayments, paymentRecord];

    // 2. ALL WRITES AFTER READS
    transaction.update(
      saleRef,
      cleanFirestoreData({
        paid: updatedPaid,
        due: updatedDue,
        status: nextStatus,
        payments,
        lastPaymentAmount: payAmount,
        lastPaymentMethod: cleanMethod,
        lastPaymentDate: nowIso,
        updatedAt: serverTimestamp(),
      })
    );

    if (custUpdate) {
      transaction.update(custUpdate.ref, {
        totalDue: custUpdate.newDue,
        loyaltyPoints: custUpdate.newPoints,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...sale,
      paid: updatedPaid,
      due: updatedDue,
      status: nextStatus,
      payments,
      previousPaid: prevPaid,
      previousDue: prevDue,
      lastPaymentAmount: payAmount,
      lastPaymentMethod: cleanMethod,
      lastPaymentDate: nowIso,
    };
  });

  // Ensure shop from THIS company is attached using cached shops (0 extra reads)
  let shop = txResult.shop;
  if (!shop || !shop.name) {
    try {
      const shopsList = await firestoreGetShops();
      const matched =
        (txResult.shopId && shopsList.find((s) => String(s.id) === String(txResult.shopId))) ||
        shopsList[0];
      if (matched) {
        shop = {
          id: matched.id,
          name: matched.name || 'My Showroom',
          address: matched.address || '',
          phone: matched.phone || '',
          phone2: matched.phone2 || '',
          email: matched.email || '',
          logo: matched.logo || '',
        };
      }
    } catch {}
  }

  invalidateCompanyCache(companyId, ['sales', 'customers']);
  return serializeDoc({
    ...txResult,
    shop,
  });
};

// 9. REPORTS & DASHBOARD (Shared Accounting Module — H8 & M17 Parity)
export const firestoreGetDashboardStats = async (shopId?: string, startDate?: string, endDate?: string) => {
  const [sales, customers, products, expenses, purchases] = await Promise.all([
    firestoreGetSales(shopId),
    firestoreGetCustomers(shopId),
    firestoreGetProducts(shopId),
    firestoreGetExpenses(shopId),
    firestoreGetPurchases(shopId),
  ]);

  const productCostMap = new Map<string, number>();
  for (const p of products) {
    productCostMap.set(String(p.id), Number(p.purchasePrice) || 0);
  }

  const agg = aggregateFinancialWindow(sales, expenses, purchases, productCostMap, startDate, endDate);
  const allTime = aggregateFinancialWindow(sales, expenses, purchases, productCostMap);

  const lowStockAlerts = products
    .filter((p) => Number(p.stock) <= 5)
    .slice(0, 10)
    .map((p) => ({
      id: p.id,
      name: p.name,
      stock: p.stock,
      type: 'LOW_STOCK',
      message: `${p.name} is running low on stock (${p.stock} left)`,
    }));

  return {
    totalRevenue: agg.totalRevenue,
    totalCashCollected: agg.totalCashCollected,
    totalDueAmount: agg.totalDueAmount,
    totalExpenses: agg.totalExpenses,
    totalPurchasePaid: agg.totalPurchasePaid,
    totalSupplierDue: agg.totalSupplierDue,
    cashBalance: agg.cashBalance,
    allTimeCashIn: allTime.totalCashCollected,
    allTimeExpenses: allTime.totalExpenses,
    allTimePurchasePaid: allTime.totalPurchasePaid,
    allTimeCashBalance: allTime.cashBalance,
    grossProfit: agg.grossProfit,
    totalProfit: agg.grossProfit,
    netProfit: agg.netProfit,
    returnedCount: agg.returnedCount,
    returnedAmount: agg.returnedAmount,
    totalSales: agg.totalSales,
    totalCustomers: customers.length,
    dailyStats: agg.dailyStats,
    alerts: lowStockAlerts,
    recentSales: sales.slice(0, 10),
  };
};

export const firestoreGetSalesReport = async (shopId?: string) => {
  return firestoreGetSales(shopId);
};

// 10. SETTINGS (Company-Isolated)
export const firestoreGetSettings = async () => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) {
      return {
        appName: 'Al-amin POS',
        currency: '৳',
        vatPercentage: 0,
        invoiceHeader: 'Showroom Invoice',
        invoiceFooter: 'Thank you for shopping with us!',
      };
    }

    const cached = await cachedCompanyRead(companyId, 'settings', async () => {
      const snap = await getDoc(companyDoc(companyId, 'settings', 'general'));
      return snap.exists() ? serializeDoc(snap) : null;
    });
    if (cached) return cached;
  } catch (e) {
    console.warn('Error fetching settings:', e);
  }
  return {
    appName: 'Al-amin POS',
    currency: '৳',
    vatPercentage: 0,
    invoiceHeader: 'Showroom Invoice',
    invoiceFooter: 'Thank you for shopping with us! Visit again.',
  };
};

export const firestoreUpdateSettings = async (body: Record<string, any>) => {
  const companyId = await requireActiveCompanyId();
  await setDoc(
    companyDoc(companyId, 'settings', 'general'),
    cleanFirestoreData({ ...body, updatedAt: serverTimestamp() }),
    { merge: true }
  );
  // Also sync company name if appName was updated
  if (body.appName && typeof body.appName === 'string' && body.appName.trim()) {
    try {
      await firestoreUpdateCompany({ name: body.appName.trim() });
    } catch {}
  }
  invalidateCompanyCache(companyId, ['settings', 'company']);
  return body;
};

// 11. PURCHASES & SUPPLIERS (Company-Isolated)
export const firestoreGetSuppliers = async (shopId?: string): Promise<any[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    const all = await cachedCompanyRead(companyId, 'suppliers', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'suppliers'));
      return snapshot.docs.map((d) => serializeDoc(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      return all.filter((s: any) => !s.shopId || String(s.shopId) === String(shopId));
    }
    return all;
  } catch {
    return [];
  }
};

export const firestoreCreateSupplier = async (supData: any) => {
  const companyId = await requireActiveCompanyId();
  const docRef = await addDoc(
    companyCol(companyId, 'suppliers'),
    cleanFirestoreData({
      ...supData,
      companyId,
      createdAt: serverTimestamp(),
    })
  );
  invalidateCompanyCache(companyId, ['suppliers']);
  return { ...supData, id: docRef.id };
};

export const firestoreUpdateSupplier = async (id: string, patch: any) => {
  const companyId = await requireActiveCompanyId();
  const supRef = companyDoc(companyId, 'suppliers', id);
  await updateDoc(supRef, cleanFirestoreData({ ...patch, updatedAt: serverTimestamp() }));
  invalidateCompanyCache(companyId, ['suppliers']);
  const snap = await getDoc(supRef);
  return serializeDoc(snap);
};

export const firestoreDeleteSupplier = async (id: string): Promise<boolean> => {
  const companyId = await requireActiveCompanyId();
  await deleteDoc(companyDoc(companyId, 'suppliers', id));
  invalidateCompanyCache(companyId, ['suppliers']);
  return true;
};

export const firestoreGetPurchases = async (shopId?: string): Promise<any[]> => {
  try {
    const companyId = await getScopedCompanyId();
    if (!companyId) return [];

    const all = await cachedCompanyRead(companyId, 'purchases', async () => {
      const snapshot = await getDocs(companyCol(companyId, 'purchases'));
      return snapshot.docs.map((d) => serializeDoc(d));
    });
    if (shopId && shopId !== 'all' && shopId !== 'undefined' && shopId.trim() !== '') {
      return all.filter((p: any) => !p.shopId || String(p.shopId) === String(shopId));
    }
    return all;
  } catch {
    return [];
  }
};

export const firestoreCreatePurchase = async (purchaseData: any) => {
  const companyId = await requireActiveCompanyId();
  const purchaseRef = doc(companyCol(companyId, 'purchases'));
  const purchaseId = purchaseRef.id;
  const items = purchaseData.items || [];
  const total = Number(purchaseData.total) || 0;
  const paid = Number(purchaseData.paid) || 0;
  const due = Math.max(0, total - paid);

  const finalPurchase: any = {
    ...purchaseData,
    id: purchaseId,
    companyId,
    total,
    paid,
    due,
    createdAt: new Date().toISOString(),
  };

  if (finalPurchase.supplierId) {
    try {
      const supSnap = await getDoc(companyDoc(companyId, 'suppliers', String(finalPurchase.supplierId)));
      if (supSnap.exists()) {
        finalPurchase.supplier = { id: supSnap.id, ...supSnap.data() };
      }
    } catch (e) {
      console.warn('Supplier fetch error for purchase:', e);
    }
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    const batch = writeBatch(db);
    for (const item of items) {
      if (item.productId) {
        const qty = Number(item.quantity) || 0;
        if (qty > 0) {
          const productRef = companyDoc(companyId, 'products', String(item.productId));
          batch.update(productRef, {
            stock: increment(qty),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    batch.set(purchaseRef, {
      ...cleanFirestoreData(finalPurchase),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    invalidateCompanyCache(companyId, ['purchases', 'products']);
    return serializeDoc(finalPurchase);
  }

  // C3 & M9: Strictly atomic transaction (no silent fallback) + moving-average cost calculation
  await runTransaction(db, async (transaction) => {
    const updates: { ref: DocumentReference; stock: number; price: number }[] = [];
    for (const item of items) {
      if (item.productId) {
        const productRef = companyDoc(companyId, 'products', String(item.productId));
        const prodSnap = await transaction.get(productRef);
        if (prodSnap.exists()) {
          const currentStock = Math.max(0, Number(prodSnap.data().stock) || 0);
          const currentCost = Math.max(0, Number(prodSnap.data().purchasePrice) || 0);
          const qty = Math.max(0, Number(item.quantity) || 0);
          const unitCost = Math.max(0, Number(item.unitPrice) || currentCost);
          const nextStock = currentStock + qty;
          const weightedCost =
            nextStock > 0
              ? Math.round(((currentStock * currentCost + qty * unitCost) / nextStock) * 100) / 100
              : unitCost;
          updates.push({
            ref: productRef,
            stock: nextStock,
            price: weightedCost,
          });
        }
      }
    }

    for (const u of updates) {
      transaction.update(u.ref, {
        stock: u.stock,
        purchasePrice: u.price,
        updatedAt: serverTimestamp(),
      });
    }

    const cleanedPurchase = cleanFirestoreData(finalPurchase);
    transaction.set(purchaseRef, {
      ...cleanedPurchase,
      createdAt: serverTimestamp(),
    });
  });

  invalidateCompanyCache(companyId, ['purchases', 'products']);
  return serializeDoc(finalPurchase);
};

export const firestorePayPurchaseDue = async (
  purchaseId: string,
  amount: number,
  paymentMethod: string
) => {
  const companyId = await requireActiveCompanyId();
  const requestedAmount = Number(amount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    throw new Error('Payment amount must be a valid number greater than zero.');
  }
  const cleanMethod = String(paymentMethod || 'CASH').trim() || 'CASH';
  const purchaseRef = companyDoc(companyId, 'purchases', String(purchaseId));

  // M9: Atomic transaction for supplier due payment
  const result = await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(purchaseRef);
    if (!snap.exists()) {
      throw new Error('Purchase record not found.');
    }
    const purchase = snap.data();
    const prevDue = Number(purchase.due) || 0;
    const prevPaid = Number(purchase.paid) || 0;
    if (prevDue <= 0) {
      throw new Error('This purchase has no remaining due balance.');
    }

    const payAmount = Math.round(Math.min(requestedAmount, prevDue) * 100) / 100;
    const updatedPaid = Math.round((prevPaid + payAmount) * 100) / 100;
    const updatedDue = Math.max(0, Math.round((prevDue - payAmount) * 100) / 100);
    const nowIso = new Date().toISOString();
    const payments = Array.isArray(purchase.payments) ? [...purchase.payments] : [];
    payments.push({
      id: `ppay-${Date.now()}`,
      amount: payAmount,
      paymentMethod: cleanMethod,
      date: nowIso,
      createdAt: nowIso,
    });

    transaction.update(purchaseRef, {
      paid: updatedPaid,
      due: updatedDue,
      payments,
      updatedAt: serverTimestamp(),
    });

    return {
      id: purchaseId,
      ...purchase,
      paid: updatedPaid,
      due: updatedDue,
      payments,
    };
  });

  invalidateCompanyCache(companyId, ['purchases']);
  return serializeDoc(result);
};

// 12. COMPANY BACKUP & RESTORE (100% Tenant-Isolated JSON Export/Import)
const BACKUP_COLLECTIONS = [
  'shops',
  'categories',
  'products',
  'customers',
  'sales',
  'expenses',
  'suppliers',
  'purchases',
  'paymentMethods',
  'settings',
  'staff',
  'counters',
] as const;

export const firestoreExportCompanyBackup = async () => {
  const companyId = await requireActiveCompanyId();
  const company = await firestoreGetCompany();

  const collectionsData: Record<string, any[]> = {};
  for (const colName of BACKUP_COLLECTIONS) {
    const snap = await getDocs(companyCol(companyId, colName));
    collectionsData[colName] = snap.docs.map((d) => serializeDoc(d));
  }

  return {
    version: '2.3',
    exportedAt: new Date().toISOString(),
    companyName: company?.name || 'My Company',
    collections: collectionsData,
  };
};

const TIMESTAMP_FIELDS = ['createdAt', 'updatedAt', 'returnedAt'] as const;

const toFirestoreTimestampIfIso = (val: any): any => {
  if (typeof val !== 'string' || !val.trim()) return val;
  const parsed = new Date(val);
  if (isNaN(parsed.getTime())) return val;
  return Timestamp.fromDate(parsed);
};

export const firestoreImportCompanyBackup = async (backupPayload: any) => {
  const companyId = await requireActiveCompanyId();
  if (!backupPayload || typeof backupPayload !== 'object' || !backupPayload.collections) {
    throw new Error('Invalid backup file format. Missing "collections" object.');
  }

  let restoredCount = 0;
  const ops: { ref: DocumentReference; data: any }[] = [];

  for (const colName of BACKUP_COLLECTIONS) {
    const rows = backupPayload.collections[colName];
    if (!Array.isArray(rows)) continue;

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const rawId = row.id ? String(row.id).trim() : '';
      if (rawId && (rawId.includes('/') || rawId === '.' || rawId === '..')) {
        throw new Error(`Invalid document ID "${rawId}" in collection "${colName}".`);
      }
      const docId = rawId || doc(companyCol(companyId, colName)).id;

      const restoredRow: any = { ...row };
      // H7: Restore historical ISO timestamps as real Firestore Timestamps instead of deleting createdAt
      for (const field of TIMESTAMP_FIELDS) {
        if (restoredRow[field] !== undefined && restoredRow[field] !== null) {
          restoredRow[field] = toFirestoreTimestampIfIso(restoredRow[field]);
        }
      }

      const cleaned = cleanFirestoreData({
        ...restoredRow,
        companyId,
        updatedAt: serverTimestamp(),
      });
      if (colName !== 'sales' && colName !== 'purchases' && colName !== 'paymentMethods') {
        delete cleaned.id;
      }
      ops.push({
        ref: companyDoc(companyId, colName, docId),
        data: cleaned,
      });
    }
  }

  // Commit in chunks of 400 to stay safely below Firestore's 500-op batch limit
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      batch.set(op.ref, op.data, { merge: true });
      restoredCount += 1;
    }
    await batch.commit();
  }

  clearAllCompanyReadCache();
  return { restoredCount };
};
