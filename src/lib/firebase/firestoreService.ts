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
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './config';
import {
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

// Helper to convert Firestore Timestamps into serializable ISO strings
export const serializeDoc = <T = any>(d: any): T => {
  if (!d) return d;
  const data = typeof d.data === 'function' ? d.data() : d;
  const id = d.id || data.id;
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
        result[key] = val.map((item) => (typeof item === 'object' ? serializeDoc(item) : item));
      }
    }
  }
  return result as T;
};

// 1. PRODUCTS (100% Dynamic Firestore)
export const firestoreGetProducts = async (shopId?: string): Promise<Product[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'products'), where('shopId', '==', shopId))
      : collection(db, 'products');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc<Product>(d));
  } catch (e) {
    console.error('Error fetching products from Firestore:', e);
    return [];
  }
};

export const firestoreGetProductByBarcode = async (barcode: string, shopId?: string): Promise<Product | null> => {
  try {
    const q = shopId
      ? query(collection(db, 'products'), where('barcode', '==', barcode), where('shopId', '==', shopId))
      : query(collection(db, 'products'), where('barcode', '==', barcode));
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
  const docRef = await addDoc(collection(db, 'products'), {
    ...productData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { ...productData, id: docRef.id } as Product;
};

export const firestoreUpdateProduct = async (id: string, patch: Partial<Product>): Promise<Product> => {
  const productRef = doc(db, 'products', id);
  await updateDoc(productRef, {
    ...patch,
    updatedAt: serverTimestamp(),
  });
  const updatedDoc = await getDoc(productRef);
  return { id, ...(updatedDoc.data() as any) } as Product;
};

export const firestoreDeleteProduct = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'products', id));
  return true;
};

// 2. CUSTOMERS (100% Dynamic Firestore)
export const firestoreGetCustomers = async (shopId?: string): Promise<Customer[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'customers'), where('shopId', '==', shopId))
      : collection(db, 'customers');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc<Customer>(d));
  } catch (e) {
    console.error('Error fetching customers from Firestore:', e);
    return [];
  }
};

export const firestoreCreateCustomer = async (custData: Omit<Customer, 'id'>): Promise<Customer> => {
  const docRef = await addDoc(collection(db, 'customers'), {
    ...custData,
    totalDue: custData.totalDue || 0,
    loyaltyPoints: custData.loyaltyPoints || 0,
    createdAt: serverTimestamp(),
  });
  return { ...custData, id: docRef.id } as Customer;
};

// 3. CATEGORIES (100% Dynamic Firestore)
export const firestoreGetCategories = async (shopId?: string): Promise<Category[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'categories'), where('shopId', '==', shopId))
      : collection(db, 'categories');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc<Category>(d));
  } catch (e) {
    console.error('Error fetching categories from Firestore:', e);
    return [];
  }
};

export const firestoreCreateCategory = async (catData: Omit<Category, 'id'>): Promise<Category> => {
  const docRef = await addDoc(collection(db, 'categories'), {
    ...catData,
    createdAt: serverTimestamp(),
  });
  return { ...catData, id: docRef.id } as Category;
};

export const firestoreUpdateCategory = async (id: string, patch: Partial<Category>): Promise<Category> => {
  const catRef = doc(db, 'categories', id);
  await updateDoc(catRef, { ...patch, updatedAt: serverTimestamp() });
  const snap = await getDoc(catRef);
  return serializeDoc<Category>(snap);
};

export const firestoreDeleteCategory = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'categories', id));
  return true;
};

// 4. SHOPS (100% Dynamic Firestore)
export const firestoreGetShops = async (): Promise<Shop[]> => {
  try {
    const snapshot = await getDocs(collection(db, 'shops'));
    return snapshot.docs.map((d) => serializeDoc<Shop>(d));
  } catch (e) {
    console.error('Error fetching shops from Firestore:', e);
    return [];
  }
};

export const firestoreCreateShop = async (shopData: Omit<Shop, 'id'>): Promise<Shop> => {
  const docRef = await addDoc(collection(db, 'shops'), {
    ...shopData,
    createdAt: serverTimestamp(),
  });
  return { ...shopData, id: docRef.id } as Shop;
};

