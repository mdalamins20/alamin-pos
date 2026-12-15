'use client';
import AppLayout from '@/components/AppLayout';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { getImageUrl } from '../../lib/utils';
import { isOwnerOrAdmin, canPerform } from '../../lib/permissions';
import {
  firestoreExportCompanyBackup,
  firestoreImportCompanyBackup,
} from '../../lib/firebase/firestoreService';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { ConfirmModal } from '../../components/ui/confirm-modal';
import toast from 'react-hot-toast';
import { 
  apiSlice,
  useGetAuthProfileQuery,
  useGetShopsQuery, 
  useDeleteShopMutation,
  useGetPaymentMethodsQuery,
  useCreatePaymentMethodMutation,
  useUpdatePaymentMethodMutation,
  useDeletePaymentMethodMutation,
  useGetSettingsQuery,
  useUpdateSettingsMutation,
  useGetCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation
} from '../../store/apiSlice';

export default function SettingsPage() {
  const dispatch = useDispatch();
  const { data: profile } = useGetAuthProfileQuery({});
  const canDeleteSettings = canPerform(profile, 'Settings', 'delete');
  const isOwner = isOwnerOrAdmin(profile);

  const [activeTab, setActiveTab] = useState<'general' | 'shops' | 'categories' | 'payment_methods' | 'backup'>('general');
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [pendingBackupData, setPendingBackupData] = useState<any>(null);
  const [pendingBackupName, setPendingBackupName] = useState('');
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);

  const handleDownloadBackup = async () => {
    setIsExportingBackup(true);
    try {
      const backup = await firestoreExportCompanyBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateTag = new Date().toISOString().split('T')[0];
      const safeName = String(backup.companyName || 'company').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `${safeName}_backup_${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Full company backup downloaded successfully!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to export backup.');
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.collections) {
        toast.error('Invalid backup file. Please select a valid Al-amin POS JSON backup.');
        return;
      }
      setPendingBackupData(parsed);
      setPendingBackupName(file.name);
    } catch {
      toast.error('Could not read JSON file. Please check the file format.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackupData) return;
    setIsRestoringBackup(true);
    try {
      const res = await firestoreImportCompanyBackup(pendingBackupData);
      dispatch(apiSlice.util.resetApiState());
      toast.success(`Backup restored successfully! (${res.restoredCount} records synced)`);
      setPendingBackupData(null);
      setPendingBackupName('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to restore backup.');
    } finally {
      setIsRestoringBackup(false);
    }
  };

  // Categories Management
  const { data: categoriesList, isLoading: catLoading } = useGetCategoriesQuery({});
  const [createCategory] = useCreateCategoryMutation();
  const [updateCategory] = useUpdateCategoryMutation();
  const [deleteCategory] = useDeleteCategoryMutation();

  const [newCatName, setNewCatName] = useState('');
  const [newCatShopId, setNewCatShopId] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | number | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await createCategory({
        name: newCatName.trim(),
        shopId: newCatShopId || undefined,
        description: '',
      }).unwrap();
      setNewCatName('');
      toast.success('Category created in Firestore successfully!');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to create category');
    }
  };

  const handleSaveEditCat = async (id: string | number) => {
    if (!editingCatName.trim()) return;
    try {
      await updateCategory({ id, name: editingCatName.trim() }).unwrap();
      setEditingCatId(null);
      setEditingCatName('');
      toast.success('Category updated successfully!');
    } catch (err: any) {
      toast.error(err?.message || err?.data?.message || 'Failed to update category');
    }
  };

  const handleDeleteCategory = (cat: any) => {
    setDeleteTarget({
      type: 'category',
      id: cat.id,
      name: cat.name || 'Category',
    });
  };

  // General Settings
  const { data: generalSettings, isLoading: settingsLoading } = useGetSettingsQuery();
  const [updateSettings, { isLoading: isSavingSettings }] = useUpdateSettingsMutation();

  const [generalForm, setGeneralForm] = useState({
    appName: 'Al-amin POS',
    currency: '৳',
    vatPercentage: 0,
    invoicePrefix: 'INV',
    monthlySalesTarget: 0,
    invoiceHeader: 'Al-amin POS - Smart Retail Management',
    invoiceFooter: 'Thank you for shopping with us! Please come again.',
  });

  useEffect(() => {
    if (generalSettings) {
      setGeneralForm({
        appName: generalSettings.appName || 'Al-amin POS',
        currency: generalSettings.currency || '৳',
        vatPercentage: Number(generalSettings.vatPercentage) || 0,
        invoicePrefix: generalSettings.invoicePrefix || 'INV',
        monthlySalesTarget: Number(generalSettings.monthlySalesTarget) || 0,
        invoiceHeader: generalSettings.invoiceHeader || 'Al-amin POS - Smart Retail Management',
        invoiceFooter: generalSettings.invoiceFooter || 'Thank you for shopping with us! Please come again.',
      });
    }
  }, [generalSettings]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings(generalForm).unwrap();
      toast.success('General settings saved successfully!');
    } catch (err: any) {
      toast.error('Failed to save settings');
    }
  };

  // Shops
  const { data: shops, isLoading: shopsLoading } = useGetShopsQuery({});
  const [deleteShop] = useDeleteShopMutation();

  // Payment Methods
  const { data: paymentMethods, isLoading: pmLoading } = useGetPaymentMethodsQuery({});
  const [createPaymentMethod] = useCreatePaymentMethodMutation();
  const [updatePaymentMethod] = useUpdatePaymentMethodMutation();
  const [deletePaymentMethod] = useDeletePaymentMethodMutation();

  const [newPmName, setNewPmName] = useState('');
  const [editingPmId, setEditingPmId] = useState<string | number | null>(null);
  const [editingPmName, setEditingPmName] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'category' | 'shop' | 'paymentMethod';
    id: string | number;
    name: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.type === 'category') {
        await deleteCategory(deleteTarget.id).unwrap();
        toast.success(`Category "${deleteTarget.name}" deleted successfully!`);
      } else if (deleteTarget.type === 'shop') {
        await deleteShop(deleteTarget.id).unwrap();
        toast.success(`Shop "${deleteTarget.name}" deleted successfully!`);
      } else if (deleteTarget.type === 'paymentMethod') {
        await deletePaymentMethod(deleteTarget.id).unwrap();
        toast.success(`Payment method "${deleteTarget.name}" deleted successfully!`);
      }
    } catch (err: any) {
      const errorMsg = err?.data?.message || err?.message || `Failed to delete ${deleteTarget.type}`;
      toast.error(errorMsg);
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const handleDeleteShop = (shop: any) => {
    setDeleteTarget({
      type: 'shop',
      id: shop.id,
      name: shop.name || 'Shop',
    });
  };

  const handleAddPm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPmName.trim()) return;
    try {
      await createPaymentMethod({ name: newPmName.trim() }).unwrap();
      setNewPmName('');
      toast.success('Payment method added');
    } catch (err: any) {
      console.error('Failed to add payment method', err);
      toast.error(err?.message || err?.data?.message || 'Failed to add payment method');
    }
  };

  const handleEditPmSave = async (id: string | number) => {
    if (!editingPmName.trim()) return;
    try {
      await updatePaymentMethod({ id, name: editingPmName.trim() }).unwrap();
      setEditingPmId(null);
      setEditingPmName('');
      toast.success('Payment method updated');
    } catch (err: any) {
      console.error('Failed to update payment method', err);
      toast.error(err?.message || err?.data?.message || 'Failed to update payment method');
    }
  };

  const handleDeletePm = (pm: any) => {
    setDeleteTarget({
      type: 'paymentMethod',
      id: pm.id,
      name: pm.name || 'Payment Method',
    });
  };

  return (
    <AppLayout>
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto">
        <h1 className="text-3xl font-bold text-foreground mb-6">Settings</h1>
        
        <div className="flex flex-col md:flex-row gap-6">
          {/* Vertical Tabs Sidebar */}
          <div className="w-full md:w-64 space-y-2">
            <button 
              onClick={() => setActiveTab('general')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors ${activeTab === 'general' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              General Settings
            </button>
            <button 
              onClick={() => setActiveTab('shops')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors ${activeTab === 'shops' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              Shop Management
            </button>
            <button 
              onClick={() => setActiveTab('categories')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors ${activeTab === 'categories' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              Category Management
            </button>
            <button 
              onClick={() => setActiveTab('payment_methods')}
              className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors cursor-pointer ${activeTab === 'payment_methods' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
            >
              Payment Methods
            </button>
            {isOwner && (
              <button 
                onClick={() => setActiveTab('backup')}
                className={`w-full text-left px-4 py-3 rounded-md font-medium transition-colors cursor-pointer ${activeTab === 'backup' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'}`}
              >
                Backup &amp; Restore
              </button>
            )}
          </div>

          {/* Tab Content */}
          <div className="flex-1">
            {activeTab === 'general' && (
              <Card>
                <CardHeader>
                  <CardTitle>General Store Settings</CardTitle>
                </CardHeader>
                <CardContent>
                  {settingsLoading ? (
                    <p className="text-muted-foreground">Loading settings from Firebase...</p>
                  ) : (
                    <form onSubmit={handleSaveGeneral} className="space-y-4 max-w-xl">
                      <div>
                        <label className="text-sm font-medium block mb-1">Business / Application Name</label>
                        <Input 
                          value={generalForm.appName}
                          onChange={(e) => setGeneralForm({ ...generalForm, appName: e.target.value })}
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium block mb-1">Currency Symbol</label>
                          <Input 
                            value={generalForm.currency}
                            onChange={(e) => setGeneralForm({ ...generalForm, currency: e.target.value })}
                            required
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium block mb-1">Default VAT / Tax Rate (%)</label>
                          <Input 
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={generalForm.vatPercentage}
                            onChange={(e) => setGeneralForm({ ...generalForm, vatPercentage: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium block mb-1">Invoice Prefix</label>
                          <Input
                            value={generalForm.invoicePrefix}
                            onChange={(e) => setGeneralForm({ ...generalForm, invoicePrefix: e.target.value.toUpperCase() })}
                            placeholder="INV"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium block mb-1">Monthly Sales Target (৳)</label>
                          <Input
                            type="number"
                            min="0"
                            step="100"
                            value={generalForm.monthlySalesTarget}
                            onChange={(e) => setGeneralForm({ ...generalForm, monthlySalesTarget: parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-sm font-medium block mb-1">Invoice Header Note</label>
                        <Input 
                          value={generalForm.invoiceHeader}
                          onChange={(e) => setGeneralForm({ ...generalForm, invoiceHeader: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium block mb-1">Invoice Footer / Return Policy</label>
                        <textarea 
                          rows={3}
                          value={generalForm.invoiceFooter}
                          onChange={(e) => setGeneralForm({ ...generalForm, invoiceFooter: e.target.value })}
                          className="w-full border rounded-md p-2 text-sm bg-background"
                        />
                      </div>
                      <button 
                        type="submit" 
                        disabled={isSavingSettings}
                        className="px-6 py-2.5 bg-primary text-primary-foreground font-semibold rounded-md hover:bg-primary/90 transition-all shadow cursor-pointer disabled:opacity-50"
                      >
                        {isSavingSettings ? 'Saving...' : 'Save General Settings'}
                      </button>
                    </form>
                  )}
                </CardContent>
              </Card>
            )}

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
                            <Link href={`/settings/shops/view?id=${shop.id}`} className="px-3 py-1.5 bg-primary/10 text-primary font-medium rounded-md text-sm hover:bg-primary/20">
                              Edit Shop
                            </Link>
                            <button 
                              type="button"
                              onClick={() => handleDeleteShop(shop)} 
                              className="px-3 py-1.5 bg-destructive/10 text-destructive font-medium rounded-md text-sm hover:bg-destructive/20 cursor-pointer"
                            >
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

            {activeTab === 'categories' && (
              <Card>
                <CardHeader>
                  <CardTitle>Category Management (Real-time Firestore)</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-3 mb-6 max-w-2xl">
                    <Input 
                      placeholder="Category Name (e.g. Sofa, Table, Wardrobe)" 
                      value={newCatName} 
                      onChange={(e) => setNewCatName(e.target.value)} 
                      required
                      className="flex-1"
                    />
                    <select
                      value={newCatShopId}
                      onChange={(e) => setNewCatShopId(e.target.value)}
                      className="h-10 px-3 rounded-md border border-input bg-background text-sm"
                    >
                      <option value="">All Shops (Global)</option>
                      {shops?.map((s: any) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground rounded-md whitespace-nowrap font-medium text-sm hover:bg-primary/90 cursor-pointer">
                      + Add Category
                    </button>
                  </form>

                  {catLoading ? (
                    <p className="text-muted-foreground">Loading categories from Firestore...</p>
                  ) : (
                    <div className="space-y-2.5 max-w-2xl">
                      {categoriesList?.map((cat: any) => {
                        const assignedShop = shops?.find((s: any) => s.id === cat.shopId);
                        return (
                          <div key={cat.id} className="flex justify-between items-center p-3 border rounded-md bg-card shadow-xs">
                            {editingCatId === cat.id ? (
                              <div className="flex flex-1 gap-2 mr-4">
                                <Input 
                                  value={editingCatName} 
                                  onChange={(e) => setEditingCatName(e.target.value)}
                                  autoFocus
                                  className="h-8 text-sm"
                                />
                                <button onClick={() => handleSaveEditCat(cat.id)} className="px-3 py-1 bg-success text-success-foreground rounded text-xs font-semibold">Save</button>
                                <button onClick={() => setEditingCatId(null)} className="px-3 py-1 bg-secondary text-secondary-foreground rounded text-xs font-semibold">Cancel</button>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-3">
                                  <span className="font-semibold text-foreground text-sm">{cat.name}</span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground border">
                                    {assignedShop ? assignedShop.name : 'Global'}
                                  </span>
                                </div>
                                <div className="flex gap-3">
                                  <button 
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(cat.name);
                                    }} 
                                    className="text-primary hover:underline text-xs font-medium cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button 
                                    type="button"
                                    onClick={() => handleDeleteCategory(cat)} 
                                    className="text-destructive hover:underline text-xs font-medium cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                      {(!categoriesList || categoriesList.length === 0) && (
                        <p className="text-muted-foreground text-sm py-4">No categories created yet.</p>
                      )}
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
                                {canDeleteSettings && (
                                  <button 
                                    type="button"
                                    onClick={() => handleDeletePm(pm)} 
                                    className="text-destructive hover:underline text-sm font-medium cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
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

            {activeTab === 'backup' && isOwner && (
              <Card>
                <CardHeader>
                  <CardTitle>Company Data Backup &amp; Restore</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
                    <h3 className="font-semibold text-base text-foreground">1. Download Full Backup (JSON)</h3>
                    <p className="text-sm text-muted-foreground">
                      Download a complete copy of your company&apos;s showrooms, products, categories, customers, invoices, expenses, purchases, and settings to your computer.
                    </p>
                    <button
                      type="button"
                      disabled={isExportingBackup}
                      onClick={handleDownloadBackup}
                      className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-semibold shadow hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                    >
                      {isExportingBackup ? 'Preparing Backup...' : 'Download Full Backup (.json)'}
                    </button>
                  </div>

                  <div className="rounded-xl border border-amber-300/60 bg-amber-50/40 p-4 space-y-3">
                    <h3 className="font-semibold text-base text-foreground">2. Restore from Backup File</h3>
                    <p className="text-sm text-muted-foreground">
                      Restore your previously downloaded JSON backup into this private company workspace. Existing records with matching IDs will be updated safely without touching any other company.
                    </p>
                    <label className="inline-block px-5 py-2.5 border border-border bg-background hover:bg-muted text-foreground rounded-lg text-sm font-semibold cursor-pointer transition-colors">
                      Select Backup File (.json)
                      <input
                        type="file"
                        accept="application/json,.json"
                        onChange={handleSelectRestoreFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <ConfirmModal
          isOpen={Boolean(pendingBackupData)}
          title="Restore Company Backup?"
          message={`Restore records from "${pendingBackupName}" into your current company workspace? Existing records with the same IDs will be merged/updated.`}
          confirmText="Yes, Restore Backup"
          cancelText="Cancel"
          variant="warning"
          isLoading={isRestoringBackup}
          onConfirm={handleConfirmRestore}
          onCancel={() => {
            setPendingBackupData(null);
            setPendingBackupName('');
          }}
        />

        {/* In-App Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteTarget}
          title={`Delete ${
            deleteTarget?.type === 'category'
              ? 'Category'
              : deleteTarget?.type === 'shop'
              ? 'Shop'
              : 'Payment Method'
          }`}
          message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
          confirmText="Delete"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </AppLayout>
  );
}
