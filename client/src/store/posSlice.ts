import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';

interface CartItem {
  id: string | number;
  productId?: number;
  customName?: string;
  name: string;
  price: number;
  minPrice: number;
  maxPrice: number;
  quantity: number;
  stock: number;
}

interface POSState {
  cart: CartItem[];
  discount: number;
  vat: number;
  holdSales: { id: string; cart: CartItem[] }[];
}

const initialState: POSState = {
  cart: [],
  discount: 0,
  vat: 0,
  holdSales: [],
};

const posSlice = createSlice({
  name: 'pos',
  initialState,
  reducers: {
    addToCart(state, action: PayloadAction<CartItem>) {
      const existing = state.cart.find(item => item.id === action.payload.id);
      if (existing) {
        if (existing.quantity + action.payload.quantity > existing.stock) {
          toast.error('Cannot add more than available stock.');
        } else {
          existing.quantity += action.payload.quantity;
        }
      } else {
        if (action.payload.quantity > action.payload.stock) {
          toast.error('Cannot add more than available stock.');
        } else {
          state.cart.push(action.payload);
        }
      }
    },
    removeFromCart(state, action: PayloadAction<string | number>) {
      state.cart = state.cart.filter(item => item.id !== action.payload);
    },
    updateCartItemPrice(state, action: PayloadAction<{ id: string | number; price: number }>) {
      const item = state.cart.find(item => item.id === action.payload.id);
      if (item) {
        if (action.payload.price >= item.minPrice && action.payload.price <= item.maxPrice) {
          item.price = action.payload.price;
        } else {
          item.price = action.payload.price; // Allow overriding for now
        }
      }
    },

    clearCart(state) {
      state.cart = [];
      state.discount = 0;
      state.vat = 0;
    },
    setDiscount(state, action: PayloadAction<number>) {
      state.discount = action.payload;
    },
    setVat(state, action: PayloadAction<number>) {
      state.vat = action.payload;
    },
    holdSale(state) {
      if (state.cart.length > 0) {
        state.holdSales.push({ id: Date.now().toString(), cart: [...state.cart] });
        state.cart = [];
      }
    },
    restoreHoldSale(state, action: PayloadAction<string>) {
      const holdIndex = state.holdSales.findIndex(s => s.id === action.payload);
      if (holdIndex !== -1) {
        state.cart = state.holdSales[holdIndex].cart;
        state.holdSales.splice(holdIndex, 1);
      }
    }
  },
});

export const { addToCart, removeFromCart, updateCartItemPrice, clearCart, setDiscount, setVat, holdSale, restoreHoldSale } = posSlice.actions;
export default posSlice.reducer;
