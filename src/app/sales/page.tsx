'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Store } from 'lucide-react';
import { SaleInvoiceModal } from '../../components/SaleInvoiceModal';
import { auth } from '../../lib/firebase/config';
import { getImageUrl, formatDateBD, matchesSelectedShops } from '../../lib/utils';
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
  setActiveSellingShopId,
  holdSale,
  restoreHoldSale,
} from '../../store/posSlice';
import {
  useCreateSaleMutation,
  useGetProductsQuery,
  useGetCustomersQuery,
  useCreateCustomerMutation,
  useGetSettingsQuery,
  useGetShopsQuery,
  useGetAuthProfileQuery,
  useGetPaymentMethodsQuery,
  useGetCompanyQuery,
  useGetSalesQuery,
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function SalesOrdersPage() {
  const dispatch = useDispatch();
  const cart = useSelector((state: RootState) => state.pos.cart);
  const discount = useSelector((state: RootState) => state.pos.discount);
  const vatPercent = useSelector((state: RootState) => state.pos.vat);
  const deliveryCharge = useSelector((state: RootState) => state.pos.deliveryCharge);
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const activeSellingShopId = useSelector((state: RootState) => state.pos.activeSellingShopId);
  const holdSales = useSelector((state: RootState) => state.pos.holdSales);

  const [barcode, setBarcode] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<any>(undefined);
  const [selectedCustomerObj, setSelectedCustomerObj] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [autoDownloadPdf, setAutoDownloadPdf] = useState(false);
  const submittingRef = useRef(false);
  const vatInitializedRef = useRef(false);

  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [customerSearchText, setCustomerSearchText] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', phone2: '', email: '', address: '' });

  const [customProduct, setCustomProduct] = useState({ name: '', price: '', quantity: '1' });

  const [paidInput, setPaidInput] = useState<string>('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);

  const { data: products = [] } = useGetProductsQuery({});
  const { data: customers = [] } = useGetCustomersQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const { data: settings } = useGetSettingsQuery();
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const { data: paymentMethodsData = [] } = useGetPaymentMethodsQuery({});
  const { data: company } = useGetCompanyQuery({});
  const { data: salesHistory = [] } = useGetSalesQuery({});
  const [createSale] = useCreateSaleMutation();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAutoDownloadPdf(localStorage.getItem('pos_auto_download_pdf') === 'true');
    }
  }, []);

  useEffect(() => {
    if (!vatInitializedRef.current && settings && typeof settings.vatPercentage === 'number') {
      vatInitializedRef.current = true;
      if (vatPercent === 0 && settings.vatPercentage > 0) {
        dispatch(setVat(Number(settings.vatPercentage)));
      }
    }
  }, [settings, vatPercent, dispatch]);

  const availableShops = useMemo(() => {
    if (!shops.length) return [];
    if (selectedShops.length > 0 && selectedShops.length < shops.length) {
      const filtered = shops.filter((s: any) => selectedShops.includes(String(s.id)));
      return filtered.length > 0 ? filtered : shops;
    }
    return shops;
  }, [shops, selectedShops]);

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
      const matched = availableShops.find(
        (s: any) => String(s.name || '').trim().toLowerCase() === String(company.name || '').trim().toLowerCase()
      );
      if (matched) return matched;
    }
    return availableShops[0];
  }, [availableShops, activeSellingShopId, profile?.shopId, company?.name]);

  useEffect(() => {
    if (activeShop && String(activeShop.id) !== String(activeSellingShopId)) {
      dispatch(setActiveSellingShopId(String(activeShop.id)));
    }
  }, [activeShop, activeSellingShopId, dispatch]);

  const activePaymentMethods = useMemo(() => {
    const active = (paymentMethodsData || []).filter((pm: any) => pm.isActive !== false && pm.name);
    if (active.length > 0) {
      return active.map((pm: any) => String(pm.name).trim().toUpperCase());
    }
    return ['CASH', 'BKASH', 'NAGAD', 'BANK', 'CARD'];
  }, [paymentMethodsData]);

  const defaultPaymentMethod = activePaymentMethods[0] || 'CASH';

  useEffect(() => {
    if (activePaymentMethods.length > 0 && !activePaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(defaultPaymentMethod);
    }
  }, [activePaymentMethods, paymentMethod, defaultPaymentMethod]);

  const filteredCustomers = customers.filter(
    (c: any) =>
      String(c.name || '').toLowerCase().includes(customerSearchText.toLowerCase()) ||
      String(c.phone || '').includes(customerSearchText)
  );

  const visibleProducts = useMemo(() => {
    return products.filter((p: any) => {
      if (Number(p.stock) <= 0) return false;
      if (!activeShop) return true;
      return !p.shopId || String(p.shopId) === String(activeShop.id);
    });
  }, [products, activeShop]);

  const recentOrders = useMemo(() => {
    return salesHistory
      .filter((s: any) => matchesSelectedShops(s.shopId, selectedShops, shops.length))
      .slice(0, 15);
  }, [salesHistory, selectedShops, shops.length]);

  const subTotal = cart.reduce((acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const effectiveDiscount = Math.min(subTotal, Math.max(0, Number(discount) || 0));
  const taxableAmount = Math.max(0, subTotal - effectiveDiscount);
  const vatAmount = Math.round(taxableAmount * (Number(vatPercent || 0) / 100) * 100) / 100;
  const total = Math.max(0, Math.round((taxableAmount + vatAmount + Number(deliveryCharge || 0)) * 100) / 100);
  const tenderedAmount = paidInput === '' ? total : Math.max(0, parseFloat(paidInput) || 0);
  const actualPaid = Math.round(Math.min(tenderedAmount, total) * 100) / 100;
  const changeAmount = Math.round(Math.max(0, tenderedAmount - total) * 100) / 100;
  const dueAmount = Math.max(0, Math.round((total - actualPaid) * 100) / 100);

  const handleBarcodeScan = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && barcode.trim()) {
      const term = barcode.trim().toLowerCase();
      const data = visibleProducts.find(
        (p: any) =>
          String(p.id).toLowerCase() === term ||
          String(p.name || '').toLowerCase() === term ||
          (p.barcode && String(p.barcode).toLowerCase() === term)
      );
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

  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customProduct.name || !customProduct.price || !customProduct.quantity) return;
    const priceNum = parseFloat(customProduct.price);
    if (isNaN(priceNum) || priceNum < 0) {
      toast.error('Price cannot be negative.');
      return;
    }

    dispatch(
      addToCart({
        id: 'custom-' + Date.now(),
        customName: customProduct.name.trim(),
        name: customProduct.name.trim(),
        price: priceNum,
        minPrice: 0,
        maxPrice: 0,
        quantity: Math.max(1, parseInt(customProduct.quantity, 10) || 1),
        stock: 999999,
      })
    );

    setCustomProduct({ name: '', price: '', quantity: '1' });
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
    if (dueAmount > 0 && !selectedCustomerId) {
      toast.error('Please select a customer for Due / Credit orders, or collect the full amount.');
      return;
    }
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

    const resolvedCustomer = selectedCustomerId
      ? customers.find((c: any) => String(c.id) === String(selectedCustomerId)) || selectedCustomerObj || null
      : { name: 'Walk-in Customer', phone: '' };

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
        netTotal: total,
        tendered: tenderedAmount,
        paid: actualPaid,
        change: changeAmount,
        due: dueAmount,
        paymentMethod: paymentMethod || defaultPaymentMethod,
        status: dueAmount > 0 ? 'DUE' : 'PRE_ORDER',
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
        netTotal: response?.netTotal ?? total,
        tendered: response?.tendered ?? tenderedAmount,
        paid: response?.paid ?? actualPaid,
        change: response?.change ?? changeAmount,
        due: response?.due ?? dueAmount,
        paymentMethod: response?.paymentMethod || paymentMethod || defaultPaymentMethod,
        sellerName: response?.sellerName || profile?.name || 'Staff',
      };

      dispatch(clearCart());
      if (settings?.vatPercentage) {
        dispatch(setVat(Number(settings.vatPercentage)));
      }
      setPaidInput('');
      setPaymentMethod(defaultPaymentMethod);
      setSelectedCustomerId(undefined);
      setSelectedCustomerObj(null);
      setCustomerSearchText('');

      toast.success(`Sales Order ${invoiceSnapshot.invoiceNo} created!`);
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
      <div className="flex flex-col min-h-full gap-6 p-3 sm:p-6 overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Sales Orders &amp; Custom Orders
          </h1>
          {availableShops.length > 0 && (
            <div className="flex items-center gap-2 bg-card border border-primary/25 rounded-xl px-3 py-1.5 shadow-xs">
              <Store className="h-4 w-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">Showroom:</span>
              <select
                aria-label="Selling Showroom"
                value={activeShop?.id || ''}
                onChange={(e) => dispatch(setActiveSellingShopId(e.target.value))}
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

        <div className="flex flex-col xl:flex-row gap-4 lg:gap-6">
          {/* Left Column */}
          <div className="flex-1 flex flex-col min-w-0 gap-4 lg:gap-6">
            {/* Add Custom Product */}
            <Card className="shadow-sm border">
              <CardHeader className="py-3 px-4 border-b">
                <CardTitle className="text-base font-semibold">Add Custom Product / Pre-Order Item</CardTitle>
              </CardHeader>
              <CardContent className="p-3 sm:p-4">
                <form onSubmit={handleAddCustomProduct} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-5 min-w-[140px]">
                    <Input
                      placeholder="Product Name / Details *"
                      required
                      value={customProduct.name}
                      onChange={(e) => setCustomProduct({ ...customProduct, name: e.target.value })}
                      className="w-full text-sm h-10"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      type="number"
                      placeholder="Price (৳) *"
                      required
                      min="0"
                      step="0.01"
                      value={customProduct.price}
                      onChange={(e) => setCustomProduct({ ...customProduct, price: e.target.value })}
                      className="w-full text-sm h-10 text-right"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      type="number"
                      placeholder="Qty *"
                      required
                      min="1"
                      value={customProduct.quantity}
                      onChange={(e) => setCustomProduct({ ...customProduct, quantity: e.target.value })}
                      className="w-full text-sm h-10 text-center"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full h-10 px-3 bg-primary text-primary-foreground font-semibold rounded-md hover:bg-primary/90 transition-all text-sm shadow cursor-pointer whitespace-nowrap"
                    >
                      Add to Cart
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Barcode & Active Order Items */}
            <Card className="shadow-sm border">
              <CardContent className="p-3 sm:p-4">
                <Input
                  placeholder="Scan Barcode & Press Enter (For Regular Products)..."
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={handleBarcodeScan}
                  className="mb-3 h-10 text-sm"
                />
                <div className="space-y-2 max-h-[35vh] min-h-[120px] overflow-y-auto pr-1">
                  {cart.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                      <p className="text-sm">Order cart is empty</p>
                      <p className="text-xs text-muted-foreground/70 mt-1">Add custom product above or select below</p>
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
                            >
                              −
                            </button>
                            <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => dispatch(updateCartItemQuantity({ id: item.id, delta: 1 }))}
                              className="w-6 h-7 flex items-center justify-center text-xs font-bold hover:bg-muted cursor-pointer"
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
                            className="w-7 h-7 flex items-center justify-center rounded-md text-destructive hover:bg-destructive/10 text-xs font-bold cursor-pointer"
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
            <Card className="shadow-sm border">
              <CardHeader className="py-3 px-4 border-b">
                <CardTitle className="text-base font-semibold">
                  Showroom Products ({visibleProducts.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 sm:p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[380px] overflow-y-auto pr-1">
                  {visibleProducts.map((p: any) => (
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
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewImage({ src: getImageUrl(p.image), name: p.name });
                              }}
                              className="absolute top-2 right-2 px-2 py-1 rounded-md bg-black/60 text-white text-[10px] font-semibold cursor-pointer"
                            >
                              Full View
                            </button>
                          </>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-muted-foreground/50 text-xs">
                            No Image
                          </div>
                        )}
                        <span className="absolute top-2 left-2 text-[10px] font-bold bg-white/90 text-foreground px-2 py-0.5 rounded-full">
                          Stock: {p.stock}
                        </span>
                      </div>
                      <div className="p-3">
                        <div className="font-semibold text-sm line-clamp-2">{p.name}</div>
                        <div className="mt-2 pt-2 border-t flex items-center justify-between">
                          <span className="text-primary font-bold text-sm">৳ {Number(p.sellingPrice || 0).toFixed(2)}</span>
                          <span className="text-[11px] font-semibold text-primary/80">+ Add</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Order Summary */}
          <div className="w-full xl:w-[390px] 2xl:w-[430px] shrink-0">
            <Card className="shadow-md border sticky top-4">
              <CardHeader className="py-3 px-4 border-b">
                <CardTitle className="text-base font-bold">Sales Order Summary</CardTitle>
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
                    <div className="flex items-center justify-between border rounded-md px-2.5 py-1.5 bg-muted/40 text-xs">
                      <span className="font-semibold text-foreground truncate max-w-[200px]">
                        {customers.find((c: any) => String(c.id) === String(selectedCustomerId))?.name ||
                          selectedCustomerObj?.name ||
                          'Customer'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(undefined);
                          setSelectedCustomerObj(null);
                        }}
                        className="text-destructive font-bold hover:underline cursor-pointer ml-2"
                      >
                        Clear
                      </button>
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
                              }}
                            >
                              <div className="font-semibold">{c.name}</div>
                              <div className="text-[10px] text-muted-foreground">{c.phone}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Pricing Breakdown */}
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
                  {(vatAmount > 0 || deliveryCharge > 0) && (
                    <div className="pt-1.5 border-t border-border/50 space-y-1 text-[11px] text-muted-foreground">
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

                {/* Total & Paid */}
                <div className="bg-primary/5 p-3 rounded-lg border border-primary/20 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-sm text-primary">Total Payable</span>
                    <span className="font-bold text-lg sm:text-xl text-primary">৳ {Number(total || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-primary/10">
                    <span className="text-xs font-semibold text-green-700">Advance / Paid</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={Number(total || 0).toFixed(2)}
                      value={paidInput}
                      onChange={(e) => setPaidInput(e.target.value)}
                      className="w-28 h-8 text-right font-bold text-sm border-green-400 bg-white"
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

                {/* Payment Method */}
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs font-semibold"
                  >
                    {activePaymentMethods.map((pm: string) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoDownloadPdf}
                    onChange={(e) => {
                      setAutoDownloadPdf(e.target.checked);
                      if (typeof window !== 'undefined') {
                        localStorage.setItem('pos_auto_download_pdf', String(e.target.checked));
                      }
                    }}
                    className="rounded border-gray-300 text-primary"
                  />
                  <span>Auto-download PDF after creating order</span>
                </label>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => dispatch(holdSale())}
                    className="px-3 py-2 bg-secondary text-secondary-foreground font-medium rounded-md text-xs hover:bg-secondary/80 cursor-pointer"
                  >
                    Hold Order
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      dispatch(clearCart());
                      setPaidInput('');
                      setPaymentMethod(defaultPaymentMethod);
                    }}
                    className="px-3 py-2 bg-destructive/10 text-destructive font-medium rounded-md text-xs hover:bg-destructive/20 border border-destructive/20 cursor-pointer"
                  >
                    Clear Cart
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || !profile || cart.length === 0}
                    onClick={handleCheckout}
                    className="col-span-2 px-4 py-3 bg-primary text-primary-foreground font-bold rounded-lg hover:bg-primary/90 text-sm sm:text-base shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Creating Order...' : 'Create Order & Print'}
                  </button>
                </div>

                {holdSales.length > 0 && (
                  <div className="pt-2 border-t">
                    <h4 className="text-xs font-semibold text-muted-foreground mb-1.5">Held Orders ({holdSales.length})</h4>
                    <div className="space-y-1.5 max-h-[100px] overflow-y-auto">
                      {holdSales.map((sale) => (
                        <button
                          key={sale.id}
                          type="button"
                          onClick={() => dispatch(restoreHoldSale(sale.id))}
                          className="w-full text-left px-2.5 py-1.5 border border-primary/30 rounded text-xs hover:bg-primary/5 flex items-center justify-between cursor-pointer"
                        >
                          <span>Order #{sale.id.slice(-4)}</span>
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

        {/* Recent Sales & Custom Orders History */}
        <Card className="shadow-sm border">
          <CardHeader className="py-3 px-4 border-b">
            <CardTitle className="text-base font-bold">Recent Sales &amp; Custom Orders ({recentOrders.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            {recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No sales orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-muted-foreground">
                      <th className="py-2.5 px-3 font-semibold">Invoice No</th>
                      <th className="py-2.5 px-3 font-semibold">Date</th>
                      <th className="py-2.5 px-3 font-semibold">Showroom</th>
                      <th className="py-2.5 px-3 font-semibold">Customer</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Net Total</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Paid</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Due</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((order: any) => (
                      <tr key={order.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="py-2.5 px-3 font-semibold">{order.invoiceNo}</td>
                        <td className="py-2.5 px-3 text-muted-foreground">{formatDateBD(order.createdAt)}</td>
                        <td className="py-2.5 px-3">{order.shop?.name || 'Showroom'}</td>
                        <td className="py-2.5 px-3">{order.customer?.name || 'Walk-in Customer'}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">৳ {Number(order.netTotal || 0).toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-700">৳ {Number(order.paid || 0).toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right text-destructive">৳ {Number(order.due || 0).toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              order.status === 'RETURNED'
                                ? 'bg-rose-100 text-rose-700'
                                : Number(order.due || 0) > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {order.status === 'RETURNED' ? 'RETURNED' : Number(order.due || 0) > 0 ? 'DUE' : order.status || 'COMPLETED'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setInvoiceData(order)}
                            className="text-primary font-semibold hover:underline cursor-pointer"
                          >
                            View Invoice
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <SaleInvoiceModal
        invoiceData={invoiceData}
        titlePrefix="Sales Order"
        autoDownload={autoDownloadPdf}
        onClose={() => setInvoiceData(null)}
      />

      {previewImage && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div className="max-w-3xl w-full bg-card rounded-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <h3 className="font-bold text-sm truncate pr-4">{previewImage.name}</h3>
              <button type="button" onClick={() => setPreviewImage(null)} className="px-3 py-1 border rounded text-xs cursor-pointer">
                Close
              </button>
            </div>
            <div className="p-4 bg-white flex items-center justify-center max-h-[80vh]">
              <img src={previewImage.src} alt={previewImage.name} className="max-h-[72vh] object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}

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
                    setNewCustomer({ name: '', phone: '', phone2: '', email: '', address: '' });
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
                  <button type="button" onClick={() => setShowAddCustomerModal(false)} className="px-4 py-2 border rounded-md text-sm cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={isSavingCustomer} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm cursor-pointer disabled:opacity-50">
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