export const firestoreUpdateShop = async (id: string, patch: Partial<Shop>): Promise<Shop> => {
  const shopRef = doc(db, 'shops', id);
  await updateDoc(shopRef, { ...patch, updatedAt: serverTimestamp() });
  const updated = await getDoc(shopRef);
  return { id, ...(updated.data() as any) } as Shop;
};

export const firestoreDeleteShop = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'shops', id));
  return true;
};

// 5. USERS & REAL AUTH PROFILE (100% Dynamic Firestore)
export const firestoreGetUsers = async (): Promise<User[]> => {
  try {
    const snapshot = await getDocs(collection(db, 'users'));
    return snapshot.docs.map((d) => serializeDoc<User>(d));
  } catch (e) {
    console.error('Error fetching users from Firestore:', e);
    return [];
  }
};

const parseUserPayload = (userData: any): any => {
  if (typeof FormData !== 'undefined' && userData instanceof FormData) {
    const obj: any = {};
    userData.forEach((value, key) => {
      if (key === 'permissions') {
        try { obj[key] = JSON.parse(value as string); } catch { obj[key] = value; }
      } else if (key !== 'profilePicture' && key !== 'password') {
        obj[key] = value;
      }
    });
    return obj;
  }
  return { ...userData };
};

export const firestoreCreateUser = async (userData: any): Promise<User> => {
  const parsed = parseUserPayload(userData);
  const userRef = doc(collection(db, 'users'));
  const finalUser = {
    ...parsed,
    id: parsed.id || userRef.id,
    roleId: parsed.roleId ? Number(parsed.roleId) : 1,
    role: typeof parsed.role === 'object' ? parsed.role : { id: 1, name: parsed.role || 'Admin' },
    createdAt: serverTimestamp(),
  };
  await setDoc(userRef, finalUser);
  return serializeDoc<User>(finalUser);
};

export const firestoreUpdateUser = async (id: string, userData: any): Promise<User> => {
  const parsed = parseUserPayload(userData?.formData || userData);
  const userRef = doc(db, 'users', id);
  await updateDoc(userRef, {
    ...parsed,
    updatedAt: serverTimestamp(),
  });
  const snap = await getDoc(userRef);
  return serializeDoc<User>(snap);
};

export const firestoreDeleteUser = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'users', id));
  return true;
};

export const firestoreSetUserTarget = async (userId: string, target: number, month?: number, year?: number): Promise<any> => {
  const userRef = doc(db, 'users', userId);
  const updateData: any = {
    salesTarget: target,
    updatedAt: serverTimestamp(),
  };
  if (month && year) {
    updateData[`target_${year}_${month}`] = target;
  }
  await updateDoc(userRef, updateData);
  const snap = await getDoc(userRef);
  return serializeDoc(snap);
};

export const firestoreGetAuthProfile = async (): Promise<User> => {
  try {
    const currentUser = auth.currentUser;
    if (currentUser) {
      const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        return {
          id: currentUser.uid,
          ...data,
          role: typeof data.role === 'object' ? data.role : { id: 1, name: data.role || 'Admin' },
        } as User;
      }
    }

    // Check users collection in Firestore
    const users = await firestoreGetUsers();
    if (users.length > 0) {
      const firstUser = users[0];
      return {
        ...firstUser,
        role: typeof firstUser.role === 'object' ? firstUser.role : { id: 1, name: firstUser.role || 'Admin' },
      };
    }
  } catch (e) {
    console.error('Error loading auth profile:', e);
  }

  // Real Super Admin Profile Fallback
  const storedEmail = typeof window !== 'undefined' ? localStorage.getItem('user_email') || '' : '';
  return {
    id: 'admin',
    name: 'Muhammad Al-amin',
    email: storedEmail,
    roleId: 1,
    role: { id: 1, name: 'Admin' },
    salesTarget: 1000000,
  };
};

