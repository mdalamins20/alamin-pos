export interface Company {
  id: string;
  name: string;
  ownerId: string;
  ownerName?: string;
  ownerEmail?: string;
  phone?: string;
  address?: string;
  logo?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Shop {
  id: string;
  companyId?: string;
  name: string;
  address?: string;
  phone?: string;
  phone2?: string;
  email?: string;
  logo?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface User {
  id: string;
  name: string;
  email: string;
  companyId?: string;
  companyName?: string;
  isOwner?: boolean;
  roleId?: number;
  role: any;
  shopId?: string;
  profilePicture?: string;
  salesTarget?: number;
  permissions?: any;
  createdAt?: any;
}

export interface Category {
  id: string;
  name: string;
  description?: string;
  shopId?: string;
}

export interface Brand {
  id: string;
  name: string;
  description?: string;
  shopId?: string;
}

export interface Product {
  id: string;
  name: string;
  image?: string;
  barcode?: string;
  purchasePrice: number;
  sellingPrice: number;
  minPrice?: number;
  maxPrice?: number;
  stock: number;
  categoryId?: string;
  categoryName?: string;
  category?: Category;
  brandId?: string;
  brandName?: string;
  brand?: Brand;
  shopId: string;
  colorVariant?: string;
  sizeVariant?: string;
  fabricType?: string;
  woodType?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  phone2?: string;
  address?: string;
  totalDue?: number;
  loyaltyPoints?: number;
  shopId?: string;
  createdAt?: any;
}

export interface SaleItem {
  productId?: string;
  name: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  purchasePrice?: number;
  total: number;
}

export interface PaymentRecord {
  id?: string;
  amount: number;
  paymentMethod: string;
  date: any;
  note?: string;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  shopId: string;
  shop?: Shop;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customer?: any;
  sellerId?: string;
  sellerName?: string;
  user?: any;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  vat: number;
  netTotal: number;
  paid: number;
  due: number;
  paymentMethod: string;
  status: 'COMPLETED' | 'HOLD' | 'RETURNED';
  deliveryStatus?: 'PENDING' | 'DELIVERED';
  deliveryDate?: any;
  payments?: PaymentRecord[];
  createdAt: any;
  updatedAt?: any;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  description?: string;
  shopId: string;
  date: any;
  createdAt?: any;
}

export interface PaymentMethod {
  id: string;
  name: string;
  isActive: boolean;
}

export interface Setting {
  id?: string;
  key: string;
  value: string;
  shopId?: string;
}
