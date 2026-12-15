'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import AppLayout from '@/components/AppLayout';
import { ProductForm, ProductFormValues } from '@/components/ProductForm';
import { useDynamicRouteId } from '../../../lib/useDynamicRouteId';
import {
  useGetProductsQuery,
  useUpdateProductMutation,
  useAdjustProductStockMutation,
} from '../../../store/apiSlice';
import toast from 'react-hot-toast';

export default function EditProductClient() {
  const router = useRouter();
  const productId = useDynamicRouteId();
  const { data: products, isLoading } = useGetProductsQuery({}, { skip: !productId });
  const [updateProduct] = useUpdateProductMutation();
  const [adjustProductStock] = useAdjustProductStockMutation();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const product = useMemo(
    () => products?.find((p: any) => String(p.id) === String(productId)),
    [products, productId]
  );

  const initialValues: Partial<ProductFormValues> | undefined = useMemo(() => {
    if (!product) return undefined;
    return {
      name: product.name || '',
      barcode: product.barcode || '',
      minPrice: product.minPrice?.toString() || '0',
      purchasePrice: product.purchasePrice?.toString() || '0',
      sellingPrice: product.sellingPrice?.toString() || '0',
      maxPrice: product.maxPrice?.toString() || '0',
      stock: product.stock?.toString() || '0',
      categoryId: product.categoryId?.toString() || product.category?.id?.toString() || '',
      brandId: product.brandId?.toString() || '1',
      shopId: product.shopId?.toString() || '',
      colorVariant: product.colorVariant || '',
      sizeVariant: product.sizeVariant || '',
      woodType: product.woodType || '',
      fabricType: product.fabricType || '',
      image: product.image || null,
    };
  }, [product]);

  const handleUpdate = async (payload: any) => {
    if (!productId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      // H3: Never overwrite live stock during metadata edit
      const { stock: _ignoredStock, ...safePayload } = payload;
      await updateProduct({ id: productId, ...safePayload }).unwrap();
      toast.success('Product updated successfully!');
      router.push('/inventory');
    } catch (err: any) {
      console.error('Failed to update product:', err);
      toast.error(err?.data?.message || err?.message || 'Failed to update product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdjustStock = async (delta: number, reason: string) => {
    if (!productId) return;
    try {
      const updated = await adjustProductStock({ id: productId, delta, reason }).unwrap();
      toast.success(`Stock adjusted (${delta > 0 ? `+${delta}` : delta}). New stock: ${updated?.stock ?? ''}`);
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || 'Failed to adjust stock.');
    }
  };

  if (isLoading || !productId) {
    return (
      <AppLayout>
        <div className="flex-1 p-8 flex items-center justify-center text-muted-foreground">
          Loading product details...
        </div>
      </AppLayout>
    );
  }

  if (!product) {
    return (
      <AppLayout>
        <div className="flex-1 p-8 flex flex-col items-center justify-center gap-4 text-center">
          <p className="text-lg font-semibold text-foreground">Product not found.</p>
          <button
            type="button"
            onClick={() => router.push('/inventory')}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium cursor-pointer"
          >
            Back to Inventory
          </button>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <ProductForm
        mode="edit"
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        onSubmit={handleUpdate}
        onAdjustStock={handleAdjustStock}
      />
    </AppLayout>
  );
}
