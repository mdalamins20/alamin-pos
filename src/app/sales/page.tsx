'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { SaleInvoiceModal } from '../../components/SaleInvoiceModal';
import { format } from 'date-fns';
import { getImageUrl } from '../../lib/utils';
import { Input } from '../../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { RootState } from '../../store';
import { addToCart, updateCartItemQuantity, removeFromCart, updateCartItemPrice, clearCart, setDiscount, setVat, holdSale, restoreHoldSale } from '../../store/posSlice';
import { 
  useLazyGetProductByBarcodeQuery, 
  useCreateSaleMutation, 
  useGetProductsQuery, 
  useGetCustomersQuery, 
  useCreateCustomerMutation, 
  useGetSettingsQuery,
  useGetShopsQuery,
  useGetAuthProfileQuery 
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function CustomOrderPage() {
  const dispatch = useDispatch();
  const cart = useSelector((state: RootState) => state.pos.cart);
  const discount = useSelector((state: RootState) => state.pos.discount);
  const vat = useSelector((state: RootState) => state.pos.vat);
  const holdSales = useSelector((state: RootState) => state.pos.holdSales);

  const [barcode, setBarcode] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<any>(undefined);
  const [selectedCustomerObj, setSelectedCustomerObj] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const submittingRef = useRef(false);
  
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [customerSearchText, setCustomerSearchText] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', phone2: '', address: '' });
  
  const [customProduct, setCustomProduct] = useState({ name: '', price: '', quantity: '1' });

  const [paidInput, setPaidInput] = useState<string>('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);
  
  const { data: products } = useGetProductsQuery({});
  const { data: customers } = useGetCustomersQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const { data: settings } = useGetSettingsQuery();
  const { data: shops } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const [activeShop, setActiveShop] = useState<any>(null);

  useEffect(() => {
    if (shops && shops.length > 0) {
      try {
        const saved = localStorage.getItem('selectedShops');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const found = shops.find((s: any) => String(s.id) === String(parsed[0]));
            setActiveShop(found || shops[0]);
            return;
          }
        }
      } catch (e) {}
      setActiveShop(shops[0]);
    }
  }, [shops]);
  
  const filteredCustomers = customers?.filter((c: any) => 
    c.name.toLowerCase().includes(customerSearchText.toLowerCase()) || 
    c.phone.includes(customerSearchText)
  );
// Removed triggerProductQuery
  const [createSale] = useCreateSaleMutation();

  const subTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const total = Math.max(0, subTotal - discount + vat);
  const actualPaid = paidInput === '' ? total : Math.max(0, parseFloat(paidInput) || 0);
  const dueAmount = Math.max(0, total - actualPaid);

  const handleBarcodeScan = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && barcode) {
      const data = products?.find((p: any) => 
        String(p.id) === barcode || 
        p.name.toLowerCase() === barcode.toLowerCase() ||
        (p.barcode && String(p.barcode).toLowerCase() === barcode.toLowerCase())
      );
      if (data && data.stock > 0) {
        dispatch(addToCart({
          id: data.id,
          productId: data.id,
          name: data.name,
          price: data.sellingPrice,
          minPrice: data.minPrice || 0,
          maxPrice: data.maxPrice || 0,
          quantity: 1,
          stock: data.stock || 0,
        }));
      } else if (data && data.stock <= 0) {
        toast.error('This product is out of stock (Quantity is 0). It cannot be sold.');
      } else {
        toast.error('Product not found!');
      }
      setBarcode('');
    }
  };

  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customProduct.name || !customProduct.price || !customProduct.quantity) return;
    
    dispatch(addToCart({
      id: 'custom-' + Date.now(),
      customName: customProduct.name,
      name: customProduct.name,
      price: parseFloat(customProduct.price) || 0,
      minPrice: 0,
      maxPrice: 0,
      quantity: parseInt(customProduct.quantity) || 1,
      stock: 999999
    }));
    
    setCustomProduct({ name: '', price: '', quantity: '1' });
  };

  const handleCheckout = async () => {
    if (submittingRef.current || isSubmitting) return;
    if (cart.length === 0) {
      toast.error('No products selected! Please add products to the cart.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    const resolvedCustomer = selectedCustomerId
      ? customers?.find((c: any) => String(c.id) === String(selectedCustomerId)) || selectedCustomerObj || null
      : { name: 'Walk-in Customer', phone: '' };

    const cartSnapshot = cart.map((item) => {
      const isCustom = String(item.id).startsWith('custom-');
      const pId = isCustom ? null : (item.productId || item.id);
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
        sellerId: profile?.id || 'admin',
        sellerName: profile?.name || 'Administrator',
        shopId: activeShop?.id || null,
        shop: activeShop || null,
        totalAmount: subTotal,
        discount: discount || 0,
        vat: vat || 0,
        netTotal: total,
        paid: actualPaid,
        due: dueAmount,
        paymentMethod: paymentMethod || 'Cash',
        status: 'PRE_ORDER',
        items: cartSnapshot,
      }).unwrap();

      const invoiceSnapshot = {
        ...response,
        items: response?.items?.length ? response.items : cartSnapshot,
        customer: response?.customer || resolvedCustomer,
        shop: response?.shop || activeShop || null,
        totalAmount: response?.totalAmount ?? subTotal,
        discount: response?.discount ?? (discount || 0),
        vat: response?.vat ?? (vat || 0),
        netTotal: response?.netTotal ?? total,
        paid: response?.paid ?? actualPaid,
        due: response?.due ?? dueAmount,
        paymentMethod: response?.paymentMethod || paymentMethod || 'Cash',
        sellerName: response?.sellerName || profile?.name || 'Staff',
      };

      // Clear cart & checkout fields IMMEDIATELY so duplicate clicks cannot re-submit
      dispatch(clearCart());
      setPaidInput('');
      setSelectedCustomerId(undefined);
      setSelectedCustomerObj(null);
      setCustomerSearchText('');

      toast.success(`Sales Order ${invoiceSnapshot.invoiceNo} created!`);
      setInvoiceData(invoiceSnapshot);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || 'Checkout failed!');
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
        {/* Left Column: Custom Product Form & Cart */}
        <div className="flex-1 flex flex-col min-w-0 gap-4 lg:gap-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Custom Orders</h1>
          
          {/* Add Custom Product (Fully Responsive Grid) */}
          <Card className="shadow-sm border">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-base font-semibold">Add Custom Product</CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <form onSubmit={handleAddCustomProduct} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 min-w-[140px]">
                  <Input 
                    placeholder="Product Name / Details *" 
                    required 
                    value={customProduct.name} 
                    onChange={e => setCustomProduct({...customProduct, name: e.target.value})} 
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
                    onChange={e => setCustomProduct({...customProduct, price: e.target.value})} 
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
                    onChange={e => setCustomProduct({...customProduct, quantity: e.target.value})} 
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
                autoFocus
                className="mb-3 h-10 text-sm"
              />
              <div className="space-y-2 max-h-[35vh] min-h-[140px] overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                    <p className="text-sm">Cart is empty</p>
                    <p className="text-xs text-muted-foreground/70 mt-1">Add custom product above or scan barcode</p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-2.5 bg-card border rounded-lg hover:border-primary/40 transition-colors gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-sm truncate text-foreground">{item.name}</h3>
                        <p className="text-xs text-muted-foreground">{item.quantity} x ৳ {Number(item.price || 0).toFixed(2)}</p>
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
                          onChange={(e) => dispatch(updateCartItemPrice({ id: item.id, price: parseFloat(e.target.value) || 0 }))}
                        />
                        <span className="font-bold text-primary text-sm w-20 text-right">৳ {(Number(item.price || 0) * Number(item.quantity || 1)).toFixed(2)}</span>
                        <button 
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
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-base font-semibold">Quick Add Products</CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 max-h-[520px] overflow-y-auto pr-1">
                {products?.filter((p: any) => Number(p.stock) > 0).map((p: any) => (
                  <div 
                    key={p.id} 
                    onClick={() => dispatch(addToCart({ 
                      id: p.id,
                      productId: p.id, 
                      name: p.name, 
                      price: p.sellingPrice, 
                      minPrice: p.minPrice || 0,
                      maxPrice: p.maxPrice || 0,
                      quantity: 1,
                      stock: p.stock || 0
                    }))}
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
                      <div className="font-semibold text-sm line-clamp-2 text-foreground group-hover:text-primary transition-colors">{p.name}</div>
                      <div className="mt-2 pt-2 border-t flex items-center justify-between">
                        <span className="text-primary font-bold text-sm sm:text-base">৳ {Number(p.sellingPrice || 0).toFixed(2)}</span>
                        <span className="text-[11px] font-semibold text-primary/80 group-hover:text-primary">+ Add</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Right Column: Order Summary */}
        <div className="w-full xl:w-[380px] 2xl:w-[420px] shrink-0">
          <Card className="shadow-md border sticky top-4">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-base font-bold">Custom Order Summary</CardTitle>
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
                      {customers?.find((c: any) => String(c.id) === String(selectedCustomerId))?.name || selectedCustomerObj?.name || 'Customer'}
                    </span>
                    <button 
                      onClick={() => { setSelectedCustomerId(undefined); setSelectedCustomerObj(null); }} 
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
                          👤 Walk-in Customer (Default)
                        </div>
                        {filteredCustomers?.map((c: any) => (
                          <div 
                            key={c.id} 
                            className="px-3 py-2 cursor-pointer hover:bg-muted text-xs"
                            onClick={() => {
                              setSelectedCustomerId(c.id);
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

              {/* Pricing Breakdown (Compact 2-col) */}
              <div className="bg-muted/40 p-2.5 rounded-lg space-y-1.5 border text-xs">
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground text-sm">৳ {Number(subTotal || 0).toFixed(2)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/60">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-muted-foreground">Discount</span>
                    <Input 
                      type="number" 
                      min="0"
                      value={discount} 
                      onChange={(e) => dispatch(setDiscount(Number(e.target.value)))}
                      className="w-16 h-7 text-xs text-right p-1"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-muted-foreground">VAT (%)</span>
                    <Input 
                      type="number" 
                      min="0"
                      value={vat} 
                      onChange={(e) => dispatch(setVat(Number(e.target.value)))}
                      className="w-16 h-7 text-xs text-right p-1"
                    />
                  </div>
                </div>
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
                    placeholder={Number(total || 0).toFixed(2)}
                    value={paidInput} 
                    onChange={(e) => setPaidInput(e.target.value)}
                    className="w-28 h-8 text-right font-bold text-sm border-green-400 focus-visible:ring-green-500 bg-white"
                  />
                </div>
                {dueAmount > 0 && (
                  <div className="flex justify-between items-center text-xs font-bold text-red-600 pt-1 border-t border-red-200">
                    <span>Due Balance:</span>
                    <span className="text-sm">৳ {Number(dueAmount || 0).toFixed(2)}</span>
                  </div>
                )}
              </div>

              {/* Payment Methods (Compact 3-col grid) */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Payment Method</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { name: 'Cash', icon: '/images/payment/cash.png' },
                    { name: 'bKash', icon: '/images/payment/bKash.png' },
                    { name: 'Nagad', icon: '/images/payment/Nagad.png' },
                    { name: 'Rocket', icon: '/images/payment/Rocket.png' },
                    { name: 'EMI', icon: '/images/payment/EMI.png' },
                    { name: 'Other', icon: '/images/payment/other_mfs.png' }
                  ].map((pm) => (
                    <button
                      key={pm.name}
                      type="button"
                      onClick={() => setPaymentMethod(pm.name)}
                      className={`flex items-center gap-1.5 p-1.5 rounded-md border transition-all text-left cursor-pointer ${
                        paymentMethod === pm.name ? 'border-primary bg-primary/15 ring-1 ring-primary font-bold' : 'border-border hover:bg-muted text-muted-foreground'
                      }`}
                    >
                      <div className="w-6 h-6 shrink-0 bg-white rounded p-0.5 border flex items-center justify-center overflow-hidden">
                        <img src={pm.icon} alt={pm.name} className="max-h-full max-w-full object-contain" />
                      </div>
                      <span className="text-[11px] truncate">{pm.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button 
                  type="button"
                  onClick={() => dispatch(holdSale())} 
                  className="px-3 py-2 bg-secondary text-secondary-foreground font-medium rounded-md text-xs hover:bg-secondary/80 cursor-pointer"
                >
                  Hold Sale
                </button>
                <button 
                  type="button"
                  onClick={() => dispatch(clearCart())} 
                  className="px-3 py-2 bg-destructive/10 text-destructive font-medium rounded-md text-xs hover:bg-destructive/20 border border-destructive/20 cursor-pointer"
                >
                  Clear Cart
                </button>
                <button 
                  type="button"
                  disabled={isSubmitting || cart.length === 0}
                  onClick={handleCheckout} 
                  className="col-span-2 px-4 py-3 bg-primary text-primary-foreground font-bold rounded-lg hover:bg-primary/90 text-sm sm:text-base shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Creating Order...' : 'Create Order & Print'}
                </button>
              </div>

              {holdSales.length > 0 && (
                <div className="mt-3 pt-2 border-t">
                  <h4 className="text-xs font-semibold text-muted-foreground mb-1.5">Held Sales ({holdSales.length})</h4>
                  <div className="space-y-1.5 max-h-[100px] overflow-y-auto">
                    {holdSales.map((sale) => (
                      <button 
                        key={sale.id} 
                        onClick={() => dispatch(restoreHoldSale(sale.id))} 
                        className="w-full text-left px-2.5 py-1.5 border border-primary/30 rounded text-xs hover:bg-primary/5 flex items-center justify-between"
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
        titlePrefix="Sales Order"
        autoDownload={true}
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
              <form onSubmit={async (e) => {
                e.preventDefault();
                if (isSavingCustomer) return;
                setIsSavingCustomer(true);
                try {
                  const result = await createCustomer(newCustomer).unwrap();
                  setSelectedCustomerId(result.id);
                  setSelectedCustomerObj(result);
                  setShowAddCustomerModal(false);
                  setNewCustomer({ name: '', phone: '', phone2: '', address: '' });
                  toast.success('Customer added and selected!');
                } catch (err: any) {
                  toast.error(err?.data?.message || 'Failed to create customer');
                } finally {
                  setIsSavingCustomer(false);
                }
              }} className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Full Name *</label>
                  <Input required value={newCustomer.name} onChange={e => setNewCustomer({...newCustomer, name: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium">Phone Number 1 *</label>
                  <Input required value={newCustomer.phone} onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium">Phone Number 2 (Optional)</label>
                  <Input value={newCustomer.phone2} onChange={e => setNewCustomer({...newCustomer, phone2: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium">Full Address *</label>
                  <Input required value={newCustomer.address} onChange={e => setNewCustomer({...newCustomer, address: e.target.value})} />
                </div>
                <div className="flex justify-end space-x-2 pt-4">
                  <button type="button" onClick={() => setShowAddCustomerModal(false)} className="px-4 py-2 border rounded-md text-sm font-medium hover:bg-muted">Cancel</button>
                  <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium">Save Customer</button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </AppLayout>
  );
}