// 6. PAYMENT METHODS (100% Dynamic Firestore)
export const firestoreGetPaymentMethods = async (): Promise<PaymentMethod[]> => {
  try {
    const snapshot = await getDocs(collection(db, 'paymentMethods'));
    if (snapshot.empty) {
      const defaults: PaymentMethod[] = [
        { id: 'pm-cash', name: 'CASH', isActive: true },
        { id: 'pm-bkash', name: 'BKASH', isActive: true },
        { id: 'pm-nagad', name: 'NAGAD', isActive: true },
        { id: 'pm-card', name: 'CARD', isActive: true },
      ];
      for (const pm of defaults) {
        await setDoc(doc(db, 'paymentMethods', pm.id), pm);
      }
      return defaults;
    }
    return snapshot.docs.map((d) => serializeDoc<PaymentMethod>(d));
  } catch {
    return [
      { id: 'pm-cash', name: 'CASH', isActive: true },
      { id: 'pm-bkash', name: 'BKASH', isActive: true },
      { id: 'pm-nagad', name: 'NAGAD', isActive: true },
      { id: 'pm-card', name: 'CARD', isActive: true },
    ];
  }
};

export const firestoreCreatePaymentMethod = async (pmData: any): Promise<PaymentMethod> => {
  const docRef = await addDoc(collection(db, 'paymentMethods'), {
    ...pmData,
    isActive: pmData.isActive !== false,
    createdAt: serverTimestamp(),
  });
  return { ...pmData, id: docRef.id };
};

export const firestoreUpdatePaymentMethod = async (id: string, patch: Partial<PaymentMethod>): Promise<PaymentMethod> => {
  const pmRef = doc(db, 'paymentMethods', id);
  await updateDoc(pmRef, { ...patch, updatedAt: serverTimestamp() });
  const snap = await getDoc(pmRef);
  return serializeDoc<PaymentMethod>(snap);
};

export const firestoreDeletePaymentMethod = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'paymentMethods', id));
  return true;
};

// 7. EXPENSES (100% Dynamic Firestore)
export const firestoreGetExpenses = async (shopId?: string): Promise<Expense[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'expenses'), where('shopId', '==', shopId))
      : collection(db, 'expenses');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc<Expense>(d));
  } catch (e) {
    console.error('Error fetching expenses from Firestore:', e);
    return [];
  }
};

export const firestoreCreateExpense = async (expData: Omit<Expense, 'id'>): Promise<Expense> => {
  const docRef = await addDoc(collection(db, 'expenses'), {
    ...expData,
    date: expData.date || new Date().toISOString(),
    createdAt: serverTimestamp(),
  });
  return { ...expData, id: docRef.id } as Expense;
};

export const firestoreDeleteExpense = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'expenses', id));
  return true;
};

