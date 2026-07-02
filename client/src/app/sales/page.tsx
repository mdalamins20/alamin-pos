'use client';

import { useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useReactToPrint } from 'react-to-print';
import Sidebar from '../../components/Sidebar';
import { Input } from '../../components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { RootState } from '../../store';
import { addToCart, removeFromCart, updateCartItemPrice, clearCart, setDiscount, setVat, holdSale, restoreHoldSale } from '../../store/posSlice';
import { useLazyGetProductByBarcodeQuery, useCreateSaleMutation, useGetProductsQuery, useGetCustomersQuery, useCreateCustomerMutation, useGetSettingsQuery } from '../../store/apiSlice';

export default function CustomOrderPage() {
  const dispatch = useDispatch();
  const cart = useSelector((state: RootState) => state.pos.cart);
  const discount = useSelector((state: RootState) => state.pos.discount);
  const vat = useSelector((state: RootState) => state.pos.vat);
  const holdSales = useSelector((state: RootState) => state.pos.holdSales);

  const [barcode, setBarcode] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | undefined>(undefined);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  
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
  const [triggerProductQuery] = useLazyGetProductByBarcodeQuery();
  const [createSale] = useCreateSaleMutation();

  const printRef = useRef(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
  });

  const subTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const total = subTotal - discount + vat;
  const actualPaid = paidInput === '' ? total : parseFloat(paidInput) || 0;
  const dueAmount = Math.max(0, total - actualPaid);

  const handleBarcodeScan = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && barcode) {
      const { data } = await triggerProductQuery(barcode);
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
        alert('This product is out of stock (Quantity is 0). It cannot be sold.');
      } else {
        alert('Product not found!');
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
      
      setTimeout(() => {
        handlePrint();
        dispatch(clearCart());
        setPaidInput('');
      }, 300);
    } catch (err) {
      alert('Checkout failed!');
    }
  };

  const handlePriceChange = (id: string | number, minPrice: number, maxPrice: number, newPriceStr: string) => {
    const newPrice = parseFloat(newPriceStr);
    if (isNaN(newPrice)) return;

    if (newPrice < minPrice) {
      alert(`Price cannot be lower than minimum price: ৳ ${minPrice}`);
      dispatch(updateCartItemPrice({ id, price: minPrice }));
      return;
    }
    
    if (maxPrice > 0 && newPrice > maxPrice) {
      alert(`Price cannot be higher than maximum price: ৳ ${maxPrice}`);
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
                <select 
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card / POS</option>
                  <option value="MOBILE">Mobile Banking</option>
                  <option value="MIXED">Mixed</option>
                </select>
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
        <div ref={printRef} className="p-10 mx-auto text-black bg-white" style={{ width: '210mm', minHeight: '297mm', fontFamily: 'sans-serif' }}>
          {/* Header */}
          <div className="flex justify-between items-start mb-10 border-b-2 border-primary pb-6">
            <div>
              <h2 className="text-4xl font-bold text-primary mb-2 uppercase tracking-wide">{settings?.shopName || 'Al-Amin POS'}</h2>
              <p className="text-gray-600">{settings?.address || '123 Super Market, Dhaka, Bangladesh'}</p>
              <p className="text-gray-600">Phone: {settings?.phone || '+880 1234 56789'}</p>
              <p className="text-gray-600">Email: contact@alaminpos.com</p>
            </div>
            <div className="text-right">
              <h1 className="text-4xl font-bold text-gray-300 uppercase tracking-widest mb-2">Sales Order</h1>
              <p className="text-sm font-bold text-gray-800 bg-gray-100 inline-block px-2 py-1 rounded mb-1">{invoiceData?.invoiceNo || 'ORD-PENDING'}</p>
              <p className="text-sm font-semibold text-gray-700">Date: {new Date().toLocaleDateString('en-GB')}</p>
              <p className="text-sm font-semibold text-gray-700">Time: {new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: 'numeric', hour12: true })}</p>
            </div>
          </div>

          {/* Customer Details */}
          <div className="mb-10 bg-gray-50 p-4 rounded-lg border border-gray-200">
            <h3 className="text-lg font-bold text-primary border-b border-gray-300 pb-2 mb-3">Bill To:</h3>
            {selectedCustomerId ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="font-semibold text-gray-800 text-lg">{customers?.find((c: any) => c.id === selectedCustomerId)?.name}</p>
                  <p className="text-gray-600 mt-1">
                    <span className="font-medium text-gray-700">Phone:</span> {customers?.find((c: any) => c.id === selectedCustomerId)?.phone}
                  </p>
                  {customers?.find((c: any) => c.id === selectedCustomerId)?.phone2 && (
                    <p className="text-gray-600">
                      <span className="font-medium text-gray-700">Alt Phone:</span> {customers?.find((c: any) => c.id === selectedCustomerId)?.phone2}
                    </p>
                  )}
                </div>
                <div>
                  {customers?.find((c: any) => c.id === selectedCustomerId)?.address ? (
                    <p className="text-gray-600">
                      <span className="font-medium text-gray-700 block mb-1">Address:</span> 
                      {customers?.find((c: any) => c.id === selectedCustomerId)?.address}
                    </p>
                  ) : (
                    <p className="text-gray-500 italic">No address provided</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="font-semibold text-gray-800 text-lg">Walk-in Customer</p>
            )}
          </div>

          {/* Items Table */}
          <table className="w-full mb-10 text-left border-collapse">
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
                  <td className="py-3 px-4 font-medium text-gray-800">{item.customName || item.name}</td>
                  <td className="py-3 px-4 text-gray-700 text-center">{item.quantity}</td>
                  <td className="py-3 px-4 text-gray-700 text-right">৳ {item.price.toFixed(2)}</td>
                  <td className="py-3 px-4 text-gray-800 font-semibold text-right">৳ {(item.price * item.quantity).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Section */}
          <div className="flex justify-end mb-16">
            <div className="w-1/2 bg-gray-50 p-6 rounded-lg border border-gray-200">
              <div className="flex justify-between mb-3 text-gray-700">
                <span className="font-medium">Subtotal:</span>
                <span>৳ {subTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between mb-3 text-gray-700">
                <span className="font-medium">Discount:</span>
                <span className="text-red-500">- ৳ {discount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between mb-3 text-gray-700">
                <span className="font-medium">VAT:</span>
                <span>+ ৳ {vat.toFixed(2)}</span>
              </div>
              <div className="flex justify-between mt-4 pt-4 border-t border-gray-300">
                <span className="font-bold text-xl text-gray-900">Net Total:</span>
                <span className="font-bold text-xl text-primary">৳ {total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between mt-2 text-green-700">
                <span className="font-semibold">Paid Amount:</span>
                <span className="font-bold">৳ {actualPaid.toFixed(2)}</span>
              </div>
              {dueAmount > 0 && (
                <div className="flex justify-between mt-2 text-red-600 border-b border-red-200 pb-2">
                  <span className="font-bold text-lg">Due Amount:</span>
                  <span className="font-bold text-lg">৳ {dueAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between mt-4 text-sm text-gray-600">
                <span className="font-medium">Payment Method:</span>
                <span className="font-bold uppercase">{paymentMethod}</span>
              </div>
            </div>
          </div>

          {/* Footer & Policies */}
          <div className="mt-auto pt-8 border-t-2 border-gray-200">
            <h4 className="font-bold text-gray-800 mb-2 uppercase text-sm tracking-wider">Terms & Conditions</h4>
            <ul className="list-disc list-inside text-xs text-gray-600 space-y-1">
              <li>Goods sold are not returnable without a valid receipt.</li>
              <li>Warranty claims (if applicable) must be accompanied by the original invoice.</li>
              <li>Please check your items carefully before leaving the premises.</li>
              <li>Thank you for choosing Al-Amin POS! We appreciate your business.</li>
            </ul>
            <p className="text-center text-xs text-gray-400 mt-10">Powered by Antigravity IDE</p>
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
                  alert(err?.data?.message || 'Failed to create customer');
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
                  <label className="text-sm font-medium">Full Address (Optional)</label>
                  <Input value={newCustomer.address} onChange={e => setNewCustomer({...newCustomer, address: e.target.value})} />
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
