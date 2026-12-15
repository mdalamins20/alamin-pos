import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import {
  firestoreGetCompany,
  firestoreUpdateCompany,
  firestoreGetProducts,
  firestoreGetProductByBarcode,
  firestoreCreateProduct,
  firestoreUpdateProduct,
  firestoreAdjustProductStock,
  firestoreDeleteProduct,
  firestoreGetCustomers,
  firestoreGetCustomer,
  firestoreCreateCustomer,
  firestoreUpdateCustomer,
  firestoreDeleteCustomer,
  firestoreGetCategories,
  firestoreCreateCategory,
  firestoreUpdateCategory,
  firestoreDeleteCategory,
  firestoreGetShops,
  firestoreCreateShop,
  firestoreUpdateShop,
  firestoreDeleteShop,
  firestoreGetUsers,
  firestoreCreateUser,
  firestoreUpdateUser,
  firestoreDeleteUser,
  firestoreSetUserTarget,
  firestoreGetAuthProfile,
  firestoreGetPaymentMethods,
  firestoreCreatePaymentMethod,
  firestoreUpdatePaymentMethod,
  firestoreDeletePaymentMethod,
  firestoreGetExpenses,
  firestoreCreateExpense,
  firestoreUpdateExpense,
  firestoreDeleteExpense,
  firestoreCreateSale,
  firestoreGetSales,
  firestoreGetDues,
  firestorePayDue,
  firestoreReturnSale,
  firestoreGetDashboardStats,
  firestoreGetSalesReport,
  firestoreGetSettings,
  firestoreUpdateSettings,
  firestoreGetSuppliers,
  firestoreCreateSupplier,
  firestoreUpdateSupplier,
  firestoreDeleteSupplier,
  firestoreGetPurchases,
  firestoreCreatePurchase,
  firestorePayPurchaseDue,
} from '../lib/firebase/firestoreService';

type QueryFilter = void | Record<string, any> | string;
type IdType = string | number | undefined;

