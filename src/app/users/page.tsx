'use client';
import AppLayout from '@/components/AppLayout';

import { useState } from 'react';
import Sidebar from '../../components/Sidebar';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { useGetUsersQuery, useGetRolesQuery, useGetShopsQuery, useCreateUserMutation, useUpdateUserMutation, useDeleteUserMutation, useGetAuthProfileQuery } from '../../store/apiSlice';
import toast from 'react-hot-toast';
import { fileToBase64 } from '../../lib/utils';

const PAGES = [
  'Dashboard', 'POS', 'Sales Orders', 'Customer Dues', 
  'Inventory', 'Purchases', 'Customers', 'Users Management', 
  'Reports', 'Settings'
];

export default function UsersPage() {
  const { data: users, isLoading } = useGetUsersQuery({});
  const { data: roles } = useGetRolesQuery({});
  const { data: shops } = useGetShopsQuery({});
  const { data: profile, isLoading: isProfileLoading } = useGetAuthProfileQuery({});
  
  const [createUser] = useCreateUserMutation();
  const [updateUser] = useUpdateUserMutation();
  const [deleteUser] = useDeleteUserMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | number | null>(null);

  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth() + 1;

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    roleId: '',
    shopId: '',
    profilePicture: null as string | null,
    permissions: {} as Record<string, { view: boolean, add: boolean, edit: boolean, delete: boolean }>
  });

  const roleName = typeof profile?.role === 'object' ? profile?.role?.name : profile?.role;
  const isAdmin = !roleName || String(roleName).toLowerCase() === 'admin';

  const checkAccess = (action: 'view' | 'add' | 'edit' | 'delete', page = 'Users Management') => {
    if (isProfileLoading) return true;
    if (isAdmin) return true;
    return profile?.permissions?.[page]?.[action] === true;
  };

  const handleOpenModal = (user: any = null) => {
    if (user) {
      setEditingUserId(user.id);
      
      const defaultPerms: any = {};
      PAGES.forEach(page => {
        defaultPerms[page] = user.permissions?.[page] || { view: false, add: false, edit: false, delete: false };
      });

      setFormData({
        name: user.name || '',
        email: user.email || '',
        password: '',
        roleId: user.roleId ? String(user.roleId) : '',
        shopId: user.shopId ? String(user.shopId) : '',
        profilePicture: null,
        permissions: defaultPerms
      });
    } else {
      setEditingUserId(null);
      const defaultPerms: any = {};
      PAGES.forEach(page => {
        defaultPerms[page] = { view: false, add: false, edit: false, delete: false };
      });

      setFormData({
        name: '',
        email: '',
        password: '',
        roleId: '',
        shopId: '',
        profilePicture: null,
        permissions: defaultPerms
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUserId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        name: formData.name,
        email: formData.email,
        roleId: formData.roleId,
        shopId: formData.shopId,
        permissions: formData.permissions
      };
      if (formData.password) payload.password = formData.password;
      if (formData.profilePicture) payload.profilePicture = formData.profilePicture;

      if (editingUserId) {
        await updateUser({ id: editingUserId, ...payload }).unwrap();
      } else {
        await createUser(payload).unwrap();
      }
      handleCloseModal();
    } catch (err: any) {
      toast.error(err?.data?.message || 'Failed to save user');
    }
  };

  const handleDelete = async (id: string | number) => {
    if (confirm('Are you sure you want to delete this user?')) {
      try {
        await deleteUser(id).unwrap();
      } catch (err) {
        toast.error('Failed to delete user');
      }
    }
  };

  const togglePermission = (page: string, action: 'read' | 'write') => {
    setFormData(prev => {
      const currentPerms = prev.permissions[page] as any;
      if (action === 'read') {
        const newView = !currentPerms.view;
        return {
          ...prev,
          permissions: {
            ...prev.permissions,
            [page]: {
              ...currentPerms,
              view: newView,
              // If we turn off Read, we must turn off Write too
              ...(newView === false ? { add: false, edit: false, delete: false } : {})
            }
          }
        };
      } else {
        const newWrite = !(currentPerms.add || currentPerms.edit || currentPerms.delete);
        return {
          ...prev,
          permissions: {
            ...prev.permissions,
            [page]: {
              ...currentPerms,
              // If turning on Write, force Read to be on as well
              view: newWrite ? true : currentPerms.view,
              add: newWrite,
              edit: newWrite,
              delete: newWrite
            }
          }
        };
      }
    });
  };

  if (!checkAccess('view')) {
    return (
      <div className="flex h-screen w-full bg-background">
        <Sidebar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-xl text-muted-foreground">You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-background">
      <Sidebar />
      <div className="flex-1 p-8 overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-foreground">Users Management</h1>
          {checkAccess('add') && (
            <button onClick={() => handleOpenModal()} className="px-4 py-2 bg-primary text-primary-foreground rounded-md shadow hover:bg-primary/90 transition-colors">
              + Add New User
            </button>
          )}
        </div>
        
        <Card>
          <CardHeader>
            <CardTitle>All Users</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p>Loading users...</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted text-muted-foreground border-b border-border">
                      <th className="py-3 px-4 font-semibold text-sm">Name</th>
                      <th className="py-3 px-4 font-semibold text-sm">Email</th>
                      <th className="py-3 px-4 font-semibold text-sm">Role</th>
                      <th className="py-3 px-4 font-semibold text-sm">Shop Access</th>
                      <th className="py-3 px-4 font-semibold text-sm">Sales Target</th>
                      {(checkAccess('edit') || checkAccess('delete')) && (
                        <th className="py-3 px-4 font-semibold text-sm text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {users?.map((user: any) => (
                      <tr key={user.id} className="border-b border-border hover:bg-muted/50">
                        <td className="py-3 px-4 font-medium">
                          <Link href={`/users/${user.id}`} className="text-primary hover:underline hover:text-primary/80">
                            {user.name}
                          </Link>
                        </td>
                        <td className="py-3 px-4">{user.email}</td>
                        <td className="py-3 px-4">
                          <span className="bg-primary/10 text-primary px-2 py-1 rounded-full text-xs font-semibold">
                            {user.role?.name || 'N/A'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm">{user.shop?.name || 'N/A'}</td>
                        <td className="py-3 px-4 font-semibold">
                          ৳ {user.targets?.find((t: any) => t.year === currentYear && t.month === currentMonth)?.amount || 0}
                        </td>
                        {(checkAccess('edit') || checkAccess('delete')) && (
                          <td className="py-3 px-4 text-right">
                            {checkAccess('edit') && (
                              <button onClick={() => handleOpenModal(user)} className="text-primary hover:underline text-sm mr-4">Edit</button>
                            )}
                            {checkAccess('delete') && (
                              <button onClick={() => handleDelete(user.id)} className="text-destructive hover:underline text-sm">Delete</button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                    {users?.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-4 text-center text-muted-foreground">No users found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-background w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-lg shadow-xl p-6 relative">
            <button 
              onClick={handleCloseModal}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground text-xl"
            >
              &times;
            </button>
            <h2 className="text-2xl font-bold mb-4">{editingUserId ? 'Edit User' : 'Add New User'}</h2>
            
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Full Name</label>
                  <Input required value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="mt-1" />
                </div>
                <div>
                  <label className="text-sm font-medium">Email Address</label>
                  <Input type="email" required value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className="mt-1" />
                </div>
                <div>
                  <label className="text-sm font-medium">Password {editingUserId && <span className="text-xs text-muted-foreground">(Leave blank to keep unchanged)</span>}</label>
                  <Input type="password" required={!editingUserId} value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} className="mt-1" />
                </div>
                <div>
                  <label className="text-sm font-medium">Profile Picture</label>
                  <Input type="file" accept="image/*" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        const base64 = await fileToBase64(file);
                        setFormData({...formData, profilePicture: base64});
                      } catch (err) {
                        toast.error('Failed to process image');
                      }
                    } else {
                      setFormData({...formData, profilePicture: null});
                    }
                  }} className="mt-1" />
                </div>
                <div>
                  <label className="text-sm font-medium">Role</label>
                  <select required value={formData.roleId} onChange={(e) => setFormData({...formData, roleId: e.target.value})} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1">
                    <option value="" disabled>Select Role</option>
                    {roles?.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Shop Access</label>
                  <select required value={formData.shopId} onChange={(e) => setFormData({...formData, shopId: e.target.value})} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm mt-1">
                    <option value="" disabled>Select Shop</option>
                    {shops?.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-bold mb-3 border-b pb-2">Page Permissions</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                  {PAGES.map(page => (
                    <div key={page} className="border border-border p-3 rounded-md bg-muted/20">
                      <div className="font-semibold mb-2">{page}</div>
                      <div className="flex gap-4">
                        <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={formData.permissions[page]?.view || false} 
                            onChange={() => togglePermission(page, 'read')} 
                            className="w-4 h-4 rounded border-gray-300 text-primary" 
                          />
                          Read
                        </label>
                        <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={formData.permissions[page]?.add || formData.permissions[page]?.edit || formData.permissions[page]?.delete || false} 
                            onChange={() => togglePermission(page, 'write')} 
                            className="w-4 h-4 rounded border-gray-300 text-primary" 
                          />
                          Write
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t">
                <button type="submit" className="px-6 py-2 bg-primary text-primary-foreground font-bold rounded-md hover:bg-primary/90 transition-colors">
                  {editingUserId ? 'Update User' : 'Save User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
