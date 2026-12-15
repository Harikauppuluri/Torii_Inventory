import { useState } from 'react';
import {
  MapPin,
  ShieldCheck,
  Loader2,
  Plus,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
} from 'lucide-react';
import { adminApi } from '../../services/api';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function AdminSettingsPage() {
  const { admin } = useAuth();
  const { addToast } = useToast();
  const { data, loading, reload } = useFetch(() => adminApi.getLocations(), []);
  const {
    data: usersData,
    loading: usersLoading,
    reload: reloadUsers,
  } = useFetch(() => adminApi.getUsers(), []);

  // Create User form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState('user');
  const [creatingUser, setCreatingUser] = useState(false);

  // Inline password reset
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  // Location forms
  const [editingLoc, setEditingLoc] = useState(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [blockName, setBlockName] = useState('Torii Block');
  const [floorName, setFloorName] = useState('1st Floor');
  const [inventorySection, setInventorySection] = useState('Indoor');
  const [roomName, setRoomName] = useState('');
  const [creating, setCreating] = useState(false);

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await adminApi.createUser({
        name: userName,
        email: userEmail,
        password: userPassword,
        role: userRole,
      });
      addToast(res.message);
      setUserName('');
      setUserEmail('');
      setUserPassword('');
      setUserRole('user');
      reloadUsers();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to create user', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRoleChange = async (u, nextRole) => {
    try {
      await adminApi.updateUser(u._id, { role: nextRole });
      addToast(`Updated ${u.name}'s role to ${nextRole === 'admin' ? 'Admin' : 'Normal User'}.`);
      reloadUsers();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to update role', 'error');
    }
  };

  const handleToggleActive = async (u) => {
    try {
      await adminApi.updateUser(u._id, { isActive: !u.isActive });
      addToast(`${u.name} ${!u.isActive ? 'enabled' : 'disabled'}.`);
      reloadUsers();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to update status', 'error');
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await adminApi.updateUser(resetTarget._id, { password: newPassword });
      addToast(`Password updated for ${resetTarget.name}.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to reset password', 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    try {
      await adminApi.deleteUser(u._id);
      addToast(`Deleted user ${u.name}.`);
      reloadUsers();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to delete user', 'error');
    }
  };

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setCreating(true);
    try {
      const locationType =
        inventorySection === 'Outdoor'
          ? 'Outdoor'
          : inventorySection === 'Seminar Hall'
          ? 'Seminar Hall'
          : blockName === 'Available Stock'
          ? 'Available Stock'
          : blockName === 'Staff Usage'
          ? 'Staff Usage'
          : 'Indoor';
      await adminApi.createLocation({
        blockName: blockName.trim(),
        floorName: floorName.trim(),
        inventorySection,
        roomName: roomName.trim(),
        locationType,
      });
      addToast(`Added location "${roomName.trim()}".`);
      setRoomName('');
      reload();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to add location', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    if (!editingLoc) return;
    try {
      await adminApi.updateLocation(editingLoc._id, { roomName: newRoomName });
      addToast('Location updated.');
      setEditingLoc(null);
      reload();
    } catch (err) {
      addToast(err.response?.data?.error || 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Users & Admin Settings</h1>
        <p className="text-sm text-slate-500">
          Create Admin or Normal User accounts, set passwords, and manage locations.
        </p>
      </div>

      {/* Current Admin Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex items-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <h2 className="font-semibold text-slate-900">{admin?.name}</h2>
          <p className="text-xs text-slate-500">
            {admin?.email} · Role: <span className="uppercase font-semibold">{admin?.role}</span>
          </p>
        </div>
      </div>

      {/* Create User Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <UserPlus className="w-4 h-4 text-orange-600" />
          <span>Create New User</span>
        </div>

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Full Name *</label>
            <input
              required
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email *</label>
            <input
              required
              type="email"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              placeholder="name@toriiblock.edu"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Password *</label>
            <input
              required
              minLength={6}
              type="password"
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Role *</label>
            <select
              value={userRole}
              onChange={(e) => setUserRole(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="user">Normal User (View-Only)</option>
              <option value="admin">Admin (Full Access)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={creatingUser}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
            >
              {creatingUser ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </div>

      {/* Users List */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50/50">
          <Users className="w-4 h-4 text-orange-600" />
          <h2 className="text-base font-semibold text-slate-900">
            User Accounts ({usersData?.users?.length || 0})
          </h2>
        </div>

        {usersLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
            <span>Loading users...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(usersData?.users || []).map((u) => {
                  const isSelf = String(u._id) === String(admin?._id);
                  const isSuper = u.role === 'superadmin';
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                      <td className="py-3 px-4 text-slate-600">{u.email}</td>
                      <td className="py-3 px-4">
                        {isSuper ? (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                            Super Admin
                          </span>
                        ) : (
                          <select
                            disabled={isSelf}
                            value={u.role}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-lg bg-white disabled:opacity-60"
                          >
                            <option value="user">Normal User (View-Only)</option>
                            <option value="admin">Admin (Full Access)</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(u)}
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border-slate-200'
                          } disabled:opacity-60`}
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setNewPassword('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password</span>
                          </button>
                          {!isSelf && !isSuper && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white text-rose-600 border border-rose-200 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Location Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Plus className="w-4 h-4 text-orange-600" />
          <span>Add New Floor / Room / Location</span>
        </div>
        <form onSubmit={handleCreateLocation} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            required
            list="admin-loc-blocks"
            value={blockName}
            onChange={(e) => setBlockName(e.target.value)}
            placeholder="Block"
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <datalist id="admin-loc-blocks">
            <option value="Torii Block" />
            <option value="Examination Block" />
          </datalist>
          <input
            required
            list="admin-loc-floors"
            value={floorName}
            onChange={(e) => setFloorName(e.target.value)}
            placeholder="Floor"
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <datalist id="admin-loc-floors">
            <option value="1st Floor" />
            <option value="2nd Floor" />
            <option value="3rd Floor" />
          </datalist>
          <select
            value={inventorySection}
            onChange={(e) => setInventorySection(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          >
            <option value="Indoor">Indoor</option>
            <option value="Outdoor">Outdoor</option>
            <option value="Seminar Hall">Seminar Hall</option>
          </select>
          <input
            required
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder="Room / Location name..."
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 text-sm font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
          >
            {creating ? 'Adding...' : 'Add Location'}
          </button>
        </form>
      </div>

      {/* Configured Locations Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50/50">
          <MapPin className="w-4 h-4 text-orange-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Configured Locations ({data?.locations?.length || 0})
          </h2>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
            <span>Loading locations...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-3 px-4">Block</th>
                  <th className="py-3 px-4">Floor</th>
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Room / Display Name</th>
                  <th className="py-3 px-4">Source Location Name</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.locations || []).map((loc) => (
                  <tr key={loc._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{loc.blockName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{loc.floorName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{loc.inventorySection}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {editingLoc?._id === loc._id ? (
                        <form onSubmit={handleRename} className="flex items-center gap-2">
                          <input
                            value={newRoomName}
                            onChange={(e) => setNewRoomName(e.target.value)}
                            className="px-2 py-1 text-sm border border-orange-300 rounded"
                          />
                          <button
                            type="submit"
                            className="px-2 py-1 text-xs bg-orange-600 text-white rounded"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLoc(null)}
                            className="px-2 py-1 text-xs border border-slate-200 rounded"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        loc.roomName
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {loc.originalLocationName || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => {
                          setEditingLoc(loc);
                          setNewRoomName(loc.roomName);
                        }}
                        className="text-xs font-medium text-orange-600 hover:underline"
                      >
                        Rename
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Password Reset Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5">
            <h3 className="text-base font-bold text-slate-900">
              Reset Password for {resetTarget.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{resetTarget.email}</p>
            <form onSubmit={handlePasswordReset} className="mt-4 space-y-3">
              <input
                required
                minLength={6}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-orange-600 rounded-lg hover:bg-orange-700"
                >
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
