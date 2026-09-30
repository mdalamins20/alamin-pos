'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { downloadInvoicePDF } from '../../utils/pdfGenerator';
import Sidebar from '../../components/Sidebar';
import { format } from 'date-fns';
import { getImageUrl } from '../../lib/utils';
import { Input } from '../../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { RootState } from '../../store';
import { addToCart, removeFromCart, updateCartItemPrice, clearCart, setDiscount, setVat, holdSale, restoreHoldSale } from '../../store/posSlice';
import { useLazyGetProductByBarcodeQuery, useCreateSaleMutation, useGetProductsQuery, useGetCustomersQuery, useCreateCustomerMutation, useGetSettingsQuery } from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function CustomOrderPage() {
  const dispatch = useDispatch();
  const cart = useSelector((state: RootState) => state.pos.cart);
  const discount = useSelector((state: RootState) => state.pos.discount);
  const vat = useSelector((state: RootState) => state.pos.vat);
  const holdSales = useSelector((state: RootState) => state.pos.holdSales);

  const [barcode, setBarcode] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<any>(undefined);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [customerSearchText, setCustomerSearchText] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', phone2: '', address: '' });
  
  const [customProduct, setCustomProduct] = useState({ name: '', price: '', quantity: '1' });

  const [paidInput, setPaidInput] = useState<string>('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  
  const { data: products } = useGetProductsQuery({});
  const { data: customers } = useGetCustomersQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const { data: settings } = useGetSettingsQuery();
  
  const filteredCustomers = customers?.filter((c: any) => 
    c.name.toLowerCase().includes(customerSearchText.toLowerCase()) || 
    c.phone.includes(customerSearchText)
  );
// Removed triggerProductQuery
  const [createSale] = useCreateSaleMutation();

  const printRef = useRef(null);
  const handlePrint = () => {
    downloadInvoicePDF('sales-invoice-print-section', invoiceData?.invoiceNo || 'Order');
  };

  const subTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const total = subTotal - discount + vat;
  const actualPaid = paidInput === '' ? total : parseFloat(paidInput) || 0;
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
    if (!selectedCustomerId) {
      toast.error('Please select a customer first or add a new customer!');
      return;
    }
    if (cart.length === 0) {
      toast.error('No products selected! Please add products to the cart.');
      return;
    }

    try {
      const response = await createSale({
        customerId: selectedCustomerId,
        totalAmount: subTotal,
        discount,
        vat,
        netTotal: total,
        paid: actualPaid,
        paymentMethod: paymentMethod,
        status: 'PRE_ORDER',
        items: cart.map(item => ({
          productId: item.productId,
          customName: item.customName,
          quantity: item.quantity,
          unitPrice: item.price,
          total: item.price * item.quantity
        }))
      }).unwrap();
      
      setInvoiceData(response);
      
      setTimeout(async () => {
        await downloadInvoicePDF('sales-invoice-print-section', response.invoiceNo || 'Order');
        dispatch(clearCart());
        setPaidInput('');
      }, 500);
    } catch (err) {
      toast.error('Checkout failed!');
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
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex flex-1 gap-6 p-8 overflow-y-auto">
        <div className="flex-1 space-y-6">
          <h1 className="text-3xl font-bold text-foreground">Custom Orders</h1>
          
          <Card>
            <CardHeader>
              <CardTitle>Add Custom Product</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddCustomProduct} className="flex gap-4">
                <div className="flex-1">
                  <Input 
                    placeholder="Product Name / Details" 
                    required 
                    value={customProduct.name} 
                    onChange={e => setCustomProduct({...customProduct, name: e.target.value})} 
                  />
                </div>
                <div className="w-32">
                  <Input 
                    type="number" 
                    placeholder="Price" 
                    required 
                    min="0"
                    step="0.01"
                    value={customProduct.price} 
                    onChange={e => setCustomProduct({...customProduct, price: e.target.value})} 
                  />
                </div>
                <div className="w-24">
                  <Input 
                    type="number" 
                    placeholder="Qty" 
                    required 
                    min="1"
                    value={customProduct.quantity} 
                    onChange={e => setCustomProduct({...customProduct, quantity: e.target.value})} 
                  />
                </div>
                <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md whitespace-nowrap">Add to Cart</button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <Input 
                placeholder="Scan Barcode & Press Enter (For Regular Products)..." 
                value={barcode} 
                onChange={(e) => setBarcode(e.target.value)} 
                onKeyDown={handleBarcodeScan}
                autoFocus
                className="mb-4"
              />
              <div className="space-y-4 max-h-[500px] overflow-y-auto">
                {cart.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">Cart is empty</p>
                ) : (
                  cart.map((item) => (
                    <div key={item.id} className="flex justify-between items-center p-3 border rounded-md">
                      <div>
                        <h3 className="font-semibold">{item.name}</h3>
                        <p className="text-sm text-muted-foreground">{item.quantity} x</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <Input 
                          type="number"
                          className="w-24 text-right h-8"
                          value={item.price}
                          onBlur={(e) => handlePriceChange(item.id, item.minPrice, item.maxPrice, e.target.value)}
                          onChange={(e) => dispatch(updateCartItemPrice({ id: item.id, price: parseFloat(e.target.value) || 0 }))}
                        />
                        <span className="font-bold text-primary w-20 text-right">৳ {(item.price * item.quantity).toFixed(2)}</span>
                        <button onClick={() => dispatch(removeFromCart(item.id))} className="text-destructive text-sm font-bold">X</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Quick Add Products</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-h-[300px] overflow-y-auto">
                {products?.filter((p: any) => p.stock > 0).map((p: any) => (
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
                    className="border p-3 rounded-md cursor-pointer hover:bg-muted/50 transition-colors text-center"
                  >
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-primary font-bold mt-2">৳ {p.sellingPrice}</div>
                    <div className="text-xs text-muted-foreground mt-1">Stock: {p.stock}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        
        <div className="w-[400px]">
          <Card>
            <CardHeader>
              <CardTitle>Custom Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 mb-4 relative">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-semibold">Customer</label>
                  <button 
                    type="button" 
                    onClick={() => setShowAddCustomerModal(true)}
                    className="text-xs text-primary font-bold hover:underline"
                  >
                    + Add Customer
                  </button>
                </div>
                
                {selectedCustomerId ? (
                  <div className="flex items-center justify-between border rounded-md px-3 py-2 bg-muted/30">
                    <span className="text-sm font-medium">{customers?.find((c: any) => c.id === selectedCustomerId)?.name}</span>
                    <button onClick={() => setSelectedCustomerId(undefined)} className="text-destructive text-xs font-bold px-2 py-1 hover:bg-destructive/10 rounded">Remove</button>
                  </div>
                ) : (
                  <div>
                    <Input 
                      placeholder="Search by name or phone..."
                      value={customerSearchText}
                      onChange={(e) => {
                        setCustomerSearchText(e.target.value);
                        setShowCustomerDropdown(true);
                      }}
                      onFocus={() => setShowCustomerDropdown(true)}
                      onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 200)}
                    />
                    {showCustomerDropdown && (
                      <div className="absolute z-10 w-full mt-1 bg-background border rounded-md shadow-lg max-h-[200px] overflow-y-auto">
                        <div 
                          className="px-3 py-2 cursor-pointer hover:bg-muted text-sm border-b"
                          onClick={() => {
                            setSelectedCustomerId(undefined);
                            setShowCustomerDropdown(false);
                          }}
                        >
                          Walk-in Customer
                        </div>
                        {filteredCustomers?.map((c: any) => (
                          <div 
                            key={c.id} 
                            className="px-3 py-2 cursor-pointer hover:bg-muted text-sm"
                            onClick={() => {
                              setSelectedCustomerId(c.id);
                              setShowCustomerDropdown(false);
                              setCustomerSearchText('');
                            }}
                          >
                            <div className="font-semibold">{c.name}</div>
                            <div className="text-xs text-muted-foreground">{c.phone}</div>
                          </div>
                        ))}
                        {filteredCustomers?.length === 0 && (
                          <div className="px-3 py-2 text-sm text-muted-foreground text-center">No customers found</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>৳ {subTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center gap-4">
                <span>Discount</span>
                <Input 
                  type="number" 
                  value={discount} 
                  onChange={(e) => dispatch(setDiscount(Number(e.target.value)))}
                  className="w-24 text-right"
                />
              </div>
              <div className="flex justify-between items-center gap-4">
                <span>VAT</span>
                <Input 
                  type="number" 
                  value={vat} 
                  onChange={(e) => dispatch(setVat(Number(e.target.value)))}
                  className="w-24 text-right"
                />
              </div>
              <div className="border-t pt-4 flex justify-between font-bold text-xl text-primary">
                <span>Total</span>
                <span>৳ {total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center gap-4 mt-2">
                <span className="font-semibold text-green-600">Paid Amount</span>
                <Input 
                  type="number" 
                  placeholder={total.toFixed(2)}
                  value={paidInput} 
                  onChange={(e) => setPaidInput(e.target.value)}
                  className="w-24 text-right border-green-300 focus-visible:ring-green-500"
                />
              </div>
              {dueAmount > 0 && (
                <div className="flex justify-between font-bold text-lg text-red-500 mt-2">
                  <span>Due Amount</span>
                  <span>৳ {dueAmount.toFixed(2)}</span>
                </div>
              )}

              <div className="space-y-2 mt-4">
                <label className="text-sm font-semibold">Payment Method</label>
                <div className="grid grid-cols-3 gap-2">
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
                      className={`flex flex-col items-center justify-center p-2 rounded-md border-2 transition-all ${
                        paymentMethod === pm.name ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50 hover:bg-muted'
                      }`}
                    >
                      <img src={pm.icon} alt={pm.name} className="h-8 object-contain mb-1" />
                      <span className="text-xs font-semibold">{pm.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-3 mt-6">
                <button onClick={() => dispatch(holdSale())} className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md">Hold Sale</button>
                <button onClick={() => dispatch(clearCart())} className="px-4 py-2 bg-destructive text-white rounded-md">Cancel</button>
                <button onClick={handleCheckout} className="col-span-2 px-4 py-3 bg-primary text-primary-foreground font-bold rounded-md hover:bg-primary/90 text-lg shadow-md transition-all">Create Order & Print</button>
              </div>

              {holdSales.length > 0 && (
                <div className="mt-8">
                  <h3 className="font-bold mb-2">Held Sales</h3>
                  <div className="space-y-2">
                    {holdSales.map((sale) => (
                      <button key={sale.id} onClick={() => dispatch(restoreHoldSale(sale.id))} className="w-full text-left px-3 py-2 border border-primary/30 rounded text-sm hover:bg-primary/5">
                        Restore Sale #{sale.id.slice(-4)} ({sale.cart.length} items)
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      
      {/* Hidden print template - Full A4 Invoice Design */}
      <div className="hidden">
        <div id="sales-invoice-print-section" className="p-10 mx-auto text-black bg-white flex flex-col" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
          {/* Header */}
          <div className="flex justify-between items-start mb-6">
            <div className="flex flex-col items-start gap-2">
              {settings?.logo && (
                <img src={getImageUrl(settings.logo)} alt="Shop Logo" className="w-24 h-24 rounded border-2 border-primary object-contain p-1" />
              )}
              <h2 className="text-3xl font-bold text-primary uppercase tracking-wide">{settings?.shopName || 'Al-Amin POS'}</h2>
            </div>
            <div className="text-right text-sm text-gray-800 flex flex-col items-end">
              <p className="whitespace-pre-line">{settings?.address || '123 Super Market, Dhaka, Bangladesh'}</p>
              <p className="font-bold text-primary mt-1">Phone: {settings?.phone || '+880 1234 56789'}</p>
              {settings?.email && <p>Email: {settings.email}</p>}
            </div>
          </div>

          {/* Title Bar */}
          <div className="flex justify-end mb-8 relative">
            <div className="absolute right-0 top-0 bottom-0 w-2/3 bg-primary/10 -z-10 rounded-l-full" style={{ transform: 'skewX(-20deg)', transformOrigin: 'top right' }}></div>
            <div className="absolute right-0 top-0 bottom-0 w-1/2 bg-primary/10 -z-10"></div>
            
            <div className="py-2 pr-4 pl-12">
              <h1 className="text-3xl font-bold text-primary">Sales Order {invoiceData?.invoiceNo || 'ORD-PENDING'}</h1>
            </div>
          </div>

          {/* Customer Details */}
          <div className="mb-6 text-sm text-gray-800 border-l-4 border-primary pl-4">
            <h3 className="text-lg font-bold text-gray-700 mb-2">Bill To:</h3>
            {selectedCustomerId ? (
              <>
                <p className="font-bold text-lg">{customers?.find((c: any) => c.id === selectedCustomerId)?.name}</p>
                {customers?.find((c: any) => c.id === selectedCustomerId)?.address && <p>{customers?.find((c: any) => c.id === selectedCustomerId)?.address}</p>}
                <p>Phone: {customers?.find((c: any) => c.id === selectedCustomerId)?.phone}</p>
                {customers?.find((c: any) => c.id === selectedCustomerId)?.phone2 && <p>Alt Phone: {customers?.find((c: any) => c.id === selectedCustomerId)?.phone2}</p>}
              </>
            ) : (
              <p className="font-bold text-lg">Walk-in Customer</p>
            )}
          </div>

          {/* Meta Row */}
          <div className="flex mb-8 text-sm text-gray-800 bg-gray-50 p-4 rounded border border-gray-200">
            <div className="w-1/4">
              <p className="font-bold mb-1 text-gray-600">Invoice Date</p>
              <p>{new Date().toLocaleDateString('en-GB')}</p>
            </div>
            <div className="w-1/4">
              <p className="font-bold mb-1 text-gray-600">Time</p>
              <p>{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
            </div>
            <div className="w-1/4">
              <p className="font-bold mb-1 text-gray-600">Source</p>
              <p>{invoiceData?.invoiceNo || '-'}</p>
            </div>
            <div className="w-1/4">
              <p className="font-bold mb-1 text-gray-600">Salesperson:</p>
              <p>{'Unknown'}</p>
            </div>
          </div>

          <table className="w-full mb-8 text-left border-collapse text-sm text-gray-800">
            <thead>
              <tr className="bg-primary text-primary-foreground">
                <th className="py-3 px-4 font-semibold uppercase text-sm w-12 text-center">#</th>
                <th className="py-3 px-4 font-semibold uppercase text-sm">Item Description</th>
                <th className="py-3 px-4 font-semibold uppercase text-sm text-center w-24">Qty</th>
                <th className="py-3 px-4 font-semibold uppercase text-sm text-right w-32">Unit Price</th>
                <th className="py-3 px-4 font-semibold uppercase text-sm text-right w-32">Total</th>
              </tr>
            </thead>
            <tbody>
              {cart.map((item, index) => (
                <tr key={item.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="py-3 px-4 text-gray-700 text-center">{index + 1}</td>
                  <td className="py-3 px-4 font-medium text-gray-800">
                    {item.customName || item.name}

                  </td>
                  <td className="py-3 px-4 text-gray-700 text-center">{item.quantity}</td>
                  <td className="py-3 px-4 text-gray-700 text-right">৳ {item.price.toFixed(2)}</td>
                  <td className="py-3 px-4 text-gray-800 font-semibold text-right">৳ {(item.price * item.quantity).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Bottom Section */}
          <div className="flex justify-between items-start text-sm">
            {/* Left Notes */}
            <div className="w-1/2 text-gray-800 pr-4">
              <p className="mb-4">Payment Communication: <span className="font-bold">{invoiceData?.invoiceNo}</span></p>
              
              <div className="mt-4 mb-4">
                <h4 className="font-bold text-gray-800 mb-2 border-b border-gray-200 pb-1">Payment Details</h4>
                <table className="w-full text-sm">
                  <tbody>
                    <tr className="border-b border-gray-100 last:border-0">
                      <td className="py-1 text-gray-600">{new Date().toLocaleDateString('en-GB')}</td>
                      <td className="py-1 text-gray-600 uppercase">{paymentMethod}</td>
                      <td className="py-1 text-right font-semibold text-green-600">৳ {actualPaid.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right Totals */}
            <div className="w-[45%]">
              <div className="flex justify-between py-2 bg-gray-50 px-2 border-b border-white">
                <span>Subtotal</span>
                <span>৳ {subTotal.toFixed(2)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between py-2 px-2 border-b border-white">
                  <span>Discount</span>
                  <span className="text-red-500">- ৳ {discount.toFixed(2)}</span>
                </div>
              )}
              {vat > 0 && (
                <div className="flex justify-between py-2 px-2 border-b border-white">
                  <span>VAT</span>
                  <span>+ ৳ {vat.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between py-2 px-2 text-primary font-bold border-b border-gray-300 text-lg mt-2">
                <span>Net Total</span>
                <span>৳ {total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between py-2 px-2 border-b border-gray-300 text-green-700">
                <span className="font-semibold">Paid Amount</span>
                <span className="font-bold">৳ {actualPaid.toFixed(2)}</span>
              </div>
              {dueAmount > 0 && (
                <div className="flex justify-between py-2 px-2 font-bold text-red-600">
                  <span>Due Amount</span>
                  <span>৳ {dueAmount.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Footer terms */}
          <div className="mt-auto pt-8 border-t-2 border-gray-200 text-xs text-gray-800 pb-2">
            <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">Terms & Conditions</h4>
            <ul className="list-disc list-inside space-y-1 text-gray-600">
              <li>Goods sold are not returnable without a valid receipt.</li>
              <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
              <li>Please check your items carefully before leaving the premises.</li>
              <li>Thank you for choosing {settings?.shopName || 'Al-Amin POS'}! We appreciate your business.</li>
            </ul>
            <p className="text-center text-xs text-gray-400 mt-6">Powered by Al-amin POS</p>
          </div>
        </div>
      </div>
      {/* Add Customer Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Add New Customer</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const result = await createCustomer(newCustomer).unwrap();
                  setSelectedCustomerId(result.id);
                  setShowAddCustomerModal(false);
                  setNewCustomer({ name: '', phone: '', phone2: '', address: '' });
                } catch (err: any) {
                  toast.error(err?.data?.message || 'Failed to create customer');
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
    </div>
  );
}
