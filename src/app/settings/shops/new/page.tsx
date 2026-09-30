'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '../../../../components/Sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { useCreateShopMutation } from '../../../../store/apiSlice';
import { fileToBase64 } from '../../../../lib/utils';
import toast from 'react-hot-toast';

export default function AddShopPage() {
  const router = useRouter();
  const [createShop] = useCreateShopMutation();

  const [shopForm, setShopForm] = useState({
    name: '',
    address: '',
    phone: '',
    phone2: '',
    email: '',
    logo: ''
  });

  const [categories, setCategories] = useState<{ name: string; description: string }[]>([]);
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });

  const handleAddCategory = () => {
    if (!newCategory.name.trim()) return;
    setCategories([...categories, { ...newCategory }]);
    setNewCategory({ name: '', description: '' });
  };

  const handleRemoveCategory = (index: number) => {
    setCategories(categories.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopForm.name.trim()) return;

    try {
      const submitData = {
        name: shopForm.name.trim(),
        address: shopForm.address.trim(),
        phone: shopForm.phone.trim(),
        phone2: shopForm.phone2.trim(),
        email: shopForm.email.trim(),
        logo: shopForm.logo || '',
        categories: categories.length > 0 ? categories : undefined
      };

      await createShop(submitData).unwrap();
      
      toast.success('Shop created successfully!');
      router.push('/settings');
    } catch (err: any) {
      console.error('Failed to create shop:', err);
      toast.error(err?.data?.message || 'Failed to create shop');
    }
  };

  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 p-8 overflow-y-auto">
        <div className="flex items-center gap-4 mb-6">
          <button onClick={() => router.push('/settings')} className="text-muted-foreground hover:text-foreground">
            &larr; Back to Settings
          </button>
          <h1 className="text-3xl font-bold text-foreground">Add New Shop</h1>
        </div>

        <form onSubmit={handleSubmit} className="max-w-4xl space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Shop Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium mb-1 block">Shop Name *</label>
                  <Input required value={shopForm.name} onChange={e => setShopForm({...shopForm, name: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Address</label>
                  <Input value={shopForm.address} onChange={e => setShopForm({...shopForm, address: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Phone 1</label>
                  <Input value={shopForm.phone} onChange={e => setShopForm({...shopForm, phone: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Phone 2 (Optional)</label>
                  <Input value={shopForm.phone2} onChange={e => setShopForm({...shopForm, phone2: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1 block">Email (Optional)</label>
                  <Input type="email" value={shopForm.email} onChange={e => setShopForm({...shopForm, email: e.target.value})} />
                </div>
                <div className="md:col-span-2">
                  <label className="text-sm font-medium mb-1 block">Logo Image (Optional)</label>
                  <Input type="file" accept="image/*" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        const base64 = await fileToBase64(file);
                        setShopForm({...shopForm, logo: base64});
                      } catch {
                        toast.error('Failed to process image');
                      }
                    }
                  }} />
                  {shopForm.logo && (
                    <div className="mt-4 flex flex-col items-center border p-2 rounded bg-white gap-2">
                      <img src={shopForm.logo} alt="Preview" className="h-20 object-contain" />
                      <button 
                        type="button" 
                        onClick={() => setShopForm({...shopForm, logo: ''})} 
                        className="text-xs text-destructive hover:underline"
                      >
                        Remove Logo
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Initial Categories (Optional)</CardTitle>
              <p className="text-sm text-muted-foreground">Add product categories specifically for this new shop.</p>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 mb-4 items-start">
                <div className="flex-1">
                  <Input 
                    placeholder="Category Name (e.g. Electronics)" 
                    value={newCategory.name} 
                    onChange={e => setNewCategory({...newCategory, name: e.target.value})}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddCategory(); } }}
                  />
                </div>
                <button type="button" onClick={handleAddCategory} className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md whitespace-nowrap font-medium hover:bg-secondary/80">
                  Add Category
                </button>
              </div>

              {categories.length > 0 && (
                <div className="mt-4 border rounded-md overflow-hidden bg-card">
                  {categories.map((cat, index) => (
                    <div key={index} className="flex justify-between items-center p-3 border-b last:border-0 hover:bg-muted/50">
                      <span className="font-medium text-foreground">{cat.name}</span>
                      <button type="button" onClick={() => handleRemoveCategory(index)} className="text-destructive text-sm font-medium hover:underline">
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-4 pt-4">
            <button type="button" onClick={() => router.push('/settings')} className="px-6 py-2 border rounded-md font-medium hover:bg-muted">
              Cancel
            </button>
            <button type="submit" className="px-8 py-2 bg-primary text-primary-foreground font-bold rounded-md hover:bg-primary/90 text-lg shadow-sm">
              Save Shop
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