// 8. SALES & CHECKOUT (ATOMIC REAL FIRESTORE TRANSACTION)
export const firestoreCreateSale = async (saleData: any): Promise<Sale> => {
  const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
  const saleRef = doc(collection(db, 'sales'));
  const saleId = saleRef.id;

  const finalSale: Sale = {
    ...saleData,
    id: saleId,
    invoiceNo,
    createdAt: new Date().toISOString(),
  };

  try {
    await runTransaction(db, async (transaction) => {
      // 1. Decrement product stocks
      for (const item of finalSale.items) {
        if (item.productId) {
          const productRef = doc(db, 'products', item.productId);
          const productSnap = await transaction.get(productRef);
          if (productSnap.exists()) {
            const currentStock = productSnap.data().stock || 0;
            transaction.update(productRef, {
              stock: Math.max(0, currentStock - item.quantity),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      // 2. Update Customer Due & Loyalty Points and attach customer info
      if (finalSale.customerId) {
        const custRef = doc(db, 'customers', finalSale.customerId);
        const custSnap = await transaction.get(custRef);
        if (custSnap.exists()) {
          const custData = custSnap.data();
          finalSale.customer = { id: custSnap.id, name: custData.name, phone: custData.phone, address: custData.address };
          if (finalSale.due > 0) {
            const currentDue = custData.totalDue || 0;
            const currentPoints = custData.loyaltyPoints || 0;
            transaction.update(custRef, {
              totalDue: currentDue + finalSale.due,
              loyaltyPoints: currentPoints + Math.floor(finalSale.paid / 100),
            });
          }
        }
      }

      // 3. Save Sale
      transaction.set(saleRef, {
        ...finalSale,
        createdAt: serverTimestamp(),
      });
    });
  } catch (e) {
    console.error('Firestore transaction failed, falling back to direct write:', e);
    await setDoc(saleRef, {
      ...finalSale,
      createdAt: serverTimestamp(),
    });
  }

  return finalSale;
};

export const firestoreGetSales = async (shopId?: string): Promise<Sale[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'sales'), where('shopId', '==', shopId))
      : collection(db, 'sales');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc<Sale>(d));
  } catch (e) {
    console.error('Error fetching sales from Firestore:', e);
    return [];
  }
};

export const firestoreGetDues = async (shopId?: string): Promise<Sale[]> => {
  const sales = await firestoreGetSales(shopId);
  return sales.filter((s) => (s.due || 0) > 0);
};

export const firestorePayDue = async (saleId: string, amount: number, paymentMethod: string): Promise<Sale | null> => {
  const saleRef = doc(db, 'sales', saleId);
  const snap = await getDoc(saleRef);
  if (!snap.exists()) return null;

  const sale = { id: snap.id, ...snap.data() } as Sale;
  const payAmount = Math.min(amount, sale.due);
  const updatedPaid = (sale.paid || 0) + payAmount;
  const updatedDue = Math.max(0, (sale.due || 0) - payAmount);

  const payments = sale.payments || [];
  payments.push({
    amount: payAmount,
    paymentMethod,
    date: new Date().toISOString(),
  });

  await updateDoc(saleRef, {
    paid: updatedPaid,
    due: updatedDue,
    payments,
  });

  // Reduce customer due
  if (sale.customerId) {
    try {
      const custRef = doc(db, 'customers', sale.customerId);
      const custSnap = await getDoc(custRef);
      if (custSnap.exists()) {
        const curDue = custSnap.data().totalDue || 0;
        await updateDoc(custRef, {
          totalDue: Math.max(0, curDue - payAmount),
        });
      }
    } catch (e) {
      console.warn('Customer due update error:', e);
    }
  }

  return { ...sale, paid: updatedPaid, due: updatedDue, payments };
};

// 9. REPORTS & DASHBOARD
export const firestoreGetDashboardStats = async (shopId?: string) => {
  const sales = await firestoreGetSales(shopId);
  const customers = await firestoreGetCustomers(shopId);
  const products = await firestoreGetProducts(shopId);

  let totalRevenue = 0;
  let totalProfit = 0;
  const dailyStats: Record<string, { date: string; revenue: number; profit: number; salesCount: number }> = {};

  sales.forEach((sale) => {
    totalRevenue += sale.netTotal || 0;
    let saleProfit = 0;
    (sale.items || []).forEach((item) => {
      const purchasePrice = item.purchasePrice || (products.find((p) => p.id === item.productId)?.purchasePrice || 0);
      const cogs = purchasePrice * item.quantity;
      saleProfit += (item.total || (item.unitPrice * item.quantity)) - cogs;
    });
    totalProfit += saleProfit;

    const dateStr = (sale.createdAt ? new Date(sale.createdAt) : new Date()).toISOString().split('T')[0];
    if (!dailyStats[dateStr]) {
      dailyStats[dateStr] = { date: dateStr, revenue: 0, profit: 0, salesCount: 0 };
    }
    dailyStats[dateStr].revenue += sale.netTotal || 0;
    dailyStats[dateStr].profit += saleProfit;
    dailyStats[dateStr].salesCount += 1;
  });

  const lowStockAlerts = products
    .filter((p) => p.stock <= 5)
    .slice(0, 5)
    .map((p) => ({
      type: 'LOW_STOCK',
      message: `${p.name} is running low on stock (${p.stock} left)`,
    }));

  return {
    totalRevenue,
    totalSales: sales.length,
    totalCustomers: customers.length,
    totalProfit,
    dailyStats: Object.values(dailyStats),
    alerts: lowStockAlerts,
  };
};

export const firestoreGetSalesReport = async (shopId?: string) => {
  return firestoreGetSales(shopId);
};

// 10. SETTINGS
export const firestoreGetSettings = async () => {
  try {
    const snap = await getDoc(doc(db, 'settings', 'general'));
    if (snap.exists()) return snap.data();
  } catch (e) {
    console.warn('Error fetching settings:', e);
  }
  return {
    appName: 'Al-amin POS',
    currency: '৳',
    vatPercent: '5',
    invoiceHeader: 'Al-amin POS Showroom',
    invoiceFooter: 'Thank you for shopping with us! Visit again.',
  };
};

export const firestoreUpdateSettings = async (body: Record<string, string>) => {
  await setDoc(doc(db, 'settings', 'general'), body, { merge: true });
  return body;
};

// 11. PURCHASES & SUPPLIERS
export const firestoreGetSuppliers = async (shopId?: string): Promise<any[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'suppliers'), where('shopId', '==', shopId))
      : collection(db, 'suppliers');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc(d));
  } catch {
    return [];
  }
};

