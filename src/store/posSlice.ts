import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';

export interface CartItem {
  id: string | number;
  productId?: string | number;
  customName?: string;
  name: string;
  price: number;
  minPrice: number;
  maxPrice: number;
  quantity: number;
  stock: number;
  shopId?: string;
}

interface POSState {
  cart: CartItem[];
  discount: number;
  vat: number; // VAT percentage (0..100)
  deliveryCharge: number;
  loyaltyPointsToRedeem: number;
  selectedShops: string[];
  activeSellingShopId: string;
  holdSales: { id: string; cart: CartItem[] }[];
}

const initialState: POSState = {
  cart: [],
  discount: 0,
  vat: 0,
  deliveryCharge: 0,
  loyaltyPointsToRedeem: 0,
  selectedShops: [],
  activeSellingShopId: '',
  holdSales: [],
};

const posSlice = createSlice({
  name: 'pos',
  initialState,
  reducers: {
    addToCart(state, action: PayloadAction<CartItem>) {
      const existing = state.cart.find((item) => String(item.id) === String(action.payload.id));
      const addQty = Math.max(1, Number(action.payload.quantity) || 1);
      if (existing) {
        if (existing.quantity + addQty > existing.stock) {
          toast.error('Cannot add more than available stock.');
        } else {
          existing.quantity += addQty;
        }
      } else {
        if (addQty > action.payload.stock) {
          toast.error('Cannot add more than available stock.');
        } else {
          state.cart.push({
            ...action.payload,
            price: Math.max(0, Number(action.payload.price) || 0),
            quantity: addQty,
          });
        }
      }
    },
    updateCartItemQuantity(state, action: PayloadAction<{ id: string | number; delta: number }>) {
      const item = state.cart.find((i) => String(i.id) === String(action.payload.id));
      if (!item) return;
      const nextQty = item.quantity + action.payload.delta;
      if (nextQty <= 0) {
        state.cart = state.cart.filter((i) => String(i.id) !== String(action.payload.id));
      } else if (nextQty > item.stock) {
        toast.error(`Only ${item.stock} available in stock.`);
      } else {
        item.quantity = nextQty;
      }
    },
    removeFromCart(state, action: PayloadAction<string | number>) {
      state.cart = state.cart.filter((item) => String(item.id) !== String(action.payload));
    },
    updateCartItemPrice(state, action: PayloadAction<{ id: string | number; price: number }>) {
      const item = state.cart.find((i) => String(i.id) === String(action.payload.id));
      if (item) {
        item.price = Math.max(0, Number(action.payload.price) || 0);
      }
    },
    clearCart(state) {
      state.cart = [];
      state.discount = 0;
      state.vat = 0;
      state.deliveryCharge = 0;
      state.loyaltyPointsToRedeem = 0;
    },
    setDiscount(state, action: PayloadAction<number>) {
      state.discount = Math.max(0, Number(action.payload) || 0);
    },
    setVat(state, action: PayloadAction<number>) {
      state.vat = Math.min(100, Math.max(0, Number(action.payload) || 0));
    },
    setDeliveryCharge(state, action: PayloadAction<number>) {
      state.deliveryCharge = Math.max(0, Number(action.payload) || 0);
    },
    setLoyaltyPointsToRedeem(state, action: PayloadAction<number>) {
      state.loyaltyPointsToRedeem = Math.max(0, Math.floor(Number(action.payload) || 0));
    },
    setSelectedShops(state, action: PayloadAction<string[]>) {
      state.selectedShops = action.payload.map(String);
    },
    setActiveSellingShopId(state, action: PayloadAction<string>) {
      state.activeSellingShopId = action.payload ? String(action.payload) : '';
    },
    holdSale(state) {
      if (state.cart.length > 0) {
        state.holdSales.push({ id: Date.now().toString(), cart: [...state.cart] });
        state.cart = [];
      }
    },
    restoreHoldSale(state, action: PayloadAction<string>) {
      const holdIndex = state.holdSales.findIndex((s) => s.id === action.payload);
      if (holdIndex !== -1) {
        state.cart = state.holdSales[holdIndex].cart;
        state.holdSales.splice(holdIndex, 1);
      }
    },
  },
});

export const {
  addToCart,
  updateCartItemQuantity,
  removeFromCart,
  updateCartItemPrice,
  clearCart,
  setDiscount,
  setVat,
  setDeliveryCharge,
  setLoyaltyPointsToRedeem,
  setSelectedShops,
  setActiveSellingShopId,
  holdSale,
  restoreHoldSale,
} = posSlice.actions;
export default posSlice.reducer;
