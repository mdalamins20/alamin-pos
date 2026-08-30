import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: 'http://localhost:3001', // Assuming NestJS runs on 3001
    prepareHeaders: (headers, { getState }) => {
      // We will get token from localStorage for simplicity in this example
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      if (token) {
        headers.set('authorization', `Bearer ${token}`);
      }
      const shopIds = typeof window !== 'undefined' ? localStorage.getItem('selectedShops') : null;
      if (shopIds) {
        headers.set('x-shop-ids', shopIds);
      }
      return headers;
    },
  }),
  tagTypes: ['Product', 'Customer', 'Category', 'Sale', 'Purchase', 'Dashboard', 'Setting', 'User', 'Shop', 'PaymentMethod', 'Expenses', 'Supplier', 'AuthProfile'],
  endpoints: (builder) => ({
    getProducts: builder.query({
      query: () => '/products',
      providesTags: ['Product'],
    }),
    getCustomers: builder.query({
      query: () => '/customers',
      providesTags: ['Customer'],
    }),
    getCustomer: builder.query({
      query: (id) => `/customers/${id}`,
      providesTags: (result, error, id) => [{ type: 'Customer', id }],
    }),
    createCustomer: builder.mutation({
      query: (customerData) => ({
        url: '/customers',
        method: 'POST',
        body: customerData,
      }),
      invalidatesTags: ['Customer'],
    }),
    getCategories: builder.query({
      query: () => '/categories',
      providesTags: ['Category'],
    }),
    createCategory: builder.mutation({
      query: (categoryData) => ({
        url: '/categories',
        method: 'POST',
        body: categoryData,
      }),
      invalidatesTags: ['Category'],
    }),
    updateCategory: builder.mutation({
      query: ({ id, ...patch }) => ({
        url: `/categories/${id}`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: ['Category'],
    }),
    deleteCategory: builder.mutation({
      query: (id) => ({
        url: `/categories/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Category'],
    }),
      createProduct: builder.mutation({
      query: (productData) => ({
        url: '/products',
        method: 'POST',
        body: productData,
      }),
      invalidatesTags: ['Product'],
    }),
    updateProduct: builder.mutation({
      query: ({ id, ...patch }) => ({
        url: `/products/${id}`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: ['Product'],
    }),
    deleteProduct: builder.mutation({
      query: (id) => ({
        url: `/products/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Product'],
    }),

    getSalesReport: builder.query({
      query: () => '/reports/sales',
    }),
    getProductByBarcode: builder.query({
      query: (barcode) => `/products/barcode/${barcode}`,
    }),
    createSale: builder.mutation({
      query: (saleData) => ({
        url: '/sales',
        method: 'POST',
        body: saleData,
      }),
      invalidatesTags: ['Sale', 'Product', 'Customer'],
    }),
    getSales: builder.query({
      query: () => '/sales',
      providesTags: ['Sale'],
    }),
    getUserSales: builder.query({
      query: (userId) => `/sales/user/${userId}`,
      providesTags: ['Sale'],
    }),
    getDashboardData: builder.query({
      // We can fetch different metrics or create a summary endpoint
      query: () => '/reports/sales', // Placeholder for actual dashboard endpoint
    }),
    getDues: builder.query({
      query: () => '/sales/dues',
      providesTags: ['Sale'],
    }),
    payDue: builder.mutation({
      query: ({ id, amount, paymentMethod }) => ({
        url: `/sales/${id}/pay-due`,
        method: 'PATCH',
        body: { amount, paymentMethod },
      }),
      invalidatesTags: ['Sale', 'Customer'],
    }),
    getSettings: builder.query<any, void>({
      query: () => '/settings',
      providesTags: ['Setting'],
    }),
    updateSettings: builder.mutation<any, Record<string, string>>({
      query: (body) => ({
        url: '/settings',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Setting'],
    }),
    getUsers: builder.query({
      query: () => '/users',
      providesTags: ['User'],
    }),
    getUser: builder.query({
      query: (id) => `/users/${id}`,
      providesTags: ['User'],
    }),
    setUserTarget: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/users/${id}/targets`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['User'],
    }),
    getRoles: builder.query({
      query: () => '/users/roles',
    }),
    getShops: builder.query({
      query: () => '/users/shops',
      providesTags: ['Shop'],
    }),
    getShopById: builder.query({
      query: (id) => `/users/shops/${id}`,
      providesTags: ['Shop'],
    }),
    createShop: builder.mutation({
      query: (body) => ({
        url: '/users/shops',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Shop'],
    }),
    updateShop: builder.mutation({
      query: (arg) => {
        if (arg instanceof FormData) {
          return {
            url: `/users/shops/${arg.get('id')}`,
            method: 'POST',
            body: arg,
          };
        }
        const { id, ...body } = arg;
        return {
          url: `/users/shops/${id}`,
          method: 'POST',
          body,
        };
      },
      invalidatesTags: ['Shop'],
    }),
    deleteShop: builder.mutation({
      query: (id) => ({
        url: `/users/shops/${id}/delete`,
        method: 'POST',
      }),
      invalidatesTags: ['Shop'],
    }),
    createUser: builder.mutation({
      query: (body) => ({
        url: '/users',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['User'],
    }),
    updateUser: builder.mutation({
      query: ({ id, formData }) => ({
        url: `/users/${id}`,
        method: 'POST', // We use POST for update with multer usually if it's setup as POST
        body: formData,
      }),
      invalidatesTags: ['User', 'AuthProfile'],
    }),
    deleteUser: builder.mutation({
      query: (id) => ({
        url: `/users/${id}/delete`,
        method: 'POST',
      }),
      invalidatesTags: ['User'],
    }),
    getAuthProfile: builder.query({
      query: () => '/auth/profile',
      providesTags: ['AuthProfile'],
    }),
    getPaymentMethods: builder.query({
      query: () => '/payment-methods',
      providesTags: ['PaymentMethod'],
    }),
    createPaymentMethod: builder.mutation({
      query: (body) => ({
        url: '/payment-methods',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['PaymentMethod'],
    }),
    updatePaymentMethod: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/payment-methods/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['PaymentMethod'],
    }),
    deletePaymentMethod: builder.mutation({
      query: (id) => ({
        url: `/payment-methods/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['PaymentMethod'],
    }),
    getExpenses: builder.query<any, void>({
      query: () => '/expenses',
      providesTags: ['Expenses'],
    }),
    createExpense: builder.mutation<any, Partial<any>>({
      query: (body) => ({
        url: '/expenses',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Expenses'],
    }),
    deleteExpense: builder.mutation<any, number>({
      query: (id) => ({
        url: `/expenses/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Expenses'],
    }),
    getPurchases: builder.query({
      query: () => '/purchases',
      providesTags: ['Purchase'],
    }),
    createPurchase: builder.mutation({
      query: (body) => ({
        url: '/purchases',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Purchase', 'Product'],
    }),
    getSuppliers: builder.query({
      query: () => '/suppliers',
      providesTags: ['Supplier'],
    }),
    payPurchaseDue: builder.mutation({
      query: ({ id, amount, paymentMethod }) => ({
        url: `/purchases/${id}/pay-due`,
        method: 'PATCH',
        body: { amount, paymentMethod },
      }),
      invalidatesTags: ['Purchase', 'Supplier'],
    }),
    createSupplier: builder.mutation({
      query: (body) => ({
        url: '/suppliers',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Supplier'],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetCustomersQuery,
  useGetCustomerQuery,
  useCreateCustomerMutation,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useLazyGetProductByBarcodeQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,

  useCreateSaleMutation,
  useGetDashboardDataQuery,
  useGetSalesReportQuery,
  useGetDuesQuery,
  usePayDueMutation,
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
  useDeleteExpenseMutation,
  useGetPurchasesQuery,
  useCreatePurchaseMutation,
  useGetSuppliersQuery,
  useCreateSupplierMutation,
  usePayPurchaseDueMutation,
  useGetSalesQuery,
  useGetUserSalesQuery,
} = apiSlice;
