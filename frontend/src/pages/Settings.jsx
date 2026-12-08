import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, Landmark, FileCog, UserCog, Upload, Trash2, Save } from 'lucide-react';
import api from '../api/client';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/Layout';
import { Button, Card, Input, PageHeader, PageLoader, Select, Textarea, Toggle } from '../components/ui';
import { GST_RATES, STATES, errorMessage, isValidGstin, stateByCode } from '../utils/helpers';

const TABS = [
  ['business', 'Business profile', Building2],
  ['bank', 'Bank & UPI', Landmark],
  ['invoice', 'Invoice settings', FileCog],
  ['account', 'My account', UserCog],
];

export default function Settings() {
  const { company, setCompany, user, setUser } = useApp();
  const [tab, setTab] = useState('business');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const [profile, setProfile] = useState({ name: user?.name || '', email: user?.email || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [accBusy, setAccBusy] = useState(null);

  useEffect(() => {
    if (company) setForm(structuredClone(company));
  }, [company]);

  if (!form) return <PageLoader />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setIn = (group, k, v) => setForm((f) => ({ ...f, [group]: { ...(f[group] || {}), [k]: v } }));

  const save = async () => {
    if (form.gstin && !isValidGstin(form.gstin)) return toast.error('GSTIN looks invalid');
    setSaving(true);
    try {
      const { data } = await api.put('/company', form);
      setCompany(data);
      toast.success('Settings saved');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const onLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/image\/(png|jpe?g)/.test(file.type)) return toast.error('Please choose a PNG or JPG image');
    if (file.size > 1.5 * 1024 * 1024) return toast.error('Image must be under 1.5 MB');
    const reader = new FileReader();
    reader.onload = () => set('logo', reader.result);
    reader.readAsDataURL(file);
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setAccBusy('profile');
    try {
      const { data } = await api.put('/auth/profile', profile);
      setUser(data.user);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAccBusy(null);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('New passwords do not match');
    setAccBusy('pw');
    try {
      await api.put('/auth/password', pw);
      toast.success('Password changed');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAccBusy(null);
    }
  };

  const saveBtn = <Button icon={Save} loading={saving} onClick={save}>Save changes</Button>;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Company details printed on every invoice and quotation" actions={tab !== 'account' && saveBtn} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {TABS.map(([key, text, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition ${
                tab === key ? 'bg-white text-brand-700 shadow-xs ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70'
              }`}
            >
              <Icon className={`h-4 w-4 ${tab === key ? 'text-brand-600' : 'text-slate-400'}`} />
              {text}
            </button>
          ))}
        </nav>

        <div className="space-y-6">
          {tab === 'business' && (
            <>
              <Card title="Logo">
                <div className="flex items-center gap-5">
                  <BrandMark company={form} size="h-20 w-20" />
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <Button variant="secondary" size="sm" icon={Upload} onClick={() => fileRef.current?.click()}>Upload logo</Button>
                      {form.logo && <Button variant="danger-ghost" size="sm" icon={Trash2} onClick={() => set('logo', '')}>Remove</Button>}
                    </div>
                    <p className="text-xs text-slate-500">PNG or JPG, square works best. Shown on PDFs and in the app.</p>
                  </div>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={onLogo} />
                </div>
              </Card>
              <Card title="Business details">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input className="sm:col-span-2" label="Business name" required value={form.name} onChange={(e) => set('name', e.target.value)} />
                  <Input className="sm:col-span-2" label="Tagline" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />
                  <Input label="GSTIN" value={form.gstin} maxLength={15} onChange={(e) => set('gstin', e.target.value.toUpperCase())} error={form.gstin && !isValidGstin(form.gstin) ? 'Invalid GSTIN format' : ''} />
                  <Input label="PAN" value={form.pan} maxLength={10} onChange={(e) => set('pan', e.target.value.toUpperCase())} />
                  <Input label="Mobile" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
                  <Input label="Alternate mobile" value={form.altPhone} onChange={(e) => set('altPhone', e.target.value)} />
                  <Input label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
                  <Input label="Website" value={form.website} onChange={(e) => set('website', e.target.value)} />
                </div>
              </Card>
              <Card title="Address">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input className="sm:col-span-2" label="Address line 1" value={form.address?.line1} onChange={(e) => setIn('address', 'line1', e.target.value)} />
                  <Input className="sm:col-span-2" label="Address line 2" value={form.address?.line2} onChange={(e) => setIn('address', 'line2', e.target.value)} />
                  <Input label="City" value={form.address?.city} onChange={(e) => setIn('address', 'city', e.target.value)} />
                  <Input label="PIN code" value={form.address?.pincode} onChange={(e) => setIn('address', 'pincode', e.target.value)} />
                  <Select
                    className="sm:col-span-2"
                    label="State"
                    hint="Used to decide CGST+SGST (same state) or IGST (other state)"
                    value={form.address?.stateCode}
                    onChange={(e) => {
                      const st = stateByCode(e.target.value);
                      setForm((f) => ({ ...f, address: { ...f.address, state: st?.name || '', stateCode: st?.code || '' } }));
                    }}
                  >
                    {STATES.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
                  </Select>
                </div>
              </Card>
            </>
          )}

          {tab === 'bank' && (
            <>
              <Card title="Bank account" actions={<span className="text-xs text-slate-400">Printed under “Bank details”</span>}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input className="sm:col-span-2" label="Account holder name" value={form.bank?.accountName} onChange={(e) => setIn('bank', 'accountName', e.target.value)} />
                  <Input label="Account number" value={form.bank?.accountNumber} onChange={(e) => setIn('bank', 'accountNumber', e.target.value)} />
                  <Input label="IFSC code" value={form.bank?.ifsc} onChange={(e) => setIn('bank', 'ifsc', e.target.value.toUpperCase())} />
                  <Input label="Bank name" value={form.bank?.bankName} onChange={(e) => setIn('bank', 'bankName', e.target.value)} />
                  <Input label="Branch" value={form.bank?.branch} onChange={(e) => setIn('bank', 'branch', e.target.value)} />
                </div>
              </Card>
              <Card title="UPI payments">
                <Input label="UPI ID" value={form.upiId} onChange={(e) => set('upiId', e.target.value.trim())} placeholder="yourname@okaxis" hint="A payment QR code with the balance amount is printed on every invoice." />
              </Card>
            </>
          )}

          {tab === 'invoice' && (
            <>
              <Card title="Numbering & defaults">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input label="Invoice prefix" value={form.invoicePrefix} onChange={(e) => set('invoicePrefix', e.target.value)} hint={`e.g. ${form.invoicePrefix || 'KSS'}/26-27/001`} />
                  <Input label="Quotation prefix" value={form.quotationPrefix} onChange={(e) => set('quotationPrefix', e.target.value)} hint={`e.g. ${form.quotationPrefix || 'QT'}/26-27/001`} />
                  <Input label="Payment due in (days)" type="number" min="0" value={form.defaultDueDays} onChange={(e) => set('defaultDueDays', Number(e.target.value))} />
                  <Input label="Quotation valid for (days)" type="number" min="0" value={form.quotationValidityDays} onChange={(e) => set('quotationValidityDays', Number(e.target.value))} />
                  <Select label="Default GST rate for new items" value={form.defaultGstRate} onChange={(e) => set('defaultGstRate', Number(e.target.value))}>
                    {GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}
                  </Select>
                  <Input label="Authorised signatory name" value={form.signatoryName} onChange={(e) => set('signatoryName', e.target.value)} placeholder="Printed under the signature line" />
                  <div className="space-y-4 sm:col-span-2">
                    <Toggle checked={!!form.roundOff} onChange={(v) => set('roundOff', v)} label="Round off totals" description="Round the grand total to the nearest rupee by default" />
                    <Toggle checked={!!form.showHsnSummary} onChange={(v) => set('showHsnSummary', v)} label="Show HSN-wise tax summary on invoices" description="Adds a GST breakup table by HSN code to the invoice PDF" />
                  </div>
                </div>
              </Card>
              <Card title="Default terms & conditions">
                <div className="grid grid-cols-1 gap-4">
                  <Textarea label="Invoice terms" rows={4} value={form.terms} onChange={(e) => set('terms', e.target.value)} />
                  <Textarea label="Quotation terms" rows={4} value={form.quotationTerms} onChange={(e) => set('quotationTerms', e.target.value)} />
                </div>
              </Card>
            </>
          )}

          {tab === 'account' && (
            <>
              <Card title="Profile">
                <form onSubmit={saveProfile} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input label="Name" required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                  <Input label="Login email" type="email" required value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
                  <div className="sm:col-span-2"><Button type="submit" loading={accBusy === 'profile'}>Update profile</Button></div>
                </form>
              </Card>
              <Card title="Change password">
                <form onSubmit={changePassword} className="grid max-w-md grid-cols-1 gap-4">
                  <Input label="Current password" type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
                  <Input label="New password" type="password" required minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} hint="At least 6 characters" />
                  <Input label="Confirm new password" type="password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
                  <div><Button type="submit" loading={accBusy === 'pw'}>Change password</Button></div>
                </form>
              </Card>
            </>
          )}

          {tab !== 'account' && <div className="flex justify-end">{saveBtn}</div>}
        </div>
      </div>
    </div>
  );
}
