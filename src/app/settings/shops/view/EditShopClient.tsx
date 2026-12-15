'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDynamicRouteId } from '../../../../lib/useDynamicRouteId';
import { Card, CardContent, CardHeader, CardTitle } from '../../../../components/ui/card';
import { ConfirmModal } from '../../../../components/ui/confirm-modal';
import { Input } from '../../../../components/ui/input';
import toast from 'react-hot-toast';
import { 
  useGetShopByIdQuery, 
  useUpdateShopMutation,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation
} from '../../../../store/apiSlice';
import { fileToBase64 } from '../../../../lib/utils';

export default function EditShopPage() {
  const router = useRouter();
  const shopId = useDynamicRouteId();

  const { data: shop, isLoading, refetch } = useGetShopByIdQuery(shopId, { skip: !shopId });
  const { data: shopCategories } = useGetCategoriesQuery({ shopId }, { skip: !shopId });
  const [updateShop] = useUpdateShopMutation();
  const [createCategory] = useCreateCategoryMutation();
  const [updateCategory] = useUpdateCategoryMutation();
  const [deleteCategory] = useDeleteCategoryMutation();

  const [shopForm, setShopForm] = useState({
    name: '',
    address: '',
    phone: '',
    phone2: '',
    email: '',
    logo: ''
  });

  const [existingCategories, setExistingCategories] = useState<any[]>([]);
  const [newCategories, setNewCategories] = useState<{ name: string; description: string }[]>([]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  
  const [editingCatId, setEditingCatId] = useState<string | number | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [categoryToDelete, setCategoryToDelete] = useState<{ id: string | number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (shop) {
      setShopForm({
        name: shop.name || '',
        address: shop.address || '',
        phone: shop.phone || '',
        phone2: shop.phone2 || '',
        email: shop.email || '',
        logo: shop.logo || ''
      });
      setExistingCategories(shop.categories || []);
    }
  }, [shop]);

  const handleAddNewCategory = async () => {
    if (!newCategoryInput.trim()) return;
    try {
      await createCategory({ 
        name: newCategoryInput.trim(), 
        shopId: shopId,
        description: '' 
      }).unwrap();
      setNewCategoryInput('');
      toast.success('Category added to Firestore successfully!');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to add category');
    }
  };

  const handleRemoveNewCategory = (index: number) => {
    setNewCategories(newCategories.filter((_, i) => i !== index));
  };

  const handleEditCatSave = async (catId: string | number) => {
    if (!editingCatName.trim()) return;
    try {
      await updateCategory({ id: catId, name: editingCatName.trim() }).unwrap();
      setEditingCatId(null);
      refetch();
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to update category');
    }
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCategory(categoryToDelete.id).unwrap();
      refetch();
      toast.success(`Category "${categoryToDelete.name}" deleted successfully`);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to delete category');
    } finally {
      setIsDeleting(false);
      setCategoryToDelete(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopForm.name.trim()) return;

    try {
      const submitData = {
        id: shopId,
        name: shopForm.name.trim(),
        address: shopForm.address.trim(),
        phone: shopForm.phone.trim(),
        phone2: shopForm.phone2.trim(),
        email: shopForm.email.trim(),
        logo: shopForm.logo || '',
        categories: newCategories.length > 0 ? newCategories : []
      };

      await updateShop(submitData).unwrap();
      
      toast.success('Shop updated successfully!');
      router.push('/settings');
    } catch (err: any) {
      console.error('Failed to update shop:', err);
      toast.error(err?.message || err?.data?.message || 'Failed to update shop');
    }
  };

  if (isLoading || !shopId) {
    return (
      <AppLayout><div className="flex-1 p-4 sm:p-8 flex items-center justify-center"><p className="text-xl">Loading shop data...</p></div></AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <div className="flex items-center gap-4 mb-6">
          <button onClick={() => router.push('/settings')} className="text-muted-foreground hover:text-foreground">
            &larr; Back to Settings
          </button>
          <h1 className="text-3xl font-bold text-foreground">Edit Shop: {shop?.name}</h1>
        </div>

        <div className="max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column: Shop Details */}
          <div className="space-y-6">
            <form id="shop-form" onSubmit={handleSubmit}>
              <Card>
                <CardHeader>
                  <CardTitle>Shop Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Shop Name *</label>
                    <Input required value={shopForm.name} onChange={e => setShopForm({...shopForm, name: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Address</label>
                    <Input value={shopForm.address} onChange={e => setShopForm({...shopForm, address: e.target.value})} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium mb-1 block">Phone 1</label>
                      <Input value={shopForm.phone} onChange={e => setShopForm({...shopForm, phone: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1 block">Phone 2</label>
                      <Input value={shopForm.phone2} onChange={e => setShopForm({...shopForm, phone2: e.target.value})} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Email</label>
                    <Input type="email" value={shopForm.email || ''} onChange={e => setShopForm({...shopForm, email: e.target.value})} />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Logo Image</label>
                    <Input type="file" accept="image/*" onChange={async e => {
                      if (e.target.files && e.target.files[0]) {
                        // Convert to base64 for immediate local preview
                        import('../../../../lib/utils').then(async ({ fileToBase64 }) => {
                          const base64 = await fileToBase64(e.target.files![0]);
                          setShopForm({...shopForm, logo: base64});
                        });
                      }
                    }} />
                    {shopForm.logo && (
                      <div className="mt-4 flex justify-center border p-2 rounded bg-white">
                        <img src={shopForm.logo} alt="Preview" className="h-20 object-contain" />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </form>
          </div>

          {/* Right Column: Categories */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Manage Categories</CardTitle>
                <p className="text-sm text-muted-foreground">Categories are completely isolated to this shop.</p>
              </CardHeader>
              <CardContent>
                {/* Add New Category Input */}
                <div className="flex gap-2 mb-6">
                  <Input 
                    placeholder="New Category Name..." 
                    value={newCategoryInput} 
                    onChange={e => setNewCategoryInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddNewCategory(); } }}
                  />
                  <button type="button" onClick={handleAddNewCategory} className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md whitespace-nowrap font-medium text-sm">
                    Add
                  </button>
                </div>

                {/* Display Pending New Categories */}
                {newCategories.length > 0 && (
                  <div className="mb-6 p-4 border border-dashed border-primary/50 bg-primary/5 rounded-md">
                    <h4 className="text-xs font-bold text-primary uppercase mb-2">Unsaved New Categories</h4>
                    <div className="space-y-2">
                      {newCategories.map((cat, index) => (
                        <div key={index} className="flex justify-between items-center text-sm bg-background p-2 rounded border">
                          <span>{cat.name}</span>
                          <button onClick={() => handleRemoveNewCategory(index)} className="text-destructive font-medium hover:underline text-xs">Remove</button>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2 italic">These will be saved when you save the shop.</p>
                  </div>
                )}

                {/* Display Existing Categories */}
                <h4 className="text-sm font-semibold mb-3 border-b pb-2">Existing Categories ({(shopCategories || existingCategories).length})</h4>
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                  {(shopCategories && shopCategories.length > 0 ? shopCategories : existingCategories).map((cat: any) => (
                    <div key={cat.id} className="flex justify-between items-center p-2 border rounded-md bg-card">
                      {editingCatId === cat.id ? (
                        <div className="flex flex-1 gap-2 mr-2">
                          <Input 
                            value={editingCatName} 
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="h-8 text-sm"
                            autoFocus
                          />
                          <button onClick={() => handleEditCatSave(cat.id)} className="px-2 py-1 bg-success text-success-foreground rounded text-xs font-medium">Save</button>
                          <button onClick={() => setEditingCatId(null)} className="px-2 py-1 bg-secondary text-secondary-foreground rounded text-xs font-medium">Cancel</button>
                        </div>
                      ) : (
                        <>
                          <span className="font-medium text-sm">{cat.name}</span>
                          <div className="flex gap-2">
                            <button 
                              onClick={() => { setEditingCatId(cat.id); setEditingCatName(cat.name); }} 
                              className="text-primary hover:underline text-xs font-medium"
                            >
                              Edit
                            </button>
                            <button 
                              type="button"
                              onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })} 
                              className="text-destructive hover:underline text-xs font-medium cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  {(shopCategories || existingCategories).length === 0 && (
                    <p className="text-sm text-muted-foreground italic text-center py-4">No categories created yet.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="max-w-6xl mt-6 flex justify-end gap-4 bg-card p-4 rounded-md shadow-sm border">
          <button type="button" onClick={() => router.push('/settings')} className="px-6 py-2 border rounded-md font-medium hover:bg-muted">
            Cancel
          </button>
          <button type="submit" form="shop-form" className="px-8 py-2 bg-primary text-primary-foreground font-bold rounded-md hover:bg-primary/90 text-lg shadow-sm">
            Save All Changes
          </button>
        </div>

        {/* In-App Confirmation Modal */}
        <ConfirmModal
          isOpen={!!categoryToDelete}
          title="Delete Category"
          message={`Are you sure you want to delete the category "${categoryToDelete?.name}"? This action cannot be undone.`}
          confirmText="Delete Category"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setCategoryToDelete(null)}
        />
      </div>
    </AppLayout>
  );
}