export const firestoreCreateSupplier = async (supData: any) => {
  const docRef = await addDoc(collection(db, 'suppliers'), {
    ...supData,
    createdAt: serverTimestamp(),
  });
  return { ...supData, id: docRef.id };
};

export const firestoreUpdateSupplier = async (id: string, patch: any) => {
  const supRef = doc(db, 'suppliers', id);
  await updateDoc(supRef, { ...patch, updatedAt: serverTimestamp() });
  const snap = await getDoc(supRef);
  return serializeDoc(snap);
};

export const firestoreDeleteSupplier = async (id: string): Promise<boolean> => {
  await deleteDoc(doc(db, 'suppliers', id));
  return true;
};

export const firestoreGetPurchases = async (shopId?: string): Promise<any[]> => {
  try {
    const q = shopId
      ? query(collection(db, 'purchases'), where('shopId', '==', shopId))
      : collection(db, 'purchases');
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => serializeDoc(d));
  } catch {
    return [];
  }
};

export const firestoreCreatePurchase = async (purchaseData: any) => {
  const purchaseRef = doc(collection(db, 'purchases'));
  const purchaseId = purchaseRef.id;
  const items = purchaseData.items || [];
  const total = purchaseData.total || 0;
  const paid = purchaseData.paid || 0;
  const due = Math.max(0, total - paid);

  const finalPurchase = {
    ...purchaseData,
    id: purchaseId,
    total,
    paid,
    due,
    createdAt: new Date().toISOString(),
  };

  // Attach supplier info if available
  if (finalPurchase.supplierId) {
    try {
      const supSnap = await getDoc(doc(db, 'suppliers', String(finalPurchase.supplierId)));
      if (supSnap.exists()) {
        finalPurchase.supplier = { id: supSnap.id, ...supSnap.data() };
      }
    } catch (e) {
      console.warn('Supplier fetch error for purchase:', e);
    }
  }

  // Increment product stocks in transaction
  try {
    await runTransaction(db, async (transaction) => {
      for (const item of items) {
        if (item.productId) {
          const productRef = doc(db, 'products', String(item.productId));
          const prodSnap = await transaction.get(productRef);
          if (prodSnap.exists()) {
            const currentStock = prodSnap.data().stock || 0;
            transaction.update(productRef, {
              stock: currentStock + (Number(item.quantity) || 0),
              purchasePrice: Number(item.unitPrice) || prodSnap.data().purchasePrice,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      transaction.set(purchaseRef, {
        ...finalPurchase,
        createdAt: serverTimestamp(),
      });
    });
  } catch (e) {
    console.error('Transaction failed for purchase, falling back to direct write:', e);
    await setDoc(purchaseRef, {
      ...finalPurchase,
      createdAt: serverTimestamp(),
    });
  }

  return serializeDoc(finalPurchase);
};

export const firestorePayPurchaseDue = async (purchaseId: string, amount: number, paymentMethod: string) => {
  const purchaseRef = doc(db, 'purchases', purchaseId);
  const snap = await getDoc(purchaseRef);
  if (!snap.exists()) return null;

  const purchase = snap.data();
  const payAmount = Math.min(amount, purchase.due || 0);
  const updatedPaid = (purchase.paid || 0) + payAmount;
  const updatedDue = Math.max(0, (purchase.due || 0) - payAmount);
  const payments = purchase.payments || [];
  payments.push({
    amount: payAmount,
    paymentMethod,
    date: new Date().toISOString(),
  });

  await updateDoc(purchaseRef, {
    paid: updatedPaid,
    due: updatedDue,
    payments,
  });

  return serializeDoc({ id: purchaseId, ...purchase, paid: updatedPaid, due: updatedDue, payments });
};
