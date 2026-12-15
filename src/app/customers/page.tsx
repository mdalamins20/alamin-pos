'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Pagination } from '../../components/ui/pagination';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import { canPerform } from '../../lib/permissions';
import { exportToCSV } from '../../lib/utils';
import {
  useGetCustomersQuery,
  useGetSalesQuery,
  useGetAuthProfileQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
} from '../../store/apiSlice';
import toast from 'react-hot-toast';

const EMPTY_FORM = { name: '', phone: '', phone2: '', email: '', address: '', notes: '' };

export default function CustomersPage() {
  const { data: customers = [], isLoading } = useGetCustomersQuery({});
  const { data: sales = [] } = useGetSalesQuery({});
  const { data: profile } = useGetAuthProfileQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const [updateCustomer] = useUpdateCustomerMutation();
  const [deleteCustomer] = useDeleteCustomerMutation();

  const canDelete = canPerform(profile, 'Customers', 'delete');

  const [search, setSearch] = useState('');
  const [dueFilter, setDueFilter] = useState<'all' | 'due'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'due' | 'points' | 'spent'>('name');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customerToDelete, setCustomerToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Close modal on Escape
  useEffect(() => {
    if (!showModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showModal]);

  const spentByCustomer = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sales) {
      if (s.status === 'RETURNED' || !s.customerId) continue;
      const cid = String(s.customerId);
      map.set(cid, (map.get(cid) || 0) + (Number(s.netTotal) || 0));
    }
    return map;
  }, [sales]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c: any) => {
      const matchesSearch =
        !q ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.phone || '').includes(search.trim()) ||
        String(c.address || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q);
      const matchesDue = dueFilter === 'all' || Number(c.totalDue || 0) > 0;
      return matchesSearch && matchesDue;
    });

    return [...list].sort((a: any, b: any) => {
      if (sortBy === 'due') return Number(b.totalDue || 0) - Number(a.totalDue || 0);
      if (sortBy === 'points') return Number(b.loyaltyPoints || 0) - Number(a.loyaltyPoints || 0);
      if (sortBy === 'spent') {
        return (spentByCustomer.get(String(b.id)) || 0) - (spentByCustomer.get(String(a.id)) || 0);
      }
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [customers, search, dueFilter, sortBy, spentByCustomer]);

  const paginatedCustomers = filteredCustomers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEditModal = (c: any) => {
    setEditingId(String(c.id));
    setForm({
      name: c.name || '',
      phone: c.phone || '',
      phone2: c.phone2 || '',
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || '',
    });
    setShowModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (editingId) {
        await updateCustomer({ id: editingId, ...form }).unwrap();
        toast.success('Customer updated successfully!');
      } else {
        await createCustomer(form).unwrap();
        toast.success('Customer added successfully!');
      }
      setShowModal(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to save customer.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!customerToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCustomer(customerToDelete.id).unwrap();
      toast.success(`Customer "${customerToDelete.name}" deleted.`);
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to delete customer.');
    } finally {
      setIsDeleting(false);
      setCustomerToDelete(null);
    }
  };

  const handleExportCSV = () => {
    if (filteredCustomers.length === 0) {
      toast.error('No customers to export.');
      return;
    }
    exportToCSV(
      filteredCustomers.map((c: any) => ({
        Name: c.name || '',
        Phone: c.phone || '',
        Alt_Phone: c.phone2 || '',
        Email: c.email || '',
        Address: c.address || '',
        Total_Spent: (spentByCustomer.get(String(c.id)) || 0).toFixed(2),
        Due_Balance: Number(c.totalDue || 0).toFixed(2),
        Loyalty_Points: Number(c.loyaltyPoints || 0),
        Notes: c.notes || '',
      })),
      'customers_directory'
    );
    toast.success('Customers exported to CSV!');
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto relative">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Customers</h1>
            <p className="text-xs text-muted-foreground mt-1">
              Loyalty Rate: Customers earn <strong>1 point per ৳100 paid</strong> and can redeem <strong>1 point = ৳1 discount</strong> in POS.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 border border-border bg-card text-foreground rounded-md text-sm font-medium hover:bg-muted inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-semibold cursor-pointer hover:bg-primary/90"
            >
              + Add Customer
            </button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Customer List &amp; Dues ({filteredCustomers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row gap-3 mb-4">
              <Input
                placeholder="Search by name, phone, email, or address..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full md:w-1/3"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDueFilter('all');
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    dueFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  All ({customers.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDueFilter('due');
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    dueFilter === 'due' ? 'bg-destructive text-white' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  Has Due ({customers.filter((c: any) => Number(c.totalDue || 0) > 0).length})
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
                >
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="spent">Sort: Total Spent</option>
                  <option value="due">Sort: Due Balance</option>
                  <option value="points">Sort: Loyalty Points</option>
                </select>
              </div>
            </div>

            {isLoading ? (
              <p>Loading customers...</p>
            ) : filteredCustomers.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center">No customers found.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3">Address</th>
                        <th className="py-2.5 px-3 text-right">Total Spent</th>
                        <th className="py-2.5 px-3 text-right">Due Balance</th>
                        <th className="py-2.5 px-3 text-center">Loyalty Pts</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedCustomers.map((c: any) => (
                        <tr key={c.id} className="border-b hover:bg-muted/50">
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-foreground">{c.name}</div>
                            {c.email && <div className="text-xs text-muted-foreground">{c.email}</div>}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{c.phone}</td>
                          <td className="py-2.5 px-3 text-xs text-muted-foreground max-w-[200px] truncate">
                            {c.address || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium whitespace-nowrap">
                            ৳ {(spentByCustomer.get(String(c.id)) || 0).toFixed(2)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-semibold whitespace-nowrap ${
                              Number(c.totalDue || 0) > 0 ? 'text-destructive' : 'text-emerald-600'
                            }`}
                          >
                            ৳ {Number(c.totalDue || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-center text-primary font-bold">{c.loyaltyPoints || 0}</td>
                          <td className="py-2.5 px-3 text-right space-x-3 whitespace-nowrap">
                            <Link href={`/customers/view?id=${c.id}`} className="text-primary text-xs font-semibold hover:underline">
                              View Sales
                            </Link>
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="text-amber-700 text-xs font-semibold hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setCustomerToDelete({ id: String(c.id), name: c.name })}
                                className="text-destructive text-xs font-semibold hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  currentPage={page}
                  totalItems={filteredCustomers.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>

        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
              <CardHeader>
                <CardTitle>{editingId ? 'Edit Customer' : 'Add New Customer'}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveCustomer} className="space-y-3">
                  <div>
                    <label className="text-sm font-medium">Name *</label>
                    <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium">Phone *</label>
                      <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Alt Phone</label>
                      <Input value={form.phone2} onChange={(e) => setForm({ ...form, phone2: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Email (Optional)</label>
                    <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Address</label>
                    <Input placeholder="House, Road, Area, City" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Notes (Optional)</label>
                    <textarea
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="Customer preferences or remarks..."
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end space-x-2 pt-4 border-t">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="px-4 py-2 border rounded-md text-sm cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? 'Saving...' : editingId ? 'Update Customer' : 'Save Customer'}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(customerToDelete)}
          title="Delete Customer?"
          message={`Are you sure you want to delete "${customerToDelete?.name}"? Existing invoices will remain preserved.`}
          confirmText="Delete Customer"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setCustomerToDelete(null)}
        />
      </div>
    </AppLayout>
  );
}