const extractShopId = (arg: QueryFilter): string | undefined => {
  if (!arg) return undefined;
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'object' && arg !== null && 'shopId' in arg) {
    return String((arg as any).shopId);
  }
  return undefined;
};

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: fakeBaseQuery(),
  keepUnusedDataFor: 1800,
  refetchOnFocus: false,
  refetchOnReconnect: false,
  refetchOnMountOrArgChange: false,
  tagTypes: [
    'Product',
    'Customer',
    'Category',
    'Sale',
    'Purchase',
    'Dashboard',
    'Setting',
    'User',
    'Shop',
    'PaymentMethod',
    'Expenses',
    'Supplier',
    'AuthProfile',
    'Company',
  ],
  endpoints: (builder) => ({
    // PRODUCTS
    getProducts: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetProducts(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading products' } };
        }
      },
      providesTags: ['Product'],
    }),
    getProductByBarcode: builder.query<any, string>({
      queryFn: async (barcode) => {
        try {
          const data = await firestoreGetProductByBarcode(barcode);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Product not found' } };
        }
      },
    }),
    createProduct: builder.mutation<any, any>({
      queryFn: async (productData) => {
        try {
          const data = await firestoreCreateProduct(productData);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating product' } };
        }
      },
      invalidatesTags: ['Product'],
    }),
    updateProduct: builder.mutation<any, { id: IdType; [key: string]: any }>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateProduct(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating product' } };
        }
      },
      invalidatesTags: ['Product'],
    }),
    adjustProductStock: builder.mutation<any, { id: IdType; delta: number; reason?: string }>({
      queryFn: async ({ id, delta, reason }) => {
        try {
          const data = await firestoreAdjustProductStock(String(id), delta, reason);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error adjusting stock' } };
        }
      },
      invalidatesTags: ['Product', 'Dashboard'],
    }),
    deleteProduct: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteProduct(String(id));
          return { data: { success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting product' } };
        }
      },
      invalidatesTags: ['Product'],
    }),

    // CUSTOMERS
    getCustomers: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetCustomers(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading customers' } };
        }
      },
      providesTags: ['Customer'],
    }),
    getCustomer: builder.query<any, IdType>({
      queryFn: async (id) => {
        try {
          let cust = await firestoreGetCustomer(String(id));
          if (!cust) {
            const customers = await firestoreGetCustomers();
            cust = customers.find((c) => String(c.id) === String(id)) || null;
          }
          if (!cust) return { data: null };
          const sales = await firestoreGetSales();
          const custSales = sales.filter((s) => String(s.customerId) === String(id));
          return { data: { ...cust, sales: custSales } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading customer' } };
        }
      },
      providesTags: (result, error, id) => ['Customer', 'Sale', { type: 'Customer', id: String(id) }],
    }),
    createCustomer: builder.mutation<any, any>({
      queryFn: async (custData) => {
        try {
          const data = await firestoreCreateCustomer(custData);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating customer' } };
        }
      },
      invalidatesTags: ['Customer'],
    }),
    updateCustomer: builder.mutation<any, { id: IdType; [key: string]: any }>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateCustomer(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating customer' } };
        }
      },
      invalidatesTags: ['Customer'],
    }),
    deleteCustomer: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteCustomer(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting customer' } };
        }
      },
      invalidatesTags: ['Customer'],
    }),

    // CATEGORIES
    getCategories: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetCategories(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading categories' } };
        }
      },
      providesTags: ['Category'],
    }),
    createCategory: builder.mutation<any, any>({
      queryFn: async (catData) => {
        try {
          const data = await firestoreCreateCategory(catData);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating category' } };
        }
      },
      invalidatesTags: ['Category'],
    }),
    updateCategory: builder.mutation<any, { id: IdType; [key: string]: any }>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateCategory(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating category' } };
        }
      },
      invalidatesTags: ['Category'],
    }),
    deleteCategory: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteCategory(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting category' } };
        }
      },
      invalidatesTags: ['Category'],
    }),

    // SALES & CHECKOUT
    createSale: builder.mutation<any, any>({
      queryFn: async (saleData) => {
        try {
          const data = await firestoreCreateSale(saleData);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating sale' } };
        }
      },
      invalidatesTags: ['Sale', 'Product', 'Customer', 'Dashboard'],
    }),
    getSales: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetSales(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading sales' } };
        }
      },
      providesTags: ['Sale'],
    }),
    getUserSales: builder.query<any, IdType>({
      queryFn: async (userId) => {
        try {
          const sales = await firestoreGetSales();
          const filtered = sales.filter((s) => String(s.sellerId) === String(userId));
          return { data: filtered };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading user sales' } };
        }
      },
      providesTags: ['Sale'],
    }),
    getSalesReport: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetSalesReport(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading sales report' } };
        }
      },
      providesTags: ['Sale'],
    }),
    getDashboardData: builder.query<any, any>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const startDate = typeof arg === 'object' ? arg?.startDate : undefined;
          const endDate = typeof arg === 'object' ? arg?.endDate : undefined;
          const data = await firestoreGetDashboardStats(shopId, startDate, endDate);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading dashboard stats' } };
        }
      },
      providesTags: ['Dashboard', 'Sale', 'Product', 'Expenses', 'Purchase'],
    }),
    getDues: builder.query<any, QueryFilter>({
      queryFn: async (arg) => {
        try {
          const shopId = extractShopId(arg);
          const data = await firestoreGetDues(shopId);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading dues' } };
        }
      },
      providesTags: ['Sale', 'Customer'],
    }),
    payDue: builder.mutation<any, { id: IdType; amount: number; paymentMethod: string }>({
      queryFn: async ({ id, amount, paymentMethod }) => {
        try {
          const data = await firestorePayDue(String(id), amount, paymentMethod);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error processing payment' } };
        }
      },
      invalidatesTags: ['Sale', 'Customer', 'Dashboard'],
    }),
    returnSale: builder.mutation<any, { id: IdType; reason?: string }>({
      queryFn: async ({ id, reason }) => {
        try {
          const data = await firestoreReturnSale(String(id), reason);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error returning sale' } };
        }
      },
      invalidatesTags: ['Sale', 'Product', 'Customer', 'Dashboard'],
    }),

    // SETTINGS
    getSettings: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetSettings();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading settings' } };
        }
      },
      providesTags: ['Setting'],
    }),
    updateSettings: builder.mutation<any, Record<string, any>>({
      queryFn: async (body) => {
        try {
          const data = await firestoreUpdateSettings(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error saving settings' } };
        }
      },
      invalidatesTags: ['Setting', 'Company', 'AuthProfile'],
    }),

    // COMPANY (Tenant Profile)
    getCompany: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetCompany();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading company' } };
        }
      },
      providesTags: ['Company'],
    }),
    updateCompany: builder.mutation<any, Record<string, any>>({
      queryFn: async (body) => {
        try {
          const data = await firestoreUpdateCompany(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating company' } };
        }
      },
      invalidatesTags: ['Company', 'AuthProfile', 'Setting'],
    }),

    // SHOPS & USERS
    getShops: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetShops();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading shops' } };
        }
      },
      providesTags: ['Shop'],
    }),
    getShopById: builder.query<any, IdType>({
      queryFn: async (id) => {
        try {
          const shops = await firestoreGetShops();
          return { data: shops.find((s) => String(s.id) === String(id)) || shops[0] };
        } catch (e: any) {
          return { error: { message: e?.message || 'Shop not found' } };
        }
      },
      providesTags: ['Shop'],
    }),
    createShop: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreateShop(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating shop' } };
        }
      },
      invalidatesTags: ['Shop'],
    }),
    updateShop: builder.mutation<any, any>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateShop(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating shop' } };
        }
      },
      invalidatesTags: ['Shop'],
    }),
    deleteShop: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteShop(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting shop' } };
        }
      },
      invalidatesTags: ['Shop'],
    }),
    getUsers: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetUsers();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading users' } };
        }
      },
      providesTags: ['User'],
    }),
    getUser: builder.query<any, IdType>({
      queryFn: async (id) => {
        try {
          const users = await firestoreGetUsers();
          return { data: users.find((u) => String(u.id) === String(id)) || users[0] };
        } catch (e: any) {
          return { error: { message: e?.message || 'User not found' } };
        }
      },
      providesTags: ['User'],
    }),
    getRoles: builder.query<any, QueryFilter>({
      queryFn: async () => {
        return {
          data: [
            { id: 1, name: 'ADMIN', description: 'System Administrator' },
            { id: 2, name: 'MANAGER', description: 'Branch Manager' },
            { id: 3, name: 'CASHIER', description: 'Point of Sale Cashier' },
          ],
        };
      },
    }),
    setUserTarget: builder.mutation<any, any>({
      queryFn: async ({ userId, target, month, year }) => {
        try {
          const data = await firestoreSetUserTarget(String(userId), target, month, year);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error setting target' } };
        }
      },
      invalidatesTags: ['User'],
    }),
    createUser: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreateUser(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating user' } };
        }
      },
      invalidatesTags: ['User'],
    }),
    updateUser: builder.mutation<any, any>({
      queryFn: async ({ id, ...body }) => {
        try {
          const data = await firestoreUpdateUser(String(id), body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating user' } };
        }
      },
      invalidatesTags: ['User', 'AuthProfile'],
    }),
    deleteUser: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteUser(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting user' } };
        }
      },
      invalidatesTags: ['User'],
    }),
    getAuthProfile: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetAuthProfile();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading profile' } };
        }
      },
      providesTags: ['AuthProfile'],
    }),

    // PAYMENT METHODS
    getPaymentMethods: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetPaymentMethods();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading payment methods' } };
        }
      },
      providesTags: ['PaymentMethod'],
    }),
    createPaymentMethod: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreatePaymentMethod(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating payment method' } };
        }
      },
      invalidatesTags: ['PaymentMethod'],
    }),
    updatePaymentMethod: builder.mutation<any, any>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdatePaymentMethod(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating payment method' } };
        }
      },
      invalidatesTags: ['PaymentMethod'],
    }),
    deletePaymentMethod: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeletePaymentMethod(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting payment method' } };
        }
      },
      invalidatesTags: ['PaymentMethod'],
    }),

    // EXPENSES
    getExpenses: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetExpenses();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading expenses' } };
        }
      },
      providesTags: ['Expenses'],
    }),
    createExpense: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreateExpense(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error recording expense' } };
        }
      },
      invalidatesTags: ['Expenses', 'Dashboard'],
    }),
    updateExpense: builder.mutation<any, { id: IdType; [key: string]: any }>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateExpense(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating expense' } };
        }
      },
      invalidatesTags: ['Expenses', 'Dashboard'],
    }),
    deleteExpense: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteExpense(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting expense' } };
        }
      },
      invalidatesTags: ['Expenses', 'Dashboard'],
    }),

    // PURCHASES & SUPPLIERS
    getPurchases: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetPurchases();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading purchases' } };
        }
      },
      providesTags: ['Purchase'],
    }),
    createPurchase: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreatePurchase(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating purchase' } };
        }
      },
      invalidatesTags: ['Purchase', 'Product', 'Dashboard'],
    }),
    getSuppliers: builder.query<any, QueryFilter>({
      queryFn: async () => {
        try {
          const data = await firestoreGetSuppliers();
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error loading suppliers' } };
        }
      },
      providesTags: ['Supplier'],
    }),
    createSupplier: builder.mutation<any, any>({
      queryFn: async (body) => {
        try {
          const data = await firestoreCreateSupplier(body);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error creating supplier' } };
        }
      },
      invalidatesTags: ['Supplier'],
    }),
    updateSupplier: builder.mutation<any, { id: IdType; [key: string]: any }>({
      queryFn: async ({ id, ...patch }) => {
        try {
          const data = await firestoreUpdateSupplier(String(id), patch);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error updating supplier' } };
        }
      },
      invalidatesTags: ['Supplier', 'Purchase'],
    }),
    deleteSupplier: builder.mutation<any, IdType>({
      queryFn: async (id) => {
        try {
          await firestoreDeleteSupplier(String(id));
          return { data: { id, success: true } };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error deleting supplier' } };
        }
      },
      invalidatesTags: ['Supplier'],
    }),
    payPurchaseDue: builder.mutation<any, any>({
      queryFn: async ({ id, amount, paymentMethod }) => {
        try {
          const data = await firestorePayPurchaseDue(String(id), amount, paymentMethod);
          return { data };
        } catch (e: any) {
          return { error: { message: e?.message || 'Error paying purchase due' } };
        }
      },
      invalidatesTags: ['Purchase', 'Supplier', 'Dashboard'],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetCustomersQuery,
  useGetCustomerQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useLazyGetProductByBarcodeQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useAdjustProductStockMutation,
  useDeleteProductMutation,
  useCreateSaleMutation,
  useGetDashboardDataQuery,
  useGetSalesReportQuery,
  useGetDuesQuery,
  usePayDueMutation,
  useReturnSaleMutation,
  useGetSettingsQuery,
  useUpdateSettingsMutation,
  useGetUsersQuery,
  useGetUserQuery,
  useSetUserTargetMutation,
  useGetRolesQuery,
  useGetShopsQuery,
  useCreateShopMutation,
  useUpdateShopMutation,
  useDeleteShopMutation,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useGetAuthProfileQuery,
  useGetShopByIdQuery,
  useGetPaymentMethodsQuery,
  useCreatePaymentMethodMutation,
  useUpdatePaymentMethodMutation,
  useDeletePaymentMethodMutation,
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
  useGetPurchasesQuery,
  useCreatePurchaseMutation,
  useGetSuppliersQuery,
  useCreateSupplierMutation,
  useUpdateSupplierMutation,
  useDeleteSupplierMutation,
  usePayPurchaseDueMutation,
  useGetSalesQuery,
  useGetUserSalesQuery,
  useGetCompanyQuery,
  useUpdateCompanyMutation,
} = apiSlice;
