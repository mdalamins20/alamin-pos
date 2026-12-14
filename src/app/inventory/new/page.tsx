'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AppLayout from '@/components/AppLayout';
import { ProductForm } from '@/components/ProductForm';
import { useCreateProductMutation } from '../../../store/apiSlice';
import toast from 'react-hot-toast';

export default function AddProductPage() {
  const router = useRouter();
  const [createProduct] = useCreateProductMutation();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCreate = async (payload: any) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await createProduct(payload).unwrap();
      toast.success('Product added to inventory!');
      router.push('/inventory');
    } catch (err: any) {
      console.error('Failed to create product:', err);
      toast.error(err?.data?.message || err?.message || 'Failed to add product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <ProductForm
        mode="create"
        isSubmitting={isSubmitting}
        onSubmit={handleCreate}
      />
    </AppLayout>
  );
}
