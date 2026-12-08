import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, X } from 'lucide-react';
import api from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Card, Input, PageHeader } from '../components/ui';
import { errorMessage } from '../utils/helpers';
import { PERMISSION_GROUPS, roleOf } from '../utils/permissions';

export default function Account() {
  const { user, setUser, can } = useApp();
  const [profile, setProfile] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(null);
  const role = roleOf(user?.role);

  const saveProfile = async (e) => {
    e.preventDefault();
    setBusy('profile');
    try {
      const { data } = await api.put('/auth/profile', profile);
      setUser(data.user);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('New passwords do not match');
    setBusy('pw');
    try {
      await api.put('/auth/password', pw);
      toast.success('Password changed');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader title="My account" subtitle="Your login details and password" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card title="Profile">
            <form onSubmit={saveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Full name" required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
              <Input label="Mobile" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
              <Input className="sm:col-span-2" label="Login email" type="email" required value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
              <div className="sm:col-span-2"><Button type="submit" loading={busy === 'profile'}>Save profile</Button></div>
            </form>
          </Card>
          <Card title="Change password">
            <form onSubmit={changePassword} className="grid max-w-md grid-cols-1 gap-4">
              <Input label="Current password" type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
              <Input label="New password" type="password" required minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} hint="At least 6 characters" />
              <Input label="Confirm new password" type="password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
              <div><Button type="submit" loading={busy === 'pw'}>Change password</Button></div>
            </form>
          </Card>
        </div>

        <Card title="Your access">
          <div className="mb-4 rounded-xl bg-brand-50 p-4">
            <p className="text-xs font-semibold text-brand-700">Role</p>
            <p className="text-lg font-semibold text-brand-900">{role.label}</p>
            <p className="text-xs text-brand-800/70">{role.description}</p>
          </div>
          <ul className="space-y-3">
            {PERMISSION_GROUPS.map((g) => (
              <li key={g.key}>
                <p className="text-sm font-semibold text-ink">{g.label}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {g.actions.map(([a, text]) => {
                    const on = can(`${g.key}:${a}`);
                    return (
                      <span key={a} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400 line-through'}`}>
                        {on ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                        {text}
                      </span>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-slate-400">Need more access? Ask your administrator.</p>
        </Card>
      </div>
    </div>
  );
}
