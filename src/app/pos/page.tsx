'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Store, Gift } from 'lucide-react';
import { SaleInvoiceModal } from '../../components/SaleInvoiceModal';
import AppLayout from '@/components/AppLayout';
import { auth } from '../../lib/firebase/config';
import { getImageUrl } from '../../lib/utils';
import { Input } from '../../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { RootState } from '../../store';
import {
  addToCart,
  updateCartItemQuantity,
  removeFromCart,
  updateCartItemPrice,
  clearCart,
  setDiscount,
  setVat,
  setDeliveryCharge,
  setLoyaltyPointsToRedeem,
  setActiveSellingShopId,
  holdSale,
  restoreHoldSale,
} from '../../store/posSlice';
import {
  useCreateSaleMutation,
  useGetProductsQuery,
  useGetCustomersQuery,
  useCreateCustomerMutation,
  useGetShopsQuery,
  useGetAuthProfileQuery,
  useGetPaymentMethodsQuery,
  useGetSettingsQuery,
  useGetCompanyQuery,
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

const PAYMENT_ICON_MAP: Record<string, string> = {
  CASH: '/images/payment/cash.png',
  BKASH: '/images/payment/bKash.png',
  NAGAD: '/images/payment/Nagad.png',
  ROCKET: '/images/payment/Rocket.png',
  EMI: '/images/payment/EMI.png',
};

export default function POSPage() {
  const dispatch = useDispatch();
  const cart = useSelector((state: RootState) => state.pos.cart);
  const discount = useSelector((state: RootState) => state.pos.discount);
  const vatPercent = useSelector((state: RootState) => state.pos.vat);
  const deliveryCharge = useSelector((state: RootState) => state.pos.deliveryCharge);
  const loyaltyPointsToRedeem = useSelector((state: RootState) => state.pos.loyaltyPointsToRedeem);
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const activeSellingShopId = useSelector((state: RootState) => state.pos.activeSellingShopId);
  const holdSales = useSelector((state: RootState) => state.pos.holdSales);

  const [barcode, setBarcode] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<any>(undefined);
  const [selectedCustomerObj, setSelectedCustomerObj] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [showAllShowroomsProducts, setShowAllShowroomsProducts] = useState(false);
  const [autoDownloadPdf, setAutoDownloadPdf] = useState(false);
  const submittingRef = useRef(false);
  const vatInitializedRef = useRef(false);

  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [customerSearchText, setCustomerSearchText] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', phone2: '', email: '', address: '', notes: '' });

  const [paidInput, setPaidInput] = useState<string>('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);

  const { data: products = [] } = useGetProductsQuery({});
  const { data: customers = [] } = useGetCustomersQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const { data: paymentMethodsData = [] } = useGetPaymentMethodsQuery({});
  const { data: settings } = useGetSettingsQuery();
  const { data: company } = useGetCompanyQuery({});
  const [createSale] = useCreateSaleMutation();

  // Load saved auto-download preference
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAutoDownloadPdf(localStorage.getItem('pos_auto_download_pdf') === 'true');
    }
  }, []);

  // Pre-fill default VAT percentage from Settings once
  useEffect(() => {
    if (!vatInitializedRef.current && settings && typeof settings.vatPercentage === 'number') {
      vatInitializedRef.current = true;
      if (vatPercent === 0 && settings.vatPercentage > 0) {
        dispatch(setVat(Number(settings.vatPercentage)));
      }
    }
  }, [settings, vatPercent, dispatch]);

  // Available showrooms respecting Sidebar multi-shop filter
  const availableShops = useMemo(() => {
    if (!shops.length) return [];
    if (selectedShops.length > 0 && selectedShops.length < shops.length) {
      const filtered = shops.filter((s: any) => selectedShops.includes(String(s.id)));
      return filtered.length > 0 ? filtered : shops;
    }
    return shops;
  }, [shops, selectedShops]);

  // Resolve active selling showroom intelligently (assigned staff shop -> company name match -> first available)
  const activeShop = useMemo(() => {
    if (!availableShops.length) return null;
    if (activeSellingShopId) {
      const chosen = availableShops.find((s: any) => String(s.id) === String(activeSellingShopId));
      if (chosen) return chosen;
    }
    if (profile?.shopId) {
      const staffShop = availableShops.find((s: any) => String(s.id) === String(profile.shopId));
      if (staffShop) return staffShop;
    }
    if (company?.name) {
      const companyNamedShop = availableShops.find(
        (s: any) => String(s.name || '').trim().toLowerCase() === String(company.name || '').trim().toLowerCase()
      );
      if (companyNamedShop) return companyNamedShop;
    }
    return availableShops[0];
  }, [availableShops, activeSellingShopId, profile?.shopId, company?.name]);

  // Sync resolved selling showroom back to Redux
  useEffect(() => {
    if (activeShop && String(activeShop.id) !== String(activeSellingShopId)) {
      dispatch(setActiveSellingShopId(String(activeShop.id)));
    }
  }, [activeShop, activeSellingShopId, dispatch]);

  // Unified dynamic Payment Methods synced with Settings
  const activePaymentMethods = useMemo(() => {
    const active = (paymentMethodsData || []).filter((pm: any) => pm.isActive !== false && pm.name);
    if (active.length > 0) {
      return active.map((pm: any) => {
        const key = String(pm.name).trim().toUpperCase();
        return {
          id: key,
          name: String(pm.name).trim(),
          icon: PAYMENT_ICON_MAP[key] || '/images/payment/other_mfs.png',
        };
      });
    }
    return [
      { id: 'CASH', name: 'CASH', icon: PAYMENT_ICON_MAP.CASH },
      { id: 'BKASH', name: 'BKASH', icon: PAYMENT_ICON_MAP.BKASH },
      { id: 'NAGAD', name: 'NAGAD', icon: PAYMENT_ICON_MAP.NAGAD },
      { id: 'BANK', name: 'BANK', icon: '/images/payment/other_mfs.png' },
      { id: 'CARD', name: 'CARD', icon: '/images/payment/other_mfs.png' },
    ];
  }, [paymentMethodsData]);

  const defaultPaymentMethod = activePaymentMethods[0]?.id || 'CASH';

  // Ensure paymentMethod stays valid if Settings payment methods change
  useEffect(() => {
    if (activePaymentMethods.length > 0 && !activePaymentMethods.some((pm: any) => pm.id === paymentMethod)) {
      setPaymentMethod(defaultPaymentMethod);
    }
  }, [activePaymentMethods, paymentMethod, defaultPaymentMethod]);

  const activeCustomer = useMemo(() => {
    if (!selectedCustomerId) return null;
    return customers.find((c: any) => String(c.id) === String(selectedCustomerId)) || selectedCustomerObj || null;
  }, [selectedCustomerId, customers, selectedCustomerObj]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearchText.trim().toLowerCase();
    return customers.filter(
      (c: any) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.phone || '').includes(customerSearchText.trim())
    );
  }, [customers, customerSearchText]);

  // Filter quick-add products strictly to Active Selling Showroom (unless user explicitly toggles All Showrooms)
  const visibleProducts = useMemo(() => {
    return products.filter((p: any) => {
      if (Number(p.stock) <= 0) return false;
      if (showAllShowroomsProducts || !activeShop) return true;
      return !p.shopId || String(p.shopId) === String(activeShop.id);
    });
  }, [products, activeShop, showAllShowroomsProducts]);

  // Accurate Pricing Math: cap discount <= subTotal (M4), distinguish tendered vs paid & change (H5)
  const subTotal = cart.reduce((acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const effectiveDiscount = Math.min(subTotal, Math.max(0, Number(discount) || 0));
  const availableCustomerPoints = Number(activeCustomer?.loyaltyPoints || 0);
  const maxRedeemablePoints = Math.min(availableCustomerPoints, Math.floor(Math.max(0, subTotal - effectiveDiscount)));
  const effectiveLoyaltyPoints = Math.min(loyaltyPointsToRedeem, maxRedeemablePoints);
  const loyaltyDiscount = effectiveLoyaltyPoints; // 1 point = ৳1 discount
  const taxableAmount = Math.max(0, subTotal - effectiveDiscount - loyaltyDiscount);
  const vatAmount = Math.round(taxableAmount * (Number(vatPercent || 0) / 100) * 100) / 100;
  const total = Math.max(0, Math.round((taxableAmount + vatAmount + Number(deliveryCharge || 0)) * 100) / 100);
  const tenderedAmount = paidInput === '' ? total : Math.max(0, parseFloat(paidInput) || 0);
  const actualPaid = Math.round(Math.min(tenderedAmount, total) * 100) / 100;
  const changeAmount = Math.round(Math.max(0, tenderedAmount - total) * 100) / 100;
  const dueAmount = Math.max(0, Math.round((total - actualPaid) * 100) / 100);

  const handleClearCart = () => {
    dispatch(clearCart());
    setPaidInput('');
    setPaymentMethod(defaultPaymentMethod);
    setSelectedCustomerId(undefined);
    setSelectedCustomerObj(null);
    setCustomerSearchText('');
    if (settings?.vatPercentage) {
      dispatch(setVat(Number(settings.vatPercentage)));
    }
  };

  const handleBarcodeScan = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && barcode.trim()) {
      const term = barcode.trim().toLowerCase();
      const pool = showAllShowroomsProducts ? products : visibleProducts;
      // M19: Exact match on barcode, ID, or exact name (no silent fuzzy includes() mis-adds)
      const data = pool.find(
        (p: any) =>
          (p.barcode && String(p.barcode).trim().toLowerCase() === term) ||
          String(p.id).toLowerCase() === term ||
          String(p.name || '').trim().toLowerCase() === term
      );
      if (!data && !showAllShowroomsProducts) {
        const otherShopProduct = products.find(
          (p: any) =>
            (p.barcode && String(p.barcode).trim().toLowerCase() === term) ||
            String(p.name || '').trim().toLowerCase() === term
        );
        if (otherShopProduct) {
          const prodShopName = shops.find((s: any) => String(s.id) === String(otherShopProduct.shopId))?.name || 'another showroom';
          toast.error(`"${otherShopProduct.name}" belongs to ${prodShopName}. Switch Selling Showroom to sell it.`);
          setBarcode('');
          return;
        }
      }
      if (data && Number(data.stock) > 0) {
        dispatch(
          addToCart({
            id: data.id,
            productId: data.id,
            name: data.name,
            price: data.sellingPrice,
            minPrice: data.minPrice || 0,
            maxPrice: data.maxPrice || 0,
            quantity: 1,
            stock: data.stock || 0,
            shopId: data.shopId ? String(data.shopId) : undefined,
          })
        );
      } else if (data && Number(data.stock) <= 0) {
        toast.error('This product is out of stock (Quantity is 0). It cannot be sold.');
      } else {
        toast.error('Product not found in active showroom!');
      }
      setBarcode('');
    }
  };

  const handleCheckout = async () => {
    if (submittingRef.current || isSubmitting) return;
    if (cart.length === 0) {
      toast.error('No products selected! Please add products to the cart.');
      return;
    }
    if (!profile) {
      toast.error('Loading staff profile... Please wait a moment and try again.');
      return;
    }
    // H6: Block due/credit sale unless a customer is selected
    if (dueAmount > 0 && !selectedCustomerId) {
      toast.error('Please select a customer for Due / Credit sales, or collect the full amount.');
      return;
    }
    // M3: Re-validate every line item's minPrice / maxPrice before submitting
    for (const item of cart) {
      const unitP = Number(item.price) || 0;
      if (item.minPrice > 0 && unitP < item.minPrice) {
        toast.error(`"${item.name}" price (৳${unitP}) cannot be below minimum price (৳${item.minPrice}).`);
        return;
      }
      if (item.maxPrice > 0 && unitP > item.maxPrice) {
        toast.error(`"${item.name}" price (৳${unitP}) cannot exceed maximum price (৳${item.maxPrice}).`);
        return;
      }
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    const resolvedCustomer = activeCustomer || { name: 'Walk-in Customer', phone: '' };

    const cartSnapshot = cart.map((item) => {
      const isCustom = String(item.id).startsWith('custom-');
      const pId = isCustom ? null : item.productId || item.id;
      return {
        id: item.id,
        productId: pId ? String(pId) : null,
        name: item.name,
        customName: item.customName || null,
        quantity: Number(item.quantity) || 1,
        unitPrice: Number(item.price) || 0,
        total: (Number(item.price) || 0) * (Number(item.quantity) || 1),
      };
    });

    try {
      const response = await createSale({
        customerId: selectedCustomerId ? String(selectedCustomerId) : null,
        customer: resolvedCustomer,
        sellerId: auth.currentUser?.uid || profile.id,
        sellerName: profile.name || 'Staff',
        shopId: activeShop?.id || null,
        shop: activeShop || null,
        totalAmount: subTotal,
        discount: effectiveDiscount,
        vatPercent: vatPercent || 0,
        vat: vatAmount,
        deliveryCharge: deliveryCharge || 0,
        loyaltyPointsUsed: effectiveLoyaltyPoints,
        loyaltyDiscount,
        netTotal: total,
        tendered: tenderedAmount,
        paid: actualPaid,
        change: changeAmount,
        due: dueAmount,
        paymentMethod: paymentMethod || defaultPaymentMethod,
        items: cartSnapshot,
      }).unwrap();

      const invoiceSnapshot = {
        ...response,
        items: response?.items?.length ? response.items : cartSnapshot,
        customer: response?.customer || resolvedCustomer,
        shop: response?.shop || activeShop || null,
        totalAmount: response?.totalAmount ?? subTotal,
        discount: response?.discount ?? effectiveDiscount,
        vatPercent: response?.vatPercent ?? (vatPercent || 0),
        vat: response?.vat ?? vatAmount,
        deliveryCharge: response?.deliveryCharge ?? (deliveryCharge || 0),
        loyaltyPointsUsed: response?.loyaltyPointsUsed ?? effectiveLoyaltyPoints,
        loyaltyDiscount: response?.loyaltyDiscount ?? loyaltyDiscount,
        netTotal: response?.netTotal ?? total,
        tendered: response?.tendered ?? tenderedAmount,
        paid: response?.paid ?? actualPaid,
        change: response?.change ?? changeAmount,
        due: response?.due ?? dueAmount,
        paymentMethod: response?.paymentMethod || paymentMethod || defaultPaymentMethod,
        sellerName: response?.sellerName || profile?.name || 'Staff',
      };

      // Clear cart, reset payment method to default & restore default VAT
      dispatch(clearCart());
      if (settings?.vatPercentage) {
        dispatch(setVat(Number(settings.vatPercentage)));
      }
      setPaidInput('');
      setPaymentMethod(defaultPaymentMethod);
      setSelectedCustomerId(undefined);
      setSelectedCustomerObj(null);
      setCustomerSearchText('');

      toast.success(`Sale ${invoiceSnapshot.invoiceNo} completed!`);
      setInvoiceData(invoiceSnapshot);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Checkout failed!');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handlePriceChange = (id: string | number, minPrice: number, maxPrice: number, newPriceStr: string) => {
    const newPrice = parseFloat(newPriceStr);
    if (isNaN(newPrice)) return;

    if (newPrice < minPrice) {
      toast.error(`Price cannot be lower than minimum price: ৳ ${minPrice}`);
      dispatch(updateCartItemPrice({ id, price: minPrice }));
      return;
    }

    if (maxPrice > 0 && newPrice > maxPrice) {
      toast.error(`Price cannot be higher than maximum price: ৳ ${maxPrice}`);
      dispatch(updateCartItemPrice({ id, price: maxPrice }));
      return;
    }

    dispatch(updateCartItemPrice({ id, price: newPrice }));
  };

  return (
    <AppLayout>
      <div className="flex flex-col xl:flex-row min-h-full gap-4 lg:gap-6 p-3 sm:p-6 overflow-y-auto">
        {/* Left Column: Cart & Products */}
        <div className="flex-1 flex flex-col min-w-0 gap-4 lg:gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Point of Sale (POS)</h1>
            {availableShops.length > 0 && (
              <div className="flex items-center gap-2 bg-card border border-primary/25 rounded-xl px-3 py-1.5 shadow-xs">
                <Store className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">Selling Showroom:</span>
                <select
                  aria-label="Selling Showroom"
                  value={activeShop?.id || ''}
                  onChange={(e) => {
                    dispatch(setActiveSellingShopId(e.target.value));
                    if (cart.length > 0 && !showAllShowroomsProducts) {
                      toast('Switched Selling Showroom. Invoice will print under the selected showroom.', { icon: '🏪' });
                    }
                  }}
                  className="bg-transparent text-xs sm:text-sm font-bold text-primary focus:outline-none cursor-pointer"
                >
                  {availableShops.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Barcode & Active Cart Items */}
          <Card className="shadow-sm border">
            <CardContent className="p-3 sm:p-4">
              <div className="relative mb-3">
                <Input
                  placeholder="Scan Barcode / SKU or Type Name & Press Enter..."
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={handleBarcodeScan}
                  autoFocus
                  className="h-10 text-sm pl-3 pr-10"
                />
              </div>

              <div className="space-y-2 max-h-[38vh] min-h-[140px] overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                    <p className="text-sm">Cart is empty</p>
                    <p className="text-xs text-muted-foreground/70 mt-1">Scan barcode or click items below to add</p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2.5 bg-card border rounded-lg hover:border-primary/40 transition-colors gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-sm truncate text-foreground">{item.name}</h3>
                        <p className="text-xs text-muted-foreground">
                          {item.quantity} x ৳ {Number(item.price || 0).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center border border-border rounded-md bg-background">
                          <button
                            type="button"
                            onClick={() => dispatch(updateCartItemQuantity({ id: item.id, delta: -1 }))}
                            className="w-6 h-7 flex items-center justify-center text-xs font-bold hover:bg-muted cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => dispatch(updateCartItemQuantity({ id: item.id, delta: 1 }))}
                            className="w-6 h-7 flex items-center justify-center text-xs font-bold hover:bg-muted cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <Input
                          type="number"
                          className="w-20 text-right h-8 text-xs font-medium"
                          value={item.price}
                          onBlur={(e) => handlePriceChange(item.id, item.minPrice, item.maxPrice, e.target.value)}
                          onChange={(e) =>
                            dispatch(updateCartItemPrice({ id: item.id, price: parseFloat(e.target.value) || 0 }))
                          }
                        />
                        <span className="font-bold text-primary text-sm w-20 text-right">
                          ৳ {(Number(item.price || 0) * Number(item.quantity || 1)).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => dispatch(removeFromCart(item.id))}
                          className="w-7 h-7 flex items-center justify-center rounded-md text-destructive hover:bg-destructive/10 text-xs font-bold transition-colors cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Quick Add Products */}
          <Card className="shadow-sm border flex-1">
            <CardHeader className="py-3 px-4 border-b flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold">
                Quick Add Products ({visibleProducts.length})
              </CardTitle>
              <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAllShowroomsProducts}
                  onChange={(e) => setShowAllShowroomsProducts(e.target.checked)}
                  className="rounded border-gray-300 text-primary"
                />
                <span>Show all showrooms</span>
              </label>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 max-h-[560px] overflow-y-auto pr-1">
                {visibleProducts.map((p: any) => {
                  const prodShopName = shops.find((s: any) => String(s.id) === String(p.shopId))?.name;
                  return (
                    <div
                      key={p.id}
                      onClick={() =>
                        dispatch(
                          addToCart({
                            id: p.id,
                            productId: p.id,
                            name: p.name,
                            price: p.sellingPrice,
                            minPrice: p.minPrice || 0,
                            maxPrice: p.maxPrice || 0,
                            quantity: 1,
                            stock: p.stock || 0,
                            shopId: p.shopId ? String(p.shopId) : undefined,
                          })
                        )
                      }
                      className="border border-border rounded-xl overflow-hidden cursor-pointer hover:border-primary hover:shadow-md transition-all flex flex-col justify-between text-left group bg-card shadow-xs"
                    >
                      <div className="relative w-full aspect-[4/3] bg-muted/40 overflow-hidden border-b border-border/60">
                        {p.image ? (
                          <>
                            <img
                              src={getImageUrl(p.image)}
                              alt={p.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <button
                              type="button"
                              title="View Full Image"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewImage({ src: getImageUrl(p.image), name: p.name });
                              }}
                              className="absolute top-2 right-2 px-2 py-1 rounded-md bg-black/60 text-white text-[10px] font-semibold opacity-90 hover:bg-black/80 cursor-pointer backdrop-blur-xs"
                            >
                              Full View
                            </button>
                          </>
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground/50 gap-1">
                            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>
                            <span className="text-[10px]">No Image</span>
                          </div>
                        )}
                        <span className="absolute top-2 left-2 text-[10px] font-bold bg-white/90 text-foreground px-2 py-0.5 rounded-full shadow-xs border border-border/50">
                          Stock: {p.stock}
                        </span>
                      </div>

                      <div className="p-3 flex flex-col justify-between flex-1">
                        <div>
                          <div className="font-semibold text-sm line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                            {p.name}
                          </div>
                          {prodShopName && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{prodShopName}</p>
                          )}
                        </div>
                        <div className="mt-2 pt-2 border-t flex items-center justify-between">
                          <span className="text-primary font-bold text-sm sm:text-base">
                            ৳ {Number(p.sellingPrice || 0).toFixed(2)}
                          </span>
                          <span className="text-[11px] font-semibold text-primary/80 group-hover:text-primary">+ Add</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {visibleProducts.length === 0 && (
                  <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
                    No products in stock for {activeShop?.name || 'this showroom'}.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Checkout Summary */}
        <div className="w-full xl:w-[390px] 2xl:w-[430px] shrink-0">
          <Card className="shadow-md border sticky top-4">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-base font-bold">Checkout Summary</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {/* Customer Selection */}
              <div className="space-y-1 relative">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider">Customer</span>
                  <button
                    type="button"
                    onClick={() => setShowAddCustomerModal(true)}
                    className="text-primary font-bold hover:underline cursor-pointer"
                  >
                    + Add New
                  </button>
                </div>

                {selectedCustomerId ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between border rounded-md px-2.5 py-1.5 bg-muted/40 text-xs">
                      <span className="font-semibold text-foreground truncate max-w-[220px]">
                        {activeCustomer?.name || 'Customer'}
                        {activeCustomer?.phone ? ` (${activeCustomer.phone})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(undefined);
                          setSelectedCustomerObj(null);
                          dispatch(setLoyaltyPointsToRedeem(0));
                        }}
                        className="text-destructive font-bold hover:underline cursor-pointer ml-2"
                      >
                        Clear
                      </button>
                    </div>

                    {/* Loyalty Points Redemption */}
                    {availableCustomerPoints > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-900">
                            <Gift className="h-3.5 w-3.5 text-amber-600" />
                            Loyalty Points: {availableCustomerPoints} pts
                          </span>
                          <span className="text-[10px] text-amber-700">1 pt = ৳1</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min="0"
                            max={maxRedeemablePoints}
                            value={effectiveLoyaltyPoints}
                            onChange={(e) => dispatch(setLoyaltyPointsToRedeem(Number(e.target.value)))}
                            placeholder="Redeem pts"
                            className="h-7 text-xs bg-white text-right"
                          />
                          <button
                            type="button"
                            onClick={() => dispatch(setLoyaltyPointsToRedeem(maxRedeemablePoints))}
                            className="shrink-0 px-2.5 py-1 rounded bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700 cursor-pointer"
                          >
                            Use Max
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <Input
                      placeholder="Search customer (or leave for Walk-in)..."
                      value={customerSearchText}
                      onChange={(e) => {
                        setCustomerSearchText(e.target.value);
                        setShowCustomerDropdown(true);
                      }}
                      onFocus={() => setShowCustomerDropdown(true)}
                      onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 200)}
                      className="h-8 text-xs"
                    />
                    {showCustomerDropdown && (
                      <div className="absolute z-20 w-full mt-1 bg-background border rounded-md shadow-lg max-h-[180px] overflow-y-auto">
                        <div
                          className="px-3 py-2 cursor-pointer hover:bg-muted text-xs border-b font-medium text-primary"
                          onClick={() => {
                            setSelectedCustomerId(undefined);
                            setShowCustomerDropdown(false);
                          }}
                        >
                          Walk-in Customer (Default)
                        </div>
                        {filteredCustomers.map((c: any) => (
                          <div
                            key={c.id}
                            className="px-3 py-2 cursor-pointer hover:bg-muted text-xs"
                            onClick={() => {
                              setSelectedCustomerId(c.id);
                              setSelectedCustomerObj(c);
                              setShowCustomerDropdown(false);
                              setCustomerSearchText('');
                              dispatch(setLoyaltyPointsToRedeem(0));
                            }}
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-semibold">{c.name}</span>
                              {Number(c.loyaltyPoints || 0) > 0 && (
                                <span className="text-[10px] text-amber-700 font-semibold">{c.loyaltyPoints} pts</span>
                              )}
                            </div>
                            <div className="text-[10px] text-muted-foreground">{c.phone}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pricing Breakdown — Clean stacked inputs (zero overlapping labels!) */}
              <div className="bg-muted/40 p-3 rounded-lg space-y-2.5 border text-xs">
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground text-sm">৳ {Number(subTotal || 0).toFixed(2)}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/60">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-muted-foreground">Discount (৳)</label>
                    <Input
                      type="number"
                      min="0"
                      value={discount}
                      onChange={(e) => dispatch(setDiscount(Number(e.target.value)))}
                      className="h-8 text-xs text-right px-2 bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-muted-foreground">VAT (%)</label>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={vatPercent}
                      onChange={(e) => dispatch(setVat(Number(e.target.value)))}
                      className="h-8 text-xs text-right px-2 bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-muted-foreground">Delivery (৳)</label>
                    <Input
                      type="number"
                      min="0"
                      value={deliveryCharge}
                      onChange={(e) => dispatch(setDeliveryCharge(Number(e.target.value)))}
                      className="h-8 text-xs text-right px-2 bg-white"
                    />
                  </div>
                </div>

                {(vatAmount > 0 || loyaltyDiscount > 0 || deliveryCharge > 0) && (
                  <div className="pt-1.5 border-t border-border/50 space-y-1 text-[11px] text-muted-foreground">
                    {loyaltyDiscount > 0 && (
                      <div className="flex justify-between text-amber-800">
                        <span>Loyalty Redeem ({effectiveLoyaltyPoints} pts)</span>
                        <span>- ৳ {loyaltyDiscount.toFixed(2)}</span>
                      </div>
                    )}
                    {vatAmount > 0 && (
                      <div className="flex justify-between">
                        <span>Calculated VAT ({vatPercent}%)</span>
                        <span className="font-medium text-foreground">+ ৳ {vatAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {deliveryCharge > 0 && (
                      <div className="flex justify-between">
                        <span>Delivery Charge</span>
                        <span className="font-medium text-foreground">+ ৳ {Number(deliveryCharge).toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Total & Paid Amount */}
              <div className="bg-primary/5 p-3 rounded-lg border border-primary/20 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-sm text-primary">Total Payable</span>
                  <span className="font-bold text-lg sm:text-xl text-primary">৳ {Number(total || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-primary/10">
                  <span className="text-xs font-semibold text-green-700">Paid Amount</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={Number(total || 0).toFixed(2)}
                    value={paidInput}
                    onChange={(e) => setPaidInput(e.target.value)}
                    className="w-28 h-8 text-right font-bold text-sm border-green-400 focus-visible:ring-green-500 bg-white"
                  />
                </div>
                {changeAmount > 0 && (
                  <div className="flex justify-between items-center text-xs font-bold text-emerald-700 pt-1 border-t border-emerald-200">
                    <span>Change Returned:</span>
                    <span className="text-sm">৳ {Number(changeAmount).toFixed(2)}</span>
                  </div>
                )}
                {dueAmount > 0 && (
                  <div className="flex justify-between items-center text-xs font-bold text-red-600 pt-1 border-t border-red-200">
                    <span>Due Balance:</span>
                    <span className="text-sm">৳ {Number(dueAmount || 0).toFixed(2)}</span>
                  </div>
                )}
              </div>

              {/* Dynamic Payment Methods (Synced with Settings) */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {activePaymentMethods.map((pm: any) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`flex items-center gap-1.5 p-1.5 rounded-md border transition-all text-left cursor-pointer ${
                        paymentMethod === pm.id
                          ? 'border-primary bg-primary/15 ring-1 ring-primary font-bold text-foreground'
                          : 'border-border hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      <div className="w-6 h-6 shrink-0 bg-white rounded p-0.5 border flex items-center justify-center overflow-hidden">
                        <img
                          src={pm.icon}
                          alt={pm.name}
                          className="max-w-full max-h-full object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const parent = e.currentTarget.parentElement;
                            if (parent && !parent.querySelector('span')) {
                              const span = document.createElement('span');
                              span.className = 'text-[9px] font-bold text-primary';
                              span.innerText = pm.name.substring(0, 2).toUpperCase();
                              parent.appendChild(span);
                            }
                          }}
                        />
                      </div>
                      <span className="text-[11px] truncate">{pm.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto-Download Preference Toggle */}
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer pt-1 select-none">
                <input
                  type="checkbox"
                  checked={autoDownloadPdf}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setAutoDownloadPdf(checked);
                    if (typeof window !== 'undefined') {
                      localStorage.setItem('pos_auto_download_pdf', String(checked));
                    }
                  }}
                  className="rounded border-gray-300 text-primary"
                />
                <span>Auto-download PDF invoice after sale</span>
              </label>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => dispatch(holdSale())}
                  className="px-3 py-2 bg-secondary text-secondary-foreground font-medium rounded-md text-xs hover:bg-secondary/80 cursor-pointer"
                >
                  Hold Sale
                </button>
                <button
                  type="button"
                  onClick={handleClearCart}
                  className="px-3 py-2 bg-destructive/10 text-destructive font-medium rounded-md text-xs hover:bg-destructive/20 border border-destructive/20 cursor-pointer"
                >
                  Clear Cart
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !profile || cart.length === 0}
                  onClick={handleCheckout}
                  className="col-span-2 px-4 py-3 bg-primary text-primary-foreground font-bold rounded-lg hover:bg-primary/90 text-sm sm:text-base shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Processing Sale...' : 'Pay & Print Invoice'}
                </button>
              </div>

              {holdSales.length > 0 && (
                <div className="mt-3 pt-2 border-t">
                  <h4 className="text-xs font-semibold text-muted-foreground mb-1.5">Held Sales ({holdSales.length})</h4>
                  <div className="space-y-1.5 max-h-[100px] overflow-y-auto">
                    {holdSales.map((sale) => (
                      <button
                        key={sale.id}
                        type="button"
                        onClick={() => dispatch(restoreHoldSale(sale.id))}
                        className="w-full text-left px-2.5 py-1.5 border border-primary/30 rounded text-xs hover:bg-primary/5 flex items-center justify-between cursor-pointer"
                      >
                        <span>Sale #{sale.id.slice(-4)}</span>
                        <span className="text-[10px] text-muted-foreground">{sale.cart.length} items</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <SaleInvoiceModal
        invoiceData={invoiceData}
        titlePrefix="Invoice"
        autoDownload={autoDownloadPdf}
        onClose={() => setInvoiceData(null)}
      />

      {/* Full-Size Product Image Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-card rounded-2xl overflow-hidden shadow-2xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b flex items-center justify-between bg-card">
              <h3 className="font-bold text-sm sm:text-base text-foreground truncate pr-4">{previewImage.name}</h3>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="px-3 py-1.5 rounded-lg border border-border bg-muted/50 hover:bg-muted text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-4 bg-white flex items-center justify-center max-h-[80vh]">
              <img
                src={previewImage.src}
                alt={previewImage.name}
                className="max-h-[72vh] w-auto max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle>Add New Customer</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (isSavingCustomer) return;
                  setIsSavingCustomer(true);
                  try {
                    const result = await createCustomer(newCustomer).unwrap();
                    setSelectedCustomerId(result.id);
                    setSelectedCustomerObj(result);
                    setShowAddCustomerModal(false);
                    setNewCustomer({ name: '', phone: '', phone2: '', email: '', address: '', notes: '' });
                    toast.success('Customer added and selected!');
                  } catch (err: any) {
                    toast.error(err?.message || err?.data?.message || 'Failed to create customer');
                  } finally {
                    setIsSavingCustomer(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="text-sm font-medium">Full Name *</label>
                  <Input required value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Phone Number 1 *</label>
                  <Input required value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Phone Number 2 (Optional)</label>
                  <Input value={newCustomer.phone2} onChange={(e) => setNewCustomer({ ...newCustomer, phone2: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Email (Optional)</label>
                  <Input type="email" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} />
                </div>
                <div>
                  <label className="text-sm font-medium">Full Address *</label>
                  <Input required value={newCustomer.address} onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })} />
                </div>
                <div className="flex justify-end space-x-2 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAddCustomerModal(false)}
                    className="px-4 py-2 border rounded-md text-sm font-medium hover:bg-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingCustomer}
                    className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    {isSavingCustomer ? 'Saving...' : 'Save Customer'}
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </AppLayout>
  );
}
