'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import Link from 'next/link';
import { getImageUrl } from '../../lib/utils';
import Sidebar from '../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import toast from 'react-hot-toast';
import { 
  useGetShopsQuery, 
  useDeleteShopMutation,
  useGetPaymentMethodsQuery,
  useCreatePaymentMethodMutation,
  useUpdatePaymentMethodMutation,
  useDeletePaymentMethodMutation
} from '../../store/apiSlice';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('shops');

  const { data: shops, isLoading: shopsLoading } = useGetShopsQuery({});
  const [deleteShop] = useDeleteShopMutation();

  const { data: paymentMethods, isLoading: pmLoading } = useGetPaymentMethodsQuery({});
  const [createPaymentMethod] = useCreatePaymentMethodMutation();
  const [updatePaymentMethod] = useUpdatePaymentMethodMutation();
  const [deletePaymentMethod] = useDeletePaymentMethodMutation();

  const [newPmName, setNewPmName] = useState('');
  const [editingPmId, setEditingPmId] = useState<string | number | null>(null);
  const [editingPmName, setEditingPmName] = useState('');

  const handleDeleteShop = async (id: any) => {
    if (confirm('Are you sure you want to delete this shop?')) {
      try {
        await deleteShop(id).unwrap();
        toast.success('Shop deleted successfully');
      } catch (err: any) {
        console.warn('Failed to delete shop:', err);
        const errorMsg = err?.data?.message || err?.message || 'Failed to delete shop.';
        toast.error(errorMsg);
      }
    }
  };

  const handleAddPm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) return;
    try {
      await createPaymentMethod({ name: newPmName.trim() }).unwrap();
      setNewPmName('');
    } catch (err) {
      console.error('Failed to add payment method', err);
      toast.error('Failed to add payment method');
    }
  };

  const handleEditPmSave = async (id: string | number) => {
    if (!editingPmName.trim()) return;
    try {
      await updatePaymentMethod({ id, name: editingPmName.trim() }).unwrap();
      setEditingPmId(null);
      setEditingPmName('');
    } catch (err) {
      console.error('Failed to update payment method', err);
      toast.error('Failed to update payment method');
    }
  };

  const handleDeletePm = async (id: string | number) => {
    if (confirm('Are you sure you want to delete this payment method?')) {
      try {
        await deletePaymentMethod(id).unwrap();
      } catch (err) {
        toast.error('Failed to delete payment method');
      }
    }
  };

  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 p-8 overflow-y-auto">
        <h1 className="text-3xl font-bold text-foreground mb-6">Settings</h1>
        
        <div className="flex flex-col md:flex-row gap-6">
          {/* Vertical Tabs Sidebar */}
          <div className="w-full md:w-64 space-y-2">
            <button 
              onClick={() => setActiveTab('shops')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors ${activeTab === 'shops' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              Shop Management
            </button>
            <button 
              onClick={() => setActiveTab('payment_methods')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors ${activeTab === 'payment_methods' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              Payment Methods
            </button>
          </div>

          {/* Tab Content */}
          <div className="flex-1">
            {activeTab === 'shops' && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Shops</CardTitle>
                  <Link href="/settings/shops/new" className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:bg-primary/90">
                    + Add New Shop
                  </Link>
                </CardHeader>
                <CardContent>
                  {shopsLoading ? (
                    <p>Loading shops...</p>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {shops?.map((shop: any) => (
                        <div key={shop.id} className="p-4 border rounded-md shadow-sm bg-card flex flex-col justify-between">
                          <div className="flex items-start gap-4 mb-4">
                            {shop?.logo ? (
                              <img src={getImageUrl(shop.logo)} alt="Logo" className="h-12 w-12 object-contain rounded-md border" />
                            ) : (
                              <div className="h-12 w-12 bg-muted rounded-md flex items-center justify-center text-muted-foreground font-bold">
                                {shop?.name ? shop.name.charAt(0).toUpperCase() : 'S'}
                              </div>
                            )}
                            <div>
                              <h3 className="font-bold text-lg leading-tight">{shop?.name || 'Unnamed Shop'}</h3>
                              {shop?.address && <p className="text-sm text-muted-foreground mt-1">{shop.address}</p>}
                              {(shop?.phone || shop?.phone2) && (
                                <p className="text-sm text-muted-foreground">
                                  {shop.phone} {shop.phone2 ? ` / ${shop.phone2}` : ''}
                                </p>
                              )}
                            </div>
                          </div>
                          
                          <div className="flex justify-end gap-2 mt-2 pt-4 border-t">
                            <Link href={`/settings/shops/${shop.id}`} className="px-3 py-1.5 bg-primary/10 text-primary font-medium rounded-md text-sm hover:bg-primary/20">
                              Edit Shop
                            </Link>
                            <button onClick={() => handleDeleteShop(shop.id)} className="px-3 py-1.5 bg-destructive/10 text-destructive font-medium rounded-md text-sm hover:bg-destructive/20">
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                      {shops?.length === 0 && <p className="text-muted-foreground text-sm col-span-2">No shops found.</p>}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {activeTab === 'payment_methods' && (
              <Card>
                <CardHeader>
                  <CardTitle>Global Payment Methods</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddPm} className="flex gap-4 mb-6">
                    <Input 
                      placeholder="e.g. Bkash, Nagad, DBBL" 
                      value={newPmName} 
                      onChange={(e) => setNewPmName(e.target.value)} 
                      required
                      className="max-w-xs"
                    />
                    <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md whitespace-nowrap">Add Method</button>
                  </form>

                  {pmLoading ? (
                    <p>Loading...</p>
                  ) : (
                    <div className="space-y-3 max-w-2xl">
                      {paymentMethods?.map((pm: any) => (
                        <div key={pm.id} className="flex justify-between items-center p-3 border rounded-md bg-card">
                          {editingPmId === pm.id ? (
                            <div className="flex flex-1 gap-2 mr-4">
                              <Input 
                                value={editingPmName} 
                                onChange={(e) => setEditingPmName(e.target.value)}
                                autoFocus
                              />
                              <button onClick={() => handleEditPmSave(pm.id)} className="px-3 py-1 bg-success text-success-foreground rounded text-sm font-medium">Save</button>
                              <button onClick={() => setEditingPmId(null)} className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-sm font-medium">Cancel</button>
                            </div>
                          ) : (
                            <>
                              <span className="font-semibold text-foreground uppercase tracking-wide">{pm.name}</span>
                              <div className="flex gap-3">
                                <button 
                                  onClick={() => {
                                    setEditingPmId(pm.id);
                                    setEditingPmName(pm.name);
                                  }} 
                                  className="text-primary hover:underline text-sm font-medium"
                                >
                                  Edit
                                </button>
                                <button onClick={() => handleDeletePm(pm.id)} className="text-destructive hover:underline text-sm font-medium">Delete</button>
                              </div>
                            </>
                          )}
                        </div>
                      ))}
                      {paymentMethods?.length === 0 && <p className="text-muted-foreground text-sm">No payment methods configured.</p>}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
