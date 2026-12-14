'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Pagination } from '../../components/ui/pagination';
import { useGetCustomersQuery, useCreateCustomerMutation } from '../../store/apiSlice';
import toast from 'react-hot-toast';

export default function CustomersPage() {
  const { data: customers, isLoading } = useGetCustomersQuery({});
  const [createCustomer] = useCreateCustomerMutation();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '' });

  const filteredCustomers = customers?.filter((c: any) =>
    String(c.name || '').toLowerCase().includes(search.toLowerCase()) ||
    String(c.phone || '').includes(search)
  ) || [];

  const paginatedCustomers = filteredCustomers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await createCustomer(newCustomer).unwrap();
      setShowAddModal(false);
      setNewCustomer({ name: '', phone: '' });
      toast.success('Customer added successfully!');
    } catch (err) {
      console.error('Failed to create customer:', err);
      toast.error('Failed to add customer. Phone number might already exist.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto relative">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-foreground">Customers</h1>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md cursor-pointer"
          >
            Add Customer
          </button>
        </div>

        {showAddModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
              <CardHeader>
                <CardTitle>Add New Customer</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddCustomer} className="space-y-4">
                  <div>
                    <label className="text-sm font-medium">Name *</label>
                    <Input required value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Phone *</label>
                    <Input required value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                  </div>
                  <div className="flex justify-end space-x-2 pt-4">
                    <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border rounded-md cursor-pointer">Cancel</button>
                    <button type="submit" disabled={isSaving} className="px-4 py-2 bg-primary text-primary-foreground rounded-md cursor-pointer disabled:opacity-50">
                      {isSaving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Customer List & Dues ({filteredCustomers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Input
              placeholder="Search by name or phone..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="mb-4 w-full md:w-1/3"
            />
            {isLoading ? (
              <p>Loading customers...</p>
            ) : filteredCustomers.length === 0 ? (
              <p className="text-muted-foreground">No customers found.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b">
                        <th className="py-2">Name</th>
                        <th className="py-2">Phone</th>
                        <th className="py-2">Total Due</th>
                        <th className="py-2">Loyalty Points</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedCustomers.map((c: any) => (
                        <tr key={c.id} className="border-b hover:bg-muted/50">
                          <td className="py-2 font-medium">{c.name}</td>
                          <td className="py-2">{c.phone}</td>
                          <td className={`py-2 font-semibold ${Number(c.totalDue || 0) > 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                            ৳ {Number(c.totalDue || 0).toFixed(2)}
                          </td>
                          <td className="py-2 text-primary font-bold">{c.loyaltyPoints || 0}</td>
                          <td className="py-2 space-x-2">
                            <Link href={`/customers/view?id=${c.id}`} className="text-primary text-sm hover:underline">
                              View Sales
                            </Link>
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
      </div>
    </AppLayout>
  );
}
