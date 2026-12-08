import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, Landmark, FileCog, Palette, Upload, Trash2, Save, Check } from 'lucide-react';
import api from '../api/client';
import { useApp } from '../context/AppContext';
import { BrandMark } from '../components/Layout';
import { Button, Card, Input, PageHeader, PageLoader, Select, Textarea, Toggle } from '../components/ui';
import { GST_RATES, STATES, errorMessage, isValidGstin, stateByCode } from '../utils/helpers';

const TABS = [
  ['business', 'Business profile', Building2],
  ['bank', 'Bank & UPI', Landmark],
  ['invoice', 'Invoice settings', FileCog],
  ['design', 'PDF design', Palette],
];

const THEMES = [
  ['#166534', 'Forest Green', 'Kualish brand'],
  ['#0F766E', 'Teal', 'Fresh & calm'],
  ['#1E3A8A', 'Royal Blue', 'Corporate'],
  ['#334155', 'Charcoal', 'Minimal'],
  ['#7F1D1D', 'Maroon', 'Classic'],
  ['#9A3412', 'Burnt Orange', 'Warm'],
  ['#5B21B6', 'Purple', 'Premium'],
  ['#0C4A6E', 'Ocean', 'Deep blue'],
];

/** Small HTML mock of the PDF header so the user sees the colour before saving. */
function ThemePreview({ color, company }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="relative overflow-hidden px-5 py-4 text-white" style={{ background: color }}>
        <div className="absolute -top-10 -right-6 h-32 w-32 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-xs font-extrabold" style={{ color }}>
            {company?.logo ? <img src={company.logo} alt="" className="h-8 w-8 object-contain" /> : 'KS'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">{company?.name}</p>
            <p className="truncate text-[10px] opacity-80">{company?.tagline}</p>
          </div>
          <p className="text-base font-extrabold tracking-wide">TAX INVOICE</p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-4 gap-2">
          {['Date', 'Due', 'Supply'].map((l) => (
            <div key={l} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5">
              <p className="text-[8px] font-bold text-slate-400 uppercase">{l}</p>
              <p className="text-[10px] font-bold text-slate-700">08 Dec</p>
            </div>
          ))}
          <div className="rounded-md px-2 py-1.5 text-white" style={{ background: color, filter: 'brightness(0.8)' }}>
            <p className="text-[8px] font-bold uppercase opacity-80">Due</p>
            <p className="text-[10px] font-extrabold">₹1,22,599</p>
          </div>
        </div>
        <div className="h-5 rounded-md" style={{ background: color }} />
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex justify-between border-b border-slate-100 pb-1.5 text-[10px]">
            <span className="font-semibold text-slate-700">Garware safety net {i}</span>
            <span className="font-bold text-slate-800">₹56,622.30</span>
          </div>
        ))}
        <div className="ml-auto w-1/2 rounded-md px-3 py-2 text-right text-xs font-extrabold text-white" style={{ background: color }}>₹1,22,599.00</div>
      </div>
    </div>
  );
}

export default function Settings() {
  const { company, setCompany } = useApp();
  const [tab, setTab] = useState('business');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (company) setForm(structuredClone(company));
  }, [company]);

  if (!form) return <PageLoader />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setIn = (group, k, v) => setForm((f) => ({ ...f, [group]: { ...(f[group] || {}), [k]: v } }));
  const theme = form.pdfTheme || '#166534';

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

  const saveBtn = <Button icon={Save} loading={saving} onClick={save}>Save changes</Button>;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Company details printed on every invoice and quotation" actions={saveBtn} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {TABS.map(([key, text, Icon]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                tab === key ? 'bg-white text-brand-800 shadow-card ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70'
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

          {tab === 'design' && (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              <Card title="PDF colour theme" actions={<span className="text-xs text-slate-400">Applies to all invoices & quotations</span>}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {THEMES.map(([hex, name, hint]) => {
                    const active = theme.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => set('pdfTheme', hex)}
                        className={`group rounded-xl border p-2.5 text-left transition ${active ? 'border-brand-500 ring-4 ring-brand-500/10' : 'border-slate-200 hover:border-slate-300'}`}
                      >
                        <div className="relative mb-2 h-14 overflow-hidden rounded-lg" style={{ background: hex }}>
                          <div className="absolute -top-4 -right-4 h-12 w-12 rounded-full bg-white/15" />
                          {active && <span className="absolute right-1.5 bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-ink"><Check className="h-3 w-3" /></span>}
                        </div>
                        <p className="text-xs font-bold text-ink">{name}</p>
                        <p className="text-[11px] text-slate-500">{hint}</p>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-5 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <input type="color" value={theme} onChange={(e) => set('pdfTheme', e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" />
                  <div>
                    <p className="text-sm font-bold text-ink">Custom colour</p>
                    <p className="text-xs text-slate-500">Pick any colour that matches your brand · <span className="font-mono">{theme.toUpperCase()}</span></p>
                  </div>
                </div>
              </Card>
              <div>
                <p className="mb-2 text-xs font-bold tracking-wider text-slate-400 uppercase">Preview</p>
                <ThemePreview color={theme} company={form} />
                <p className="mt-2 text-xs text-slate-400">Save, then open any invoice to see the full PDF.</p>
              </div>
            </div>
          )}

          <div className="flex justify-end">{saveBtn}</div>
        </div>
      </div>
    </div>
  );
}
