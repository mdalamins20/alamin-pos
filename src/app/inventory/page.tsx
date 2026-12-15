'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import { Plus, Package } from 'lucide-react';
import AppLayout from '@/components/AppLayout';
import { RootState } from '../../store';
import {
  useGetProductsQuery,
  useDeleteProductMutation,
  useGetCategoriesQuery,
  useGetShopsQuery,
  useGetAuthProfileQuery,
} from '../../store/apiSlice';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { Pagination } from '../../components/ui/pagination';
import { canPerform } from '../../lib/permissions';
import { getImageUrl, matchesSelectedShops } from '../../lib/utils';
import toast from 'react-hot-toast';

export default function InventoryPage() {
  const { data: products = [], isLoading } = useGetProductsQuery({});
  const { data: categories = [] } = useGetCategoriesQuery({});
  const { data: shops = [] } = useGetShopsQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const selectedShops = useSelector((state: RootState) => state.pos.selectedShops);
  const [deleteProduct] = useDeleteProductMutation();

  const canAdd = canPerform(profile, 'Inventory', 'add');
  const canEdit = canPerform(profile, 'Inventory', 'edit');
  const canDelete = canPerform(profile, 'Inventory', 'delete');

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [viewMode, setViewMode] = useState<'active' | 'archive'>('active');
  const [productToDelete, setProductToDelete] = useState<{ id: any; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredProducts =
    products?.filter((p: any) => {
      if (!matchesSelectedShops(p.shopId, selectedShops, shops.length)) return false;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.barcode || '').toLowerCase().includes(q);
      const matchesView = viewMode === 'active' ? Number(p.stock) > 0 : Number(p.stock) <= 0;
      return matchesSearch && matchesView;
    }) || [];

  const paginatedProducts = filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    setIsDeleting(true);
    try {
      await deleteProduct(productToDelete.id).unwrap();
      toast.success(`"${productToDelete.name}" deleted from inventory.`);
    } catch (err: any) {
      console.warn('Failed to delete product:', err);
      const errMsg =
        err?.message || err?.data?.message || 'Failed to delete product. It might be linked to existing sales.';
      toast.error(errMsg);
    } finally {
      setIsDeleting(false);
      setProductToDelete(null);
    }
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Inventory</h1>
          {canAdd && (
            <Link
              href="/inventory/new"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-semibold text-sm shadow-sm hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </Link>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Products List ({filteredProducts.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row justify-between mb-4 gap-4">
              <input
                type="text"
                placeholder="Search by name or barcode..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full md:w-1/3 px-3 py-2 border rounded-md bg-background text-foreground"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('active');
                    setPage(1);
                  }}
                  className={`px-4 py-2 rounded-md font-semibold text-sm cursor-pointer ${
                    viewMode === 'active'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('archive');
                    setPage(1);
                  }}
                  className={`px-4 py-2 rounded-md font-semibold text-sm cursor-pointer ${
                    viewMode === 'archive'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  Archive (Zero Stock)
                </button>
              </div>
            </div>

            {isLoading ? (
              <p className="text-muted-foreground py-4">Loading products...</p>
            ) : filteredProducts.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-muted-foreground">No products found.</p>
                {canAdd && viewMode === 'active' && (
                  <Link
                    href="/inventory/new"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90"
                  >
                    <Plus className="w-4 h-4" />
                    Add Your First Product
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b">
                        <th className="py-2 pr-3">Product</th>
                        <th className="py-2 pr-3">Barcode</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Shop</th>
                        <th className="py-2 pr-3">Price</th>
                        <th className="py-2 pr-3">Stock</th>
                        {(canEdit || canDelete) && <th className="py-2">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedProducts.map((p: any) => (
                        <tr key={p.id} className="border-b hover:bg-muted/50">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-3">
                              {p.image ? (
                                <img
                                  src={getImageUrl(p.image)}
                                  alt={p.name}
                                  className="w-10 h-10 rounded-md border border-border object-cover bg-white shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-md border border-border bg-muted flex items-center justify-center shrink-0">
                                  <Package className="w-4 h-4 text-muted-foreground" />
                                </div>
                              )}
                              <span className="font-medium text-foreground">{p.name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-muted-foreground font-mono">
                            {p.barcode || '—'}
                          </td>
                          <td className="py-2.5 pr-3 font-medium">
                            {p.category?.name ||
                              categories?.find((c: any) => String(c.id) === String(p.categoryId))
                                ?.name ||
                              'General'}
                          </td>
                          <td className="py-2.5 pr-3">
                            {shops?.find((s: any) => String(s.id) === String(p.shopId))?.name ||
                              'Default'}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap font-semibold">
                            ৳ {Number(p.sellingPrice || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-bold ${
                                Number(p.stock) <= 0
                                  ? 'bg-red-100 text-red-700'
                                  : Number(p.stock) < 5
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {p.stock}
                            </span>
                          </td>
                          {(canEdit || canDelete) && (
                            <td className="py-2.5 space-x-3 whitespace-nowrap">
                              {canEdit && (
                                <Link
                                  href={`/inventory/view?id=${p.id}`}
                                  className="text-primary text-sm font-medium hover:underline"
                                >
                                  Edit
                                </Link>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setProductToDelete({ id: p.id, name: p.name })}
                                  className="text-destructive text-sm font-medium hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={page}
                  totalItems={filteredProducts.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>

        <ConfirmModal
          isOpen={Boolean(productToDelete)}
          title="Delete Product?"
          message={`Are you sure you want to delete "${productToDelete?.name}"? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setProductToDelete(null)}
        />
      </div>
    </AppLayout>
  );
}
