'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Upload, Plus, Save, Package, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import {
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useGetShopsQuery,
} from '../store/apiSlice';
import { fileToBase64, getImageUrl } from '../lib/utils';
import toast from 'react-hot-toast';

export interface ProductFormValues {
  name: string;
  barcode: string;
  minPrice: string;
  purchasePrice: string;
  sellingPrice: string;
  maxPrice: string;
  stock: string;
  categoryId: string;
  brandId: string;
  shopId: string;
  colorVariant: string;
  sizeVariant: string;
  woodType: string;
  fabricType: string;
  image: string | null;
}

interface ProductFormProps {
  mode: 'create' | 'edit';
  initialValues?: Partial<ProductFormValues>;
  isSubmitting: boolean;
  onSubmit: (payload: any) => Promise<void>;
  onAdjustStock?: (delta: number, reason: string) => Promise<void>;
}

const emptyValues: ProductFormValues = {
  name: '',
  barcode: '',
  minPrice: '',
  purchasePrice: '',
  sellingPrice: '',
  maxPrice: '',
  stock: '1',
  categoryId: '',
  brandId: '1',
  shopId: '',
  colorVariant: '',
  sizeVariant: '',
  woodType: '',
  fabricType: '',
  image: null,
};

export function ProductForm({
  mode,
  initialValues,
  isSubmitting,
  onSubmit,
  onAdjustStock,
}: ProductFormProps) {
  const router = useRouter();
  const { data: categories } = useGetCategoriesQuery({});
  const { data: shops } = useGetShopsQuery({});
  const [createCategory] = useCreateCategoryMutation();

  const [form, setForm] = useState<ProductFormValues>({
    ...emptyValues,
    ...initialValues,
  });

  const [showQuickCategory, setShowQuickCategory] = useState(false);
  const [quickCategoryName, setQuickCategoryName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);
  const [stockDelta, setStockDelta] = useState('');
  const [adjustingStock, setAdjustingStock] = useState(false);

  useEffect(() => {
    if (initialValues) {
      setForm((prev) => ({ ...prev, ...initialValues }));
    }
  }, [initialValues]);

  // Auto-select default showroom on create if only 1 shop exists
  useEffect(() => {
    if (mode === 'create' && !form.shopId && shops && shops.length === 1) {
      setForm((prev) => ({ ...prev, shopId: String(shops[0].id) }));
    }
  }, [mode, shops, form.shopId]);

  const handleMinPriceChange = (val: string) => {
    const minP = parseFloat(val) || 0;
    const cost = minP > 0 ? (minP - minP * 0.2).toFixed(2) : '';
    const sell = minP > 0 ? (minP + minP * 0.2).toFixed(2) : '';
    const maxP = sell ? (parseFloat(sell) + parseFloat(sell) * 0.3).toFixed(2) : '';
    setForm((prev) => ({
      ...prev,
      minPrice: val,
      purchasePrice: cost,
      sellingPrice: sell,
      maxPrice: maxP,
    }));
  };

  const handleQuickAddCategory = async () => {
    if (!quickCategoryName.trim() || creatingCat) return;
    setCreatingCat(true);
    try {
      const created = await createCategory({
        name: quickCategoryName.trim(),
        shopId: form.shopId || undefined,
        description: '',
      }).unwrap();
      setForm((prev) => ({ ...prev, categoryId: String(created.id) }));
      setQuickCategoryName('');
      setShowQuickCategory(false);
      toast.success(`Category "${created.name}" created & selected!`);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to add category.');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await fileToBase64(file);
      setForm((prev) => ({ ...prev, image: base64 }));
    } catch {
      toast.error('Failed to process image.');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Please enter product name.');
      return;
    }

    const minP = parseFloat(form.minPrice) || 0;
    const costP = parseFloat(form.purchasePrice) || 0;
    const sellP = parseFloat(form.sellingPrice) || 0;
    const maxP = parseFloat(form.maxPrice) || 0;

    // M14: Price ordering validation
    if (minP < 0 || costP < 0 || sellP < 0 || maxP < 0) {
      toast.error('Prices cannot be negative.');
      return;
    }
    if (minP > 0 && sellP < minP) {
      toast.error(`Selling price (৳${sellP}) cannot be lower than Minimum Price (৳${minP}).`);
      return;
    }
    if (maxP > 0 && sellP > maxP) {
      toast.error(`Selling price (৳${sellP}) cannot be higher than Maximum Price (৳${maxP}).`);
      return;
    }
    if (costP > 0 && sellP < costP) {
      toast('Note: Selling price is below purchase cost.', { icon: '⚠️' });
    }

    const chosenCatId = form.categoryId || (categories?.[0]?.id ? String(categories[0].id) : '');
    const chosenCat = categories?.find((c: any) => String(c.id) === String(chosenCatId));

    const payload: any = {
      name: form.name.trim(),
      barcode: form.barcode.trim() || '',
      minPrice: minP,
      purchasePrice: costP,
      sellingPrice: sellP,
      maxPrice: maxP,
      categoryId: chosenCatId,
      category: chosenCat || null,
      brandId: form.brandId || '1',
      shopId: form.shopId ? String(form.shopId) : undefined,
      colorVariant: form.colorVariant.trim(),
      sizeVariant: form.sizeVariant.trim(),
      woodType: form.woodType.trim(),
      fabricType: form.fabricType.trim(),
      image: form.image || null,
    };

    // H3: Only write initial stock on create; in edit mode stock is adjusted atomically via delta
    if (mode === 'create') {
      payload.stock = Math.max(0, parseInt(form.stock, 10) || 0);
    }

    await onSubmit(payload);
  };

  const handleApplyStockDelta = async () => {
    if (!onAdjustStock || adjustingStock) return;
    const delta = parseInt(stockDelta, 10);
    if (isNaN(delta) || delta === 0) {
      toast.error('Enter a non-zero quantity (e.g. 5 to add or -2 to deduct).');
      return;
    }
    setAdjustingStock(true);
    try {
      await onAdjustStock(delta, 'Manual Stock Adjustment');
      setStockDelta('');
    } finally {
      setAdjustingStock(false);
    }
  };

  return (
    <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
      <div className="max-w-5xl mx-auto">
        {/* Top Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push('/inventory')}
              className="p-2 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors cursor-pointer"
              aria-label="Back to Inventory"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                {mode === 'create' ? 'Add New Product' : 'Edit Product'}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {mode === 'create'
                  ? 'Add a new item to your showroom inventory with pricing, variants, and photo.'
                  : 'Update product details, stock count, pricing, or image.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => router.push('/inventory')}
              className="px-4 py-2.5 rounded-lg border border-border bg-card hover:bg-muted text-sm font-medium text-foreground cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-full-form"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold shadow-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <Save className="w-4 h-4" />
              {isSubmitting
                ? 'Saving...'
                : mode === 'create'
                ? 'Save Product'
                : 'Update Product'}
            </button>
          </div>
        </div>

        <form id="product-full-form" onSubmit={handleFormSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main 2 Columns */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Details */}
            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" />
                  Basic Information
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium block mb-1">Product Name *</label>
                    <Input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Royal Teak Wood Bed"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Barcode / SKU (Optional)</label>
                    <Input
                      value={form.barcode}
                      onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                      placeholder="Scan or type barcode"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-sm font-medium">Category *</label>
                      <button
                        type="button"
                        onClick={() => setShowQuickCategory((v) => !v)}
                        className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        New Category
                      </button>
                    </div>
                    <select
                      required={!showQuickCategory && Boolean(categories && categories.length > 0)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={form.categoryId}
                      onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    >
                      <option value="">
                        {categories && categories.length > 0
                          ? 'Select a category'
                          : 'No category yet — click "+ New Category"'}
                      </option>
                      {categories?.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    {showQuickCategory && (
                      <div className="mt-2 flex items-center gap-2">
                        <Input
                          value={quickCategoryName}
                          onChange={(e) => setQuickCategoryName(e.target.value)}
                          placeholder="Enter category name..."
                          className="h-9 text-xs"
                        />
                        <button
                          type="button"
                          disabled={creatingCat || !quickCategoryName.trim()}
                          onClick={handleQuickAddCategory}
                          className="px-3 h-9 rounded-md bg-primary text-primary-foreground text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          {creatingCat ? '...' : 'Add'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="text-sm font-medium block mb-1">Assign to Showroom</label>
                    <select
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={form.shopId}
                      onChange={(e) => setForm({ ...form, shopId: e.target.value })}
                    >
                      <option value="">All / Default Showroom</option>
                      {shops?.map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Pricing & Stock */}
            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base font-bold">Pricing &amp; Inventory Stock</CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium block mb-1">Minimum Price (Base) *</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.minPrice}
                      onChange={(e) => handleMinPriceChange(e.target.value)}
                      placeholder="Enter base price to auto-fill others"
                    />
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Auto-calculates suggested cost, selling, and max prices (editable).
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">
                      {mode === 'create' ? 'Initial Stock Quantity *' : 'Current Live Stock (Read-Only)'}
                    </label>
                    {mode === 'create' ? (
                      <Input
                        type="number"
                        min="0"
                        required
                        value={form.stock}
                        onChange={(e) => setForm({ ...form, stock: e.target.value })}
                      />
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            value={form.stock}
                            disabled
                            className="bg-muted font-bold w-24 text-center"
                          />
                          {onAdjustStock && (
                            <>
                              <Input
                                type="number"
                                placeholder="+5 or -2"
                                value={stockDelta}
                                onChange={(e) => setStockDelta(e.target.value)}
                                className="flex-1"
                              />
                              <button
                                type="button"
                                disabled={adjustingStock || !stockDelta.trim()}
                                onClick={handleApplyStockDelta}
                                className="px-3 h-10 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                              >
                                {adjustingStock ? '...' : 'Adjust (+/-)'}
                              </button>
                            </>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Use atomic Adjust (+/-) so concurrent POS sales are never overwritten.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-sm font-medium block mb-1">Purchase Price (Cost) *</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.purchasePrice}
                      onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Selling Price (Default) *</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={form.sellingPrice}
                      onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Maximum Price</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.maxPrice}
                      onChange={(e) => setForm({ ...form, maxPrice: e.target.value })}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Variants */}
            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base font-bold">Variants &amp; Specifications (Optional)</CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium block mb-1">Color</label>
                    <Input
                      value={form.colorVariant}
                      onChange={(e) => setForm({ ...form, colorVariant: e.target.value })}
                      placeholder="e.g. Walnut, Black, Natural"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Size / Dimensions</label>
                    <Input
                      value={form.sizeVariant}
                      onChange={(e) => setForm({ ...form, sizeVariant: e.target.value })}
                      placeholder="e.g. 6x7 ft, King, Large"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Wood / Material Type</label>
                    <Input
                      value={form.woodType}
                      onChange={(e) => setForm({ ...form, woodType: e.target.value })}
                      placeholder="e.g. Segun, Mehogoni, Engineered Wood"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Fabric / Finish Type</label>
                    <Input
                      value={form.fabricType}
                      onChange={(e) => setForm({ ...form, fabricType: e.target.value })}
                      placeholder="e.g. Velvet, Leather, Matte Lacquer"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Image Upload + Save Bar */}
          <div className="space-y-6">
            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-base font-bold">Product Photo</CardTitle>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                {form.image ? (
                  <div className="relative rounded-xl border border-border bg-white p-3 flex flex-col items-center gap-3">
                    <img
                      src={getImageUrl(form.image)}
                      alt="Product preview"
                      className="w-full h-56 object-contain rounded-lg"
                    />
                    <div className="flex items-center gap-2 w-full">
                      <label className="flex-1 text-center px-3 py-2 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs font-semibold cursor-pointer transition-colors">
                        Change Photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, image: null })}
                        className="px-3 py-2 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-56 rounded-xl border-2 border-dashed border-border bg-muted/20 hover:bg-muted/40 transition-colors cursor-pointer px-4 text-center">
                    <Upload className="w-8 h-8 text-primary mb-2" />
                    <span className="text-sm font-semibold text-foreground">Click to upload product photo</span>
                    <span className="text-xs text-muted-foreground mt-1">
                      JPG, PNG or WebP — auto-optimized for fast loading
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </CardContent>
            </Card>

            {/* Bottom Submit Card */}
            <Card className="bg-muted/20">
              <CardContent className="pt-5 space-y-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-md hover:bg-primary/90 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Save className="w-4 h-4" />
                  {isSubmitting
                    ? 'Saving Product...'
                    : mode === 'create'
                    ? 'Save Product to Inventory'
                    : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/inventory')}
                  className="w-full py-2.5 px-4 rounded-xl border border-border bg-card hover:bg-muted text-foreground font-medium text-sm cursor-pointer transition-colors"
                >
                  Cancel &amp; Go Back
                </button>
              </CardContent>
            </Card>
          </div>
        </form>
      </div>
    </div>
  );
}
