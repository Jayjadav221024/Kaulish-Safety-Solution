import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, Trash2, UserPlus, PackagePlus, Pencil, Save, Download, Building2, Phone, MapPin } from 'lucide-react';
import api, { downloadPdf } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Card, Combobox, Field, Input, PageLoader, Select, Textarea, Toggle } from '../components/ui';
import { CustomerFormModal, ProductFormModal } from '../components/forms';
import {
  GST_RATES, STATES, UNITS, addDays, amountInWords, computeTotals, errorMessage, formatMoney, joinAddress,
  stateByCode, toInputDate,
} from '../utils/helpers';
import DatePicker from '../components/DatePicker';

const newRow = (gst = 5) => ({
  key: Math.random().toString(36).slice(2),
  product: null, name: '', description: '', hsn: '', itemCode: '', qty: 1, unit: 'NOS', rate: '', discount: 0, gstRate: gst,
});

const GRID = 'lg:grid-cols-[minmax(0,4fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1.25fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.5fr)_36px]';

export default function DocumentForm({ type }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { company, can } = useApp();
  const isQuote = type === 'quotation';
  const label = isQuote ? 'Quotation' : 'Invoice';
  const defaultGst = company?.defaultGstRate ?? 5;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [number, setNumber] = useState('');

  const [customer, setCustomer] = useState(null);
  const [customerQuery, setCustomerQuery] = useState('');
  const [date, setDate] = useState(toInputDate());
  const [dueDate, setDueDate] = useState('');
  const [dueTouched, setDueTouched] = useState(false);
  const [posCode, setPosCode] = useState(company?.address?.stateCode || '24');
  const [items, setItems] = useState([newRow(defaultGst)]);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [roundOff, setRoundOff] = useState(company?.roundOff ?? true);
  const [shipSame, setShipSame] = useState(true);
  const [shipTo, setShipTo] = useState({ name: '', phone: '', address: { line1: '', line2: '', city: '', state: '', stateCode: '', pincode: '' } });

  const [customerModal, setCustomerModal] = useState(null); // null | {} | customer
  const [productModal, setProductModal] = useState(null); // null | { rowKey, name }

  const dueDays = isQuote ? company?.quotationValidityDays ?? 15 : company?.defaultDueDays ?? 15;

  /* ---------- load ---------- */
  useEffect(() => {
    (async () => {
      try {
        const [c, p] = await Promise.all([api.get('/customers'), api.get('/products')]);
        setCustomers(c.data);
        setProducts(p.data.filter((x) => x.isActive !== false));

        if (id) {
          const { data: d } = await api.get(`/invoices/${id}`);
          setNumber(d.number);
          const cust = c.data.find((x) => x._id === d.customer) || { _id: d.customer, ...d.billTo };
          setCustomer(cust);
          setDate(toInputDate(d.date));
          setDueDate(d.dueDate ? toInputDate(d.dueDate) : '');
          setDueTouched(true);
          setPosCode(d.placeOfSupply?.code || company?.address?.stateCode || '');
          setItems(d.items.map((it) => ({ ...newRow(), ...it, key: Math.random().toString(36).slice(2) })));
          setNotes(d.notes || '');
          setTerms(d.terms || '');
          setRoundOff(d.applyRoundOff);
          setShipSame(d.shipSameAsBill !== false);
          if (d.shipSameAsBill === false) setShipTo({ ...d.shipTo, address: { ...shipTo.address, ...d.shipTo?.address } });
        } else {
          const { data: n } = await api.get('/invoices/next-number', { params: { type } });
          setNumber(n.number);
          setDueDate(toInputDate(addDays(new Date(), dueDays)));
          setTerms((isQuote ? company?.quotationTerms : company?.terms) || '');
        }
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, type]);

  /* ---------- derived ---------- */
  const companyCode = company?.address?.stateCode || '';
  const intra = !posCode || !companyCode || posCode === companyCode;
  const totals = useMemo(() => computeTotals(items, { intra, roundOff }), [items, intra, roundOff]);
  const singleRate = useMemo(() => {
    const r = [...new Set(items.filter((i) => i.name).map((i) => Number(i.gstRate)))];
    return r.length === 1 ? r[0] : null;
  }, [items]);

  /* ---------- handlers ---------- */
  const pickCustomer = (c) => {
    setCustomer(c);
    setCustomerQuery('');
    setPosCode(c.address?.stateCode || companyCode);
  };

  const onDateChange = (v) => {
    setDate(v);
    if (!dueTouched && v) setDueDate(toInputDate(addDays(v, dueDays)));
  };

  const updateItem = (key, patch) => setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const removeItem = (key) => setItems((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== key) : [newRow(defaultGst)]));
  const addItem = () => setItems((rows) => [...rows, newRow(defaultGst)]);

  const fillFromProduct = (key, p) =>
    updateItem(key, {
      product: p._id, name: p.name, description: p.description || '', hsn: p.hsn || '', itemCode: p.itemCode || '',
      unit: p.unit || 'NOS', rate: p.rate ?? '', gstRate: p.gstRate ?? defaultGst,
    });

  const save = async (andDownload = false) => {
    if (!customer?._id) return toast.error('Please select a customer');
    const valid = items.filter((i) => i.name.trim());
    if (!valid.length) return toast.error('Add at least one item');
    const bad = valid.findIndex((i) => !(Number(i.qty) > 0));
    if (bad >= 0) return toast.error(`Item ${bad + 1}: quantity must be greater than 0`);

    const st = stateByCode(posCode);
    const body = {
      type,
      customer: customer._id,
      date,
      dueDate: dueDate || undefined,
      placeOfSupply: { state: st?.name || '', code: posCode },
      items: valid.map(({ key, ...rest }) => ({ ...rest, qty: Number(rest.qty), rate: Number(rest.rate) || 0, discount: Number(rest.discount) || 0, gstRate: Number(rest.gstRate) || 0 })),
      notes,
      terms,
      applyRoundOff: roundOff,
      shipSameAsBill: shipSame,
      shipTo: shipSame ? undefined : shipTo,
    };

    setSaving(andDownload ? 'download' : 'save');
    try {
      const { data } = id ? await api.put(`/invoices/${id}`, body) : await api.post('/invoices', body);
      toast.success(`${label} ${data.number} saved`);
      if (andDownload) await downloadPdf(data);
      navigate(`/${type}s/${data._id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div className="pb-24">
      {/* header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{id ? `Edit ${label}` : `New ${label}`}</h1>
            <p className="text-sm text-slate-500">{number}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* customer */}
        <Card title="Bill to" className="xl:col-span-2">
          {customer ? (
            <div className="flex items-start justify-between gap-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
              <div className="min-w-0 space-y-1.5">
                <p className="flex items-center gap-2 font-semibold text-slate-900"><Building2 className="h-4 w-4 text-brand-600" />{customer.name}</p>
                {customer.phone && <p className="flex items-center gap-2 text-sm text-slate-600"><Phone className="h-3.5 w-3.5 text-slate-400" />{customer.phone}</p>}
                {joinAddress(customer.address) && <p className="flex items-start gap-2 text-sm text-slate-600"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />{joinAddress(customer.address)}</p>}
                {customer.gstin && <p className="text-xs font-medium text-slate-500">GSTIN: {customer.gstin}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setCustomerModal(customer)}>Edit</Button>
                <Button variant="soft" size="sm" onClick={() => setCustomer(null)}>Change</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Combobox
                className="flex-1"
                autoFocus
                value={customerQuery}
                onChange={setCustomerQuery}
                onSelect={pickCustomer}
                options={customers}
                filterKeys={['name', 'phone', 'gstin', 'address.city']}
                placeholder="Search customer by name, phone or GSTIN…"
                renderOption={(c) => (
                  <div>
                    <p className="font-medium text-slate-800">{c.name}</p>
                    <p className="text-xs text-slate-500">{[c.phone, c.address?.city, c.gstin].filter(Boolean).join(' · ')}</p>
                  </div>
                )}
                footer={(close) => (
                  <button type="button" onClick={() => { close(); setCustomerModal({ name: customerQuery }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                    <UserPlus className="h-4 w-4" /> Add new customer{customerQuery && ` "${customerQuery}"`}
                  </button>
                )}
              />
              <Button variant="secondary" icon={UserPlus} onClick={() => setCustomerModal({})}>New customer</Button>
            </div>
          )}

          <div className="mt-4">
            <Toggle checked={shipSame} onChange={setShipSame} label="Ship to same address" description="Turn off to print a different delivery / site address" />
            {!shipSame && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input label="Ship to name" value={shipTo.name} onChange={(e) => setShipTo({ ...shipTo, name: e.target.value })} placeholder={customer?.name} />
                <Input label="Contact number" value={shipTo.phone} onChange={(e) => setShipTo({ ...shipTo, phone: e.target.value })} />
                <Input className="sm:col-span-2" label="Site / delivery address" value={shipTo.address.line1} onChange={(e) => setShipTo({ ...shipTo, address: { ...shipTo.address, line1: e.target.value } })} />
                <Input label="City" value={shipTo.address.city} onChange={(e) => setShipTo({ ...shipTo, address: { ...shipTo.address, city: e.target.value } })} />
                <Input label="PIN code" value={shipTo.address.pincode} onChange={(e) => setShipTo({ ...shipTo, address: { ...shipTo.address, pincode: e.target.value } })} />
              </div>
            )}
          </div>
        </Card>

        {/* details */}
        <Card title={`${label} details`}>
          <div className="space-y-4">
            <Field label={`${label} number`} hint={id ? '' : 'Generated automatically when saved'}>
              <input className="input font-medium" value={number} disabled />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <DatePicker label={`${label} date`} required value={date} onChange={onDateChange} />
              <DatePicker label={isQuote ? 'Valid till' : 'Due date'} value={dueDate} min={date} onChange={(v) => { setDueDate(v); setDueTouched(true); }} />
            </div>
            <Select label="Place of supply" value={posCode} onChange={(e) => setPosCode(e.target.value)} hint={intra ? 'Same state → CGST + SGST' : 'Other state → IGST'}>
              {STATES.map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
            </Select>
          </div>
        </Card>

        {/* items */}
        <Card title="Items" className="xl:col-span-3" bodyClassName="p-0">
          <div className={`hidden gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase lg:grid ${GRID}`}>
            <span>Item</span><span>HSN</span><span className="text-right">Qty</span><span>Unit</span><span className="text-right">Rate (₹)</span><span className="text-right">Disc %</span><span>GST</span><span className="text-right">Amount</span><span />
          </div>

          <div className="divide-y divide-slate-100">
            {items.map((it, idx) => {
              const line = totals.lines[idx];
              return (
                <div key={it.key} className={`grid grid-cols-3 items-start gap-x-2.5 gap-y-3 px-4 py-4 sm:grid-cols-4 sm:gap-3 sm:px-5 ${GRID}`}>
                  <div className="col-span-3 space-y-2 sm:col-span-4 lg:col-span-1">
                    <span className="label lg:hidden">Item {idx + 1}</span>
                    <Combobox
                      value={it.name}
                      onChange={(v) => updateItem(it.key, { name: v, product: null })}
                      onSelect={(p) => fillFromProduct(it.key, p)}
                      options={products}
                      filterKeys={['name', 'itemCode', 'hsn']}
                      placeholder="Search or type item name"
                      renderOption={(p) => (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800">{p.name}</p>
                            <p className="text-xs text-slate-500">{[p.itemCode, p.hsn && `HSN ${p.hsn}`, `GST ${p.gstRate}%`].filter(Boolean).join(' · ')}</p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-slate-700">{formatMoney(p.rate)}/{p.unit}</span>
                        </div>
                      )}
                      footer={!can('products:manage') ? undefined : (close) => (
                        <button type="button" onClick={() => { close(); setProductModal({ rowKey: it.key, name: it.name }); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                          <PackagePlus className="h-4 w-4" /> Save as new product{it.name && ` "${it.name}"`}
                        </button>
                      )}
                    />
                    <input className="input py-1.5 text-xs" placeholder="Description (optional)" value={it.description} onChange={(e) => updateItem(it.key, { description: e.target.value })} />
                  </div>
                  <div><span className="label lg:hidden">HSN</span><input className="input" value={it.hsn} onChange={(e) => updateItem(it.key, { hsn: e.target.value })} /></div>
                  <div><span className="label lg:hidden">Qty</span><input className="input text-right" type="number" step="any" min="0" value={it.qty} onChange={(e) => updateItem(it.key, { qty: e.target.value })} /></div>
                  <div>
                    <span className="label lg:hidden">Unit</span>
                    <select className="input px-2" value={it.unit} onChange={(e) => updateItem(it.key, { unit: e.target.value })}>
                      {[...new Set([...UNITS, it.unit])].map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </div>
                  <div><span className="label lg:hidden">Rate (₹)</span><input className="input text-right" type="number" step="any" min="0" placeholder="0.00" value={it.rate} onChange={(e) => updateItem(it.key, { rate: e.target.value })} /></div>
                  <div><span className="label lg:hidden">Disc %</span><input className="input text-right" type="number" step="any" min="0" max="100" value={it.discount} onChange={(e) => updateItem(it.key, { discount: e.target.value })} /></div>
                  <div>
                    <span className="label lg:hidden">GST</span>
                    <select className="input px-2" value={it.gstRate} onChange={(e) => updateItem(it.key, { gstRate: e.target.value })}>
                      {[...new Set([...GST_RATES, Number(it.gstRate)])].map((g) => <option key={g} value={g}>{g}%</option>)}
                    </select>
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 sm:col-span-3 lg:col-span-1 lg:block lg:bg-transparent lg:p-0 lg:text-right">
                    <span className="text-xs font-medium text-slate-500 lg:hidden">Amount</span>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900 lg:pt-2">{formatMoney(line?.amount)}</p>
                      {line?.taxAmount > 0 && <p className="text-[11px] text-slate-400">incl. tax {formatMoney(line.taxAmount)}</p>}
                    </div>
                  </div>
                  <div className="flex items-center justify-end self-center lg:items-start lg:self-start lg:pt-0.5">
                    <button type="button" title="Remove item" onClick={() => removeItem(it.key)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <Button variant="soft" size="sm" icon={Plus} onClick={addItem}>Add item</Button>
          </div>
        </Card>

        {/* notes & terms */}
        <Card title="Notes & terms" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-4">
            <Textarea label="Notes (printed on the PDF)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Site: Tower B, 5th floor balcony" />
            <Textarea label="Terms & conditions" rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} />
          </div>
        </Card>

        {/* totals */}
        <Card title="Summary">
          <dl className="space-y-2.5 text-sm">
            {totals.discountTotal > 0 && (
              <>
                <div className="flex justify-between"><dt className="text-slate-500">Gross amount</dt><dd>{formatMoney(totals.grossTotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd className="text-red-600">− {formatMoney(totals.discountTotal)}</dd></div>
              </>
            )}
            <div className="flex justify-between"><dt className="text-slate-500">Taxable amount</dt><dd>{formatMoney(totals.taxableTotal)}</dd></div>
            {intra ? (
              <>
                <div className="flex justify-between"><dt className="text-slate-500">CGST{singleRate !== null && ` @${singleRate / 2}%`}</dt><dd>{formatMoney(totals.cgst)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">SGST{singleRate !== null && ` @${singleRate / 2}%`}</dt><dd>{formatMoney(totals.sgst)}</dd></div>
              </>
            ) : (
              <div className="flex justify-between"><dt className="text-slate-500">IGST{singleRate !== null && ` @${singleRate}%`}</dt><dd>{formatMoney(totals.igst)}</dd></div>
            )}
            <div className="flex items-center justify-between">
              <dt><Toggle checked={roundOff} onChange={setRoundOff} label="Round off" /></dt>
              <dd className="text-slate-500">{totals.roundOff > 0 ? '+' : totals.roundOff < 0 ? '−' : ''} {formatMoney(Math.abs(totals.roundOff))}</dd>
            </div>
          </dl>
          <div className="mt-4 rounded-xl bg-brand-50 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-brand-800">Total</span>
              <span className="text-2xl font-semibold tracking-tight text-brand-800">{formatMoney(totals.grandTotal)}</span>
            </div>
            <p className="mt-1 text-xs text-brand-700/80">{amountInWords(totals.grandTotal)}</p>
          </div>
        </Card>
      </div>

      {/* sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 sm:text-xs">Total amount</p>
            <p className="truncate text-base font-semibold text-slate-900 sm:text-lg">{formatMoney(totals.grandTotal)}</p>
          </div>
          <div className="flex shrink-0 justify-end gap-2">
            <div className="hidden sm:block"><Button variant="secondary" onClick={() => navigate(-1)}>Cancel</Button></div>
            <Button variant="secondary" icon={Download} loading={saving === 'download'} disabled={!!saving} onClick={() => save(true)}><span className="hidden sm:inline">Save & download</span></Button>
            <Button icon={Save} loading={saving === 'save'} disabled={!!saving} onClick={() => save(false)}>Save<span className="hidden sm:inline"> {label.toLowerCase()}</span></Button>
          </div>
        </div>
      </div>

      <CustomerFormModal
        open={!!customerModal}
        customer={customerModal?._id ? customerModal : customerModal?.name ? { name: customerModal.name } : null}
        onClose={() => setCustomerModal(null)}
        onSaved={(c) => {
          setCustomers((list) => [...list.filter((x) => x._id !== c._id), c].sort((a, b) => a.name.localeCompare(b.name)));
          pickCustomer(c);
        }}
      />
      <ProductFormModal
        open={!!productModal}
        defaultGst={defaultGst}
        product={productModal?.name ? { name: productModal.name } : null}
        onClose={() => setProductModal(null)}
        onSaved={(p) => {
          setProducts((list) => [...list, p]);
          if (productModal?.rowKey) fillFromProduct(productModal.rowKey, p);
        }}
      />
    </div>
  );
}
