import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { Button, Input, Modal, Select, Textarea } from './ui';
import {
  GST_RATES, PAYMENT_MODES, STATES, UNITS, errorMessage, formatMoney, isValidGstin, stateByCode, toInputDate,
} from '../utils/helpers';
import DatePicker from './DatePicker';

/* ======================= Customer ======================= */
const emptyCustomer = {
  name: '', contactPerson: '', phone: '', email: '', gstin: '', notes: '',
  address: { line1: '', line2: '', city: '', state: 'Gujarat', stateCode: '24', pincode: '' },
};

export function CustomerFormModal({ open, onClose, customer, onSaved }) {
  const [form, setForm] = useState(emptyCustomer);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(customer ? { ...emptyCustomer, ...customer, address: { ...emptyCustomer.address, ...customer.address } } : emptyCustomer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setAddr = (k, v) => setForm((f) => ({ ...f, address: { ...f.address, [k]: v } }));

  const onGstin = (v) => {
    const g = v.toUpperCase();
    set('gstin', g);
    // auto-pick state from first 2 digits of GSTIN
    const st = stateByCode(g.slice(0, 2));
    if (g.length >= 2 && st) setForm((f) => ({ ...f, gstin: g, address: { ...f.address, state: st.name, stateCode: st.code } }));
  };

  const gstinError = form.gstin && !isValidGstin(form.gstin) ? 'GSTIN looks invalid (15 characters, e.g. 24ABCDE1234F1Z5)' : '';

  const submit = async (e) => {
    e.preventDefault();
    if (gstinError) return toast.error(gstinError);
    setSaving(true);
    try {
      const { data } = customer?._id
        ? await api.put(`/customers/${customer._id}`, form)
        : await api.post('/customers', form);
      toast.success(customer?._id ? 'Customer updated' : 'Customer added');
      onSaved?.(data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={customer?._id ? 'Edit customer' : 'Add customer'}
      subtitle="Details appear on the Bill To section of invoices"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="customer-form" loading={saving}>Save customer</Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input className="sm:col-span-2" label="Customer / Business name" required autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Shree Residency Society" />
        <Input label="Contact person" value={form.contactPerson} onChange={(e) => set('contactPerson', e.target.value)} />
        <Input label="Mobile number" value={form.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
        <Input label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        <Input label="GSTIN" value={form.gstin} onChange={(e) => onGstin(e.target.value)} maxLength={15} error={gstinError} hint="Optional. State is filled automatically." />
        <Input className="sm:col-span-2" label="Address line 1" value={form.address.line1} onChange={(e) => setAddr('line1', e.target.value)} placeholder="Building, street" />
        <Input className="sm:col-span-2" label="Address line 2" value={form.address.line2} onChange={(e) => setAddr('line2', e.target.value)} placeholder="Area, landmark" />
        <Input label="City" value={form.address.city} onChange={(e) => setAddr('city', e.target.value)} />
        <Input label="PIN code" value={form.address.pincode} onChange={(e) => setAddr('pincode', e.target.value)} inputMode="numeric" maxLength={6} />
        <Select
          className="sm:col-span-2"
          label="State"
          value={form.address.stateCode}
          onChange={(e) => {
            const st = stateByCode(e.target.value);
            setForm((f) => ({ ...f, address: { ...f.address, state: st?.name || '', stateCode: st?.code || '' } }));
          }}
        >
          <option value="">Select state</option>
          {STATES.map((s) => (
            <option key={s.code} value={s.code}>{s.name} ({s.code})</option>
          ))}
        </Select>
        <Textarea className="sm:col-span-2" label="Notes" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
      </form>
    </Modal>
  );
}

/* ======================= Product ======================= */
const emptyProduct = { name: '', description: '', hsn: '', itemCode: '', unit: 'NOS', rate: '', gstRate: 5 };

export function ProductFormModal({ open, onClose, product, onSaved, defaultGst = 5 }) {
  const [form, setForm] = useState(emptyProduct);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(product ? { ...emptyProduct, ...product } : { ...emptyProduct, gstRate: defaultGst });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { ...form, rate: Number(form.rate) || 0, gstRate: Number(form.gstRate) || 0 };
      const { data } = product?._id ? await api.put(`/products/${product._id}`, body) : await api.post('/products', body);
      toast.success(product?._id ? 'Product updated' : 'Product added');
      onSaved?.(data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={product?._id ? 'Edit product' : 'Add product'}
      subtitle="Saved products can be picked quickly while billing"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="product-form" loading={saving}>Save product</Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-6">
        <Input className="sm:col-span-6" label="Product / service name" required autoFocus value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. 40 MM GARWARE NET BLACK" />
        <Textarea className="sm:col-span-6" label="Description" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Optional details printed below the item name" />
        <Input className="sm:col-span-3" label="HSN / SAC code" value={form.hsn} onChange={(e) => set('hsn', e.target.value)} placeholder="56081900" />
        <Input className="sm:col-span-3" label="Item code" value={form.itemCode} onChange={(e) => set('itemCode', e.target.value)} placeholder="BN-130" />
        <Input className="sm:col-span-2" label="Selling rate (₹)" type="number" step="0.01" min="0" required value={form.rate} onChange={(e) => set('rate', e.target.value)} />
        <Select className="sm:col-span-2" label="Unit" value={form.unit} onChange={(e) => set('unit', e.target.value)}>
          {[...new Set([...UNITS, form.unit])].map((u) => <option key={u}>{u}</option>)}
        </Select>
        <Select className="sm:col-span-2" label="GST rate" value={form.gstRate} onChange={(e) => set('gstRate', e.target.value)}>
          {[...new Set([...GST_RATES, Number(form.gstRate)])].map((g) => <option key={g} value={g}>{g}%</option>)}
        </Select>
      </form>
    </Modal>
  );
}

/* ======================= Payment ======================= */
export function PaymentModal({ open, onClose, invoice, onSaved }) {
  const balance = Math.max(0, Math.round(((invoice?.grandTotal || 0) - (invoice?.amountPaid || 0)) * 100) / 100);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm({ amount: balance, date: toInputDate(), mode: 'UPI', reference: '', note: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post(`/invoices/${invoice._id}/payments`, { ...form, amount: Number(form.amount) });
      toast.success('Payment recorded');
      onSaved?.(data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Record payment"
      subtitle={`${invoice?.number} · Balance due ${formatMoney(balance)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="payment-form" loading={saving}>Save payment</Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Input className="col-span-2" label="Amount received (₹)" type="number" step="0.01" min="0.01" max={balance} required autoFocus value={form.amount ?? ''} onChange={(e) => set('amount', e.target.value)} />
        <DatePicker label="Date" required value={form.date || ''} onChange={(v) => set('date', v)} />
        <Select label="Mode" value={form.mode} onChange={(e) => set('mode', e.target.value)}>
          {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
        </Select>
        <Input className="col-span-2" label="Reference / Txn ID" value={form.reference || ''} onChange={(e) => set('reference', e.target.value)} placeholder="UPI ref, cheque no., etc." />
        <Input className="col-span-2" label="Note" value={form.note || ''} onChange={(e) => set('note', e.target.value)} />
      </form>
    </Modal>
  );
}
