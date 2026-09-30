'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import { useGetProductsQuery, useCreateProductMutation, useUpdateProductMutation, useDeleteProductMutation, useGetCategoriesQuery, useGetShopsQuery } from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import toast from 'react-hot-toast';
import { fileToBase64 } from '../../lib/utils';

export default function InventoryPage() {
  const { data: products, isLoading } = useGetProductsQuery({});
  const { data: categories } = useGetCategoriesQuery({});
  const { data: shops } = useGetShopsQuery({});
  const [createProduct] = useCreateProductMutation();
  const [updateProduct] = useUpdateProductMutation();
  const [deleteProduct] = useDeleteProductMutation();

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<any>(null);
  
  const [newProduct, setNewProduct] = useState({
    name: '',
    minPrice: '',
    purchasePrice: '',
    sellingPrice: '',
    maxPrice: '',
    stock: '',
    categoryId: '1',
    brandId: '1',
    shopId: '',
    colorVariant: '',
    sizeVariant: '',
    woodType: '',
    fabricType: '',
    image: null as string | null
  });

  const filteredProducts = products?.filter((p: any) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesView = viewMode === 'active' ? p.stock > 0 : p.stock <= 0;
    return matchesSearch && matchesView;
  }) || [];

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createProduct({
        name: newProduct.name,
        minPrice: parseFloat(newProduct.minPrice) || 0,
        purchasePrice: parseFloat(newProduct.purchasePrice),
        sellingPrice: parseFloat(newProduct.sellingPrice),
        maxPrice: parseFloat(newProduct.maxPrice) || 0,
        stock: parseInt(newProduct.stock) || 0,
        categoryId: newProduct.categoryId ? String(newProduct.categoryId) : (categories?.[0]?.id ? String(categories[0].id) : '1'),
        brandId: newProduct.brandId ? String(newProduct.brandId) : '1',
        shopId: newProduct.shopId ? String(newProduct.shopId) : undefined,
        colorVariant: newProduct.colorVariant,
        sizeVariant: newProduct.sizeVariant,
        woodType: newProduct.woodType,
        fabricType: newProduct.fabricType,
        image: newProduct.image
      }).unwrap();
      setShowAddModal(false);
      setNewProduct({ name: '', minPrice: '', purchasePrice: '', sellingPrice: '', maxPrice: '', stock: '', categoryId: '1', brandId: '1', shopId: '', colorVariant: '', sizeVariant: '', woodType: '', fabricType: '', image: null });
    } catch (err) {
      console.error('Failed to create product:', err);
      toast.error('Failed to add product. Make sure Category and Brand exist.');
    }
  };

  const handleEditClick = (product: any) => {
    setEditingProduct({
      id: product.id,
      name: product.name,
      minPrice: product.minPrice?.toString() || '0',
      purchasePrice: product.purchasePrice.toString(),
      sellingPrice: product.sellingPrice.toString(),
      maxPrice: product.maxPrice?.toString() || '0',
      stock: product.stock?.toString() || '0',
      categoryId: product.categoryId?.toString() || '1',
      brandId: product.brandId?.toString() || '1',
      shopId: product.shopId?.toString() || '',
      colorVariant: product.colorVariant || '',
      sizeVariant: product.sizeVariant || '',
      woodType: product.woodType || '',
      fabricType: product.fabricType || '',
      image: product.image || null
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProduct({
        id: editingProduct.id,
        name: editingProduct.name,
        minPrice: parseFloat(editingProduct.minPrice) || 0,
        purchasePrice: parseFloat(editingProduct.purchasePrice) || 0,
        sellingPrice: parseFloat(editingProduct.sellingPrice) || 0,
        maxPrice: parseFloat(editingProduct.maxPrice) || 0,
        stock: parseInt(editingProduct.stock) || 0,
        categoryId: editingProduct.categoryId ? String(editingProduct.categoryId) : '1',
        brandId: editingProduct.brandId ? String(editingProduct.brandId) : '1',
        shopId: editingProduct.shopId ? String(editingProduct.shopId) : undefined,
        colorVariant: editingProduct.colorVariant,
        sizeVariant: editingProduct.sizeVariant,
        woodType: editingProduct.woodType,
        fabricType: editingProduct.fabricType,
        image: editingProduct.image
      }).unwrap();
      setShowEditModal(false);
      setEditingProduct(null);
    } catch (err: any) {
      console.warn('Failed to update product:', err);
      const errorMsg = err?.data?.message || 'Failed to update product.';
      toast.error(errorMsg);
    }
  };

  const handleDeleteClick = (id: any) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (deleteConfirmId !== null) {
      try {
        await deleteProduct(deleteConfirmId).unwrap();
        setDeleteConfirmId(null);
      } catch (err: any) {
        console.warn('Failed to delete product:', err);
        const errMsg = err?.data?.message || 'Failed to delete product. It might be linked to existing sales.';
        toast.error(errMsg);
        setDeleteConfirmId(null);
      }
    }
  };

  const cancelDelete = () => {
    setDeleteConfirmId(null);
  };

  const handleMinPriceChange = (val: string, isEditing: boolean) => {
    const minP = parseFloat(val) || 0;
    const cost = (minP - (minP * 0.20)).toFixed(2);
    const sell = (minP + (minP * 0.20)).toFixed(2);
    const maxP = (parseFloat(sell) + (parseFloat(sell) * 0.30)).toFixed(2);
    
    if (isEditing && editingProduct) {
      setEditingProduct({ ...editingProduct, minPrice: val, purchasePrice: cost, sellingPrice: sell, maxPrice: maxP });
    } else {
      setNewProduct({ ...newProduct, minPrice: val, purchasePrice: cost, sellingPrice: sell, maxPrice: maxP });
    }
  };

  /*
   * This duplicated module body was accidentally inserted into this handler.
   * Keep the page markup below while excluding the duplicate declarations.
   *
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import { useGetProductsQuery, useCreateProductMutation, useUpdateProductMutation, useDeleteProductMutation, useGetCategoriesQuery, useGetShopsQuery } from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import toast from 'react-hot-toast';
import { fileToBase64 } from '../../lib/utils';

export default function InventoryPage() {
  const { data: products, isLoading } = useGetProductsQuery({});
  const { data: categories } = useGetCategoriesQuery({});
  const { data: shops } = useGetShopsQuery({});
  const [createProduct] = useCreateProductMutation();
  const [updateProduct] = useUpdateProductMutation();
  const [deleteProduct] = useDeleteProductMutation();

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<any>(null);
  
  const [newProduct, setNewProduct] = useState({
    name: '',
    minPrice: '',
    purchasePrice: '',
    sellingPrice: '',
    maxPrice: '',
    stock: '',
    categoryId: '1',
    brandId: '1',
    shopId: '',
    colorVariant: '',
    sizeVariant: '',
    woodType: '',
    fabricType: '',
    image: null as string | null
  });

  const filteredProducts = products?.filter((p: any) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesView = viewMode === 'active' ? p.stock > 0 : p.stock <= 0;
    return matchesSearch && matchesView;
  }) || [];

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createProduct({
        name: newProduct.name,
        minPrice: parseFloat(newProduct.minPrice) || 0,
        purchasePrice: parseFloat(newProduct.purchasePrice),
        sellingPrice: parseFloat(newProduct.sellingPrice),
        maxPrice: parseFloat(newProduct.maxPrice) || 0,
        stock: parseInt(newProduct.stock) || 0,
        categoryId: newProduct.categoryId ? String(newProduct.categoryId) : (categories?.[0]?.id ? String(categories[0].id) : '1'),
        brandId: newProduct.brandId ? String(newProduct.brandId) : '1',
        shopId: newProduct.shopId ? String(newProduct.shopId) : undefined,
        colorVariant: newProduct.colorVariant,
        sizeVariant: newProduct.sizeVariant,
        woodType: newProduct.woodType,
        fabricType: newProduct.fabricType,
        image: newProduct.image
      }).unwrap();
      setShowAddModal(false);
      setNewProduct({ name: '', minPrice: '', purchasePrice: '', sellingPrice: '', maxPrice: '', stock: '', categoryId: '1', brandId: '1', shopId: '', colorVariant: '', sizeVariant: '', woodType: '', fabricType: '', image: null });
    } catch (err) {
      console.error('Failed to create product:', err);
      toast.error('Failed to add product. Make sure Category and Brand exist.');
    }
  };

  const handleEditClick = (product: any) => {
    setEditingProduct({
      id: product.id,
      name: product.name,
      minPrice: product.minPrice?.toString() || '0',
      purchasePrice: product.purchasePrice.toString(),
      sellingPrice: product.sellingPrice.toString(),
      maxPrice: product.maxPrice?.toString() || '0',
      stock: product.stock?.toString() || '0',
      categoryId: product.categoryId?.toString() || '1',
      brandId: product.brandId?.toString() || '1',
      shopId: product.shopId?.toString() || '',
      colorVariant: product.colorVariant || '',
      sizeVariant: product.sizeVariant || '',
      woodType: product.woodType || '',
      fabricType: product.fabricType || '',
      image: product.image || null
    });
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProduct({
        id: editingProduct.id,
        name: editingProduct.name,
        minPrice: parseFloat(editingProduct.minPrice) || 0,
        purchasePrice: parseFloat(editingProduct.purchasePrice) || 0,
        sellingPrice: parseFloat(editingProduct.sellingPrice) || 0,
        maxPrice: parseFloat(editingProduct.maxPrice) || 0,
        stock: parseInt(editingProduct.stock) || 0,
        categoryId: editingProduct.categoryId ? String(editingProduct.categoryId) : '1',
        brandId: editingProduct.brandId ? String(editingProduct.brandId) : '1',
        shopId: editingProduct.shopId ? String(editingProduct.shopId) : undefined,
        colorVariant: editingProduct.colorVariant,
        sizeVariant: editingProduct.sizeVariant,
        woodType: editingProduct.woodType,
        fabricType: editingProduct.fabricType,
        image: editingProduct.image
      }).unwrap();
      setShowEditModal(false);
      setEditingProduct(null);
    } catch (err: any) {
      console.warn('Failed to update product:', err);
      const errorMsg = err?.data?.message || 'Failed to update product.';
      toast.error(errorMsg);
    }
  };

  const handleDeleteClick = (id: any) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (deleteConfirmId !== null) {
      try {
        await deleteProduct(deleteConfirmId).unwrap();
        setDeleteConfirmId(null);
      } catch (err: any) {
        console.warn('Failed to delete product:', err);
        const errMsg = err?.data?.message || 'Failed to delete product. It might be linked to existing sales.';
        toast.error(errMsg);
        setDeleteConfirmId(null);
      }
    }
  };

  const cancelDelete = () => {
    setDeleteConfirmId(null);
  };

  const handleMinPriceChange = (val: string, isEditing: boolean) => {
    const minP = parseFloat(val) || 0;
    const cost = (minP - (minP * 0.20)).toFixed(2);
    const sell = (minP + (minP * 0.20)).toFixed(2);
    const maxP = (parseFloat(sell) + (parseFloat(sell) * 0.30)).toFixed(2);
    
    if (isEditing && editingProduct) {
      setEditingProduct({ ...editingProduct, minPrice: val, purchasePrice: cost, sellingPrice: sell, maxPrice: maxP });
    } else {
      setNewProduct({ ...newProduct, minPrice: val, purchasePrice: cost, sellingPrice: sell, maxPrice: maxP });
    }
  };



  */
  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-foreground">Inventory</h1>
          <button 
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md"
          >
            Add Product
          </button>
        </div>

        {showAddModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <Card className="w-full max-w-md">
              <CardHeader>
                <CardTitle>Add New Product</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddProduct} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Name *</label>
                      <Input required value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Image</label>
                      <Input type="file" accept="image/*" onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const base64 = await fileToBase64(file);
                            setNewProduct({...newProduct, image: base64});
                          } catch(err) {
                            toast.error('Failed to process image');
                          }
                        } else {
                          setNewProduct({...newProduct, image: null});
                        }
                      }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Minimum Price (Base) *</label>
                      <Input type="number" required value={newProduct.minPrice} onChange={e => handleMinPriceChange(e.target.value, false)} placeholder="Enter base price to auto-calculate others" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Purchase Price (Cost) *</label>
                      <Input type="number" required value={newProduct.purchasePrice} onChange={e => setNewProduct({...newProduct, purchasePrice: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Selling Price (Default) *</label>
                      <Input type="number" required value={newProduct.sellingPrice} onChange={e => setNewProduct({...newProduct, sellingPrice: e.target.value})} />
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Maximum Price</label>
                      <Input type="number" required value={newProduct.maxPrice} onChange={e => setNewProduct({...newProduct, maxPrice: e.target.value})} />
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Category *</label>
                      <select 
                        required
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 mt-1"
                        value={newProduct.categoryId}
                        onChange={(e) => setNewProduct({...newProduct, categoryId: e.target.value})}
                      >
                        <option value="" disabled>Select a category</option>
                        {categories?.map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Assign to Shop (Optional)</label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 mt-1"
                        value={newProduct.shopId}
                        onChange={(e) => setNewProduct({...newProduct, shopId: e.target.value})}
                      >
                        <option value="">Default Shop</option>
                        {shops?.map((s: any) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Color</label>
                      <Input value={newProduct.colorVariant} onChange={e => setNewProduct({...newProduct, colorVariant: e.target.value})} placeholder="e.g. Red, Black" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Size</label>
                      <Input value={newProduct.sizeVariant} onChange={e => setNewProduct({...newProduct, sizeVariant: e.target.value})} placeholder="e.g. L, XL, 5x7" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Wood Type</label>
                      <Input value={newProduct.woodType} onChange={e => setNewProduct({...newProduct, woodType: e.target.value})} placeholder="e.g. Segun, Mehogoni" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Fabric Type</label>
                      <Input value={newProduct.fabricType} onChange={e => setNewProduct({...newProduct, fabricType: e.target.value})} placeholder="e.g. Velvet, Cotton" />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Initial Stock</label>
                    <Input type="number" value={newProduct.stock} onChange={e => setNewProduct({...newProduct, stock: e.target.value})} />
                  </div>
                  <div className="flex justify-end space-x-2 pt-4">
                    <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border rounded-md">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Save</button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {showEditModal && editingProduct && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <Card className="w-full max-w-md">
              <CardHeader>
                <CardTitle>Edit Product</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleEditSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium">Name *</label>
                      <Input required value={editingProduct.name} onChange={e => setEditingProduct({...editingProduct, name: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Image</label>
                      <Input type="file" accept="image/*" onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const base64 = await fileToBase64(file);
                            setEditingProduct({...editingProduct, image: base64});
                          } catch(err) {
                            toast.error('Failed to process image');
                          }
                        } else {
                          setEditingProduct({...editingProduct, image: null});
                        }
                      }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Minimum Price (Base) *</label>
                      <Input type="number" required value={editingProduct.minPrice} onChange={e => handleMinPriceChange(e.target.value, true)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Purchase Price (Cost) *</label>
                      <Input type="number" required value={editingProduct.purchasePrice} onChange={e => setEditingProduct({...editingProduct, purchasePrice: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Selling Price (Default) *</label>
                      <Input type="number" required value={editingProduct.sellingPrice} onChange={e => setEditingProduct({...editingProduct, sellingPrice: e.target.value})} />
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Maximum Price</label>
                      <Input type="number" required value={editingProduct.maxPrice} onChange={e => setEditingProduct({...editingProduct, maxPrice: e.target.value})} />
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Category *</label>
                      <select 
                        required
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 mt-1"
                        value={editingProduct.categoryId}
                        onChange={(e) => setEditingProduct({...editingProduct, categoryId: e.target.value})}
                      >
                        <option value="" disabled>Select a category</option>
                        {categories?.map((c: any) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="text-sm font-medium">Assign to Shop (Optional)</label>
                      <select 
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 mt-1"
                        value={editingProduct.shopId}
                        onChange={(e) => setEditingProduct({...editingProduct, shopId: e.target.value})}
                      >
                        <option value="">Default Shop</option>
                        {shops?.map((s: any) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Color</label>
                      <Input value={editingProduct.colorVariant} onChange={e => setEditingProduct({...editingProduct, colorVariant: e.target.value})} placeholder="e.g. Red, Black" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Size</label>
                      <Input value={editingProduct.sizeVariant} onChange={e => setEditingProduct({...editingProduct, sizeVariant: e.target.value})} placeholder="e.g. L, XL, 5x7" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Wood Type</label>
                      <Input value={editingProduct.woodType} onChange={e => setEditingProduct({...editingProduct, woodType: e.target.value})} placeholder="e.g. Segun, Mehogoni" />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Fabric Type</label>
                      <Input value={editingProduct.fabricType} onChange={e => setEditingProduct({...editingProduct, fabricType: e.target.value})} placeholder="e.g. Velvet, Cotton" />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Stock</label>
                    <Input type="number" value={editingProduct.stock} onChange={e => setEditingProduct({...editingProduct, stock: e.target.value})} />
                  </div>
                  <div className="flex justify-end space-x-2 pt-4">
                    <button type="button" onClick={() => setShowEditModal(false)} className="px-4 py-2 border rounded-md">Cancel</button>
                    <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Update</button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {deleteConfirmId !== null && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <Card className="w-full max-w-sm">
              <CardHeader>
                <CardTitle className="text-destructive">Confirm Delete</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-6">Are you sure you want to delete this product? This action cannot be undone.</p>
                <div className="flex justify-end space-x-2">
                  <button onClick={cancelDelete} className="px-4 py-2 border rounded-md">Cancel</button>
                  <button onClick={confirmDelete} className="px-4 py-2 bg-destructive text-destructive-foreground rounded-md">Delete</button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}


        
        <Card>
          <CardHeader>
            <CardTitle>Products List</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row justify-between mb-4 gap-4">
              <input 
                type="text" 
                placeholder="Search by name..." 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full md:w-1/3 px-3 py-2 border rounded-md bg-background text-foreground"
              />
              <div className="flex gap-2">
                <button 
                  onClick={() => setViewMode('active')} 
                  className={`px-4 py-2 rounded-md font-semibold ${viewMode === 'active' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
                >
                  Active
                </button>
                <button 
                  onClick={() => setViewMode('archive')} 
                  className={`px-4 py-2 rounded-md font-semibold ${viewMode === 'archive' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
                >
                  Archive (Zero Stock)
                </button>
              </div>
            </div>
            
            {isLoading ? (
              <p>Loading products...</p>
            ) : filteredProducts.length === 0 ? (
              <p className="text-muted-foreground">No products found. Add a product to get started.</p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="py-2">Name</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Shop</th>
                    <th className="py-2">Price</th>
                    <th className="py-2">Stock</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((p: any) => (
                    <tr key={p.id} className="border-b hover:bg-muted/50">
                      <td className="py-2 font-medium">{p.name}</td>
                      <td className="py-2">{p.category?.name || '-'}</td>
                      <td className="py-2">{shops?.find((s: any) => s.id === p.shopId)?.name || 'Default'}</td>
                      <td className="py-2">৳ {p.sellingPrice}</td>
                      <td className="py-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold ${p.stock < 10 ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'}`}>
                          {p.stock}
                        </span>
                      </td>
                      <td className="py-2 space-x-2">
                        <button onClick={() => handleEditClick(p)} className="text-primary text-sm hover:underline">Edit</button>

                        <button onClick={() => handleDeleteClick(p.id)} className="text-destructive text-sm hover:underline ml-2">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
