import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Download, Printer, Pencil, Trash2, Copy, IndianRupee, ArrowRightLeft, MessageCircle, X, Building2, Phone, Mail, FileText, ExternalLink,
} from 'lucide-react';
import api, { downloadPdf, fetchPdf, openPdf, peek } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Card, ConfirmDialog, PageLoader, Spinner, StatusBadge } from '../components/ui';
import { PaymentModal } from '../components/forms';
import { errorMessage, formatDate, formatMoney, isOverdue, joinAddress } from '../utils/helpers';

export default function DocumentView({ type }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { company, can } = useApp();
  const isQuote = type === 'quotation';
  const label = isQuote ? 'Quotation' : 'Invoice';

  const [doc, setDoc] = useState(() => peek(`/invoices/${id}`) || null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [busy, setBusy] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'delete' | { paymentId }

  const loadPdf = useCallback(async () => {
    try {
      const blob = await fetchPdf(id);
      setPdfUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
    } catch {
      setPdfUrl(null);
    }
  }, [id]);

  useEffect(() => {
    api
      .get(`/invoices/${id}`)
      .then((r) => setDoc(r.data))
      .catch((e) => {
        toast.error(errorMessage(e));
        navigate(`/${type}s`);
      });
    loadPdf();
  }, [id, type, navigate, loadPdf]);

  useEffect(() => () => pdfUrl && URL.revokeObjectURL(pdfUrl), [pdfUrl]);

  const refresh = (updated) => {
    setDoc(updated);
    loadPdf();
  };

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const onDelete = () =>
    run('delete', async () => {
      await api.delete(`/invoices/${id}`);
      toast.success(`${label} deleted`);
      navigate(`/${type}s`, { replace: true });
    });

  const onDeletePayment = (paymentId) =>
    run('payment', async () => {
      const { data } = await api.delete(`/invoices/${id}/payments/${paymentId}`);
      toast.success('Payment removed');
      setConfirm(null);
      refresh(data);
    });

  const onConvert = () =>
    run('convert', async () => {
      const { data } = await api.post(`/invoices/${id}/convert`);
      toast.success(`Invoice ${data.number} created`);
      navigate(`/invoices/${data._id}`);
    });

  const onDuplicate = () =>
    run('duplicate', async () => {
      const { data } = await api.post(`/invoices/${id}/duplicate`);
      toast.success(`Copied as ${data.number}`);
      navigate(`/${type}s/${data._id}/edit`);
    });

  const shareWhatsApp = () => {
    const phone = (doc.billTo?.phone || '').replace(/\D/g, '');
    const lines = [
      `Dear ${doc.billTo?.name},`,
      '',
      `Please find the details of ${label.toLowerCase()} *${doc.number}* dated ${formatDate(doc.date)}.`,
      `Amount: *${formatMoney(doc.grandTotal)}*`,
      !isQuote && doc.balance > 0 ? `Balance due: *${formatMoney(doc.balance)}* by ${formatDate(doc.dueDate)}` : '',
      !isQuote && company?.upiId ? `UPI: ${company.upiId}` : '',
      '',
      `Thank you,`,
      company?.name,
      [company?.phone, company?.altPhone].filter(Boolean).join(', '),
    ].filter((l) => l !== '');
    const url = `https://wa.me/${phone.length === 10 ? '91' + phone : phone}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank');
  };

  if (!doc) return <PageLoader />;

  const overdue = isOverdue(doc);

  return (
    <div>
      {/* header */}
      <div className="mb-5 flex flex-col gap-4 sm:mb-6">
        <div className="flex items-start gap-3">
          <button onClick={() => navigate(`/${type}s`)} className="shrink-0 rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-lg font-semibold tracking-tight break-all text-slate-900 sm:text-2xl">{doc.number}</h1>
              <StatusBadge doc={doc} />
            </div>
            <p className="text-[13px] text-slate-500 sm:text-sm">{label} for {doc.billTo?.name} · {formatDate(doc.date)}<span className="hidden sm:inline">{doc.createdByName && ` · created by ${doc.createdByName}`}</span></p>
          </div>
        </div>

        {/* desktop actions */}
        <div className="hidden flex-wrap gap-2 sm:flex sm:pl-14">
          {!isQuote && doc.balance > 0 && can('payments:record') && (
            <Button icon={IndianRupee} onClick={() => setPayOpen(true)}>Record payment</Button>
          )}
          {isQuote && !doc.convertedTo && can('invoices:create') && (
            <Button icon={ArrowRightLeft} loading={busy === 'convert'} onClick={onConvert}>Convert to invoice</Button>
          )}
          <Button variant="secondary" icon={Download} loading={busy === 'download'} onClick={() => run('download', () => downloadPdf(doc))}>Download</Button>
          <Button variant="secondary" icon={Printer} onClick={() => run('print', () => openPdf(id))}>Print</Button>
          <Button variant="secondary" icon={MessageCircle} onClick={shareWhatsApp}>WhatsApp</Button>
          {can(`${type}s:edit`) && <Button variant="secondary" icon={Pencil} onClick={() => navigate(`/${type}s/${id}/edit`)}>Edit</Button>}
          {can(`${type}s:create`) && <Button variant="secondary" size="icon" title="Duplicate" loading={busy === 'duplicate'} onClick={onDuplicate} icon={Copy} />}
          {can(`${type}s:delete`) && <Button variant="danger-ghost" size="icon" title="Delete" onClick={() => setConfirm('delete')} icon={Trash2} />}
        </div>

        {/* mobile actions */}
        <div className="space-y-2 sm:hidden">
          {!isQuote && doc.balance > 0 && can('payments:record') && (
            <Button className="w-full" icon={IndianRupee} onClick={() => setPayOpen(true)}>Record payment</Button>
          )}
          {isQuote && !doc.convertedTo && can('invoices:create') && (
            <Button className="w-full" icon={ArrowRightLeft} loading={busy === 'convert'} onClick={onConvert}>Convert to invoice</Button>
          )}
          <div className="grid grid-cols-4 gap-2">
            {[
              [Download, 'Download', () => run('download', () => downloadPdf(doc)), busy === 'download'],
              [MessageCircle, 'WhatsApp', shareWhatsApp],
              can(`${type}s:edit`) ? [Pencil, 'Edit', () => navigate(`/${type}s/${id}/edit`)] : [Printer, 'Print', () => run('print', () => openPdf(id))],
              can(`${type}s:create`) ? [Copy, 'Copy', onDuplicate, busy === 'duplicate'] : null,
              can(`${type}s:delete`) ? [Trash2, 'Delete', () => setConfirm('delete'), false, true] : null,
            ]
              .filter(Boolean)
              .slice(0, 4)
              .map(([Icon, text, fn, loading, danger]) => (
                <button
                  key={text}
                  onClick={fn}
                  className={`flex flex-col items-center gap-1 rounded-lg border bg-white py-2.5 text-[11px] font-medium active:bg-slate-50 ${danger ? 'border-red-100 text-red-600' : 'border-slate-200 text-slate-700'}`}
                >
                  {loading ? <Spinner className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                  {text}
                </button>
              ))}
          </div>
        </div>
      </div>

      {doc.convertedTo && (
        <div className="mb-5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          This quotation was converted to invoice{' '}
          <Link to={`/invoices/${doc.convertedTo._id || doc.convertedTo}`} className="font-semibold underline">{doc.convertedTo.number || 'view'}</Link>.
        </div>
      )}
      {doc.convertedFrom && (
        <div className="mb-5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Created from quotation{' '}
          <Link to={`/quotations/${doc.convertedFrom._id || doc.convertedFrom}`} className="font-semibold underline">{doc.convertedFrom.number || 'view'}</Link>.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* PDF preview: mobile browsers cannot show a PDF inside the page, so show a summary card instead */}
        <div className="card overflow-hidden sm:hidden">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600"><FileText className="h-5 w-5" strokeWidth={1.75} /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{doc.number.replace(/\//g, '-')}.pdf</p>
              <p className="text-xs text-slate-500">{doc.items?.length} item{doc.items?.length === 1 ? '' : 's'} · A4 PDF</p>
            </div>
            <Button size="sm" variant="secondary" icon={ExternalLink} onClick={() => run('print', () => openPdf(id))}>Open</Button>
          </div>
          <ul className="divide-y divide-slate-100">
            {doc.items?.map((it, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="leading-snug font-medium text-slate-800">{it.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{it.qty} {it.unit} × {formatMoney(it.rate)} · GST {it.gstRate}%</p>
                </div>
                <p className="shrink-0 font-medium text-slate-900">{formatMoney(it.amount ?? it.total)}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="card hidden overflow-hidden sm:block">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h3 className="text-sm font-semibold text-slate-800">PDF preview</h3>
            <span className="text-xs text-slate-400">A4 · exactly what your customer receives</span>
          </div>
          <div className="bg-slate-100">
            {pdfUrl ? (
              <iframe title="PDF preview" src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} className="h-[78vh] w-full" />
            ) : (
              <div className="flex h-[60vh] items-center justify-center"><Spinner /></div>
            )}
          </div>
        </div>

        {/* side panel */}
        <div className="space-y-4 sm:space-y-6">
          <Card title="Amount">
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Taxable amount</span><span>{formatMoney(doc.taxableTotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">GST ({doc.taxType === 'inter' ? 'IGST' : 'CGST + SGST'})</span><span>{formatMoney(doc.taxTotal)}</span></div>
              {doc.roundOff !== 0 && <div className="flex justify-between"><span className="text-slate-500">Round off</span><span>{formatMoney(doc.roundOff)}</span></div>}
              <div className="flex justify-between border-t border-slate-100 pt-2.5 text-base font-semibold text-slate-900"><span>Total</span><span>{formatMoney(doc.grandTotal)}</span></div>
              {!isQuote && (
                <>
                  <div className="flex justify-between text-emerald-700"><span>Received</span><span>{formatMoney(doc.amountPaid)}</span></div>
                  <div className={`flex justify-between rounded-lg px-3 py-2 font-semibold ${doc.balance > 0 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    <span>{doc.balance > 0 ? 'Balance due' : 'Fully paid'}</span>
                    <span>{formatMoney(Math.max(doc.balance, 0))}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between pt-1 text-xs">
                <span className="text-slate-500">{isQuote ? 'Valid till' : 'Due date'}</span>
                <span className={overdue ? 'font-semibold text-red-600' : 'text-slate-600'}>{formatDate(doc.dueDate)}{overdue && ' · overdue'}</span>
              </div>
            </div>
          </Card>

          <Card title="Customer">
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2 font-semibold text-slate-900"><Building2 className="h-4 w-4 text-brand-600" />{doc.billTo?.name}</p>
              {doc.billTo?.phone && (
                <a href={`tel:${doc.billTo.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-brand-700"><Phone className="h-3.5 w-3.5 text-slate-400" />{doc.billTo.phone}</a>
              )}
              {doc.billTo?.email && <p className="flex items-center gap-2 text-slate-600"><Mail className="h-3.5 w-3.5 text-slate-400" />{doc.billTo.email}</p>}
              {joinAddress(doc.billTo?.address) && <p className="text-slate-500">{joinAddress(doc.billTo.address)}</p>}
              {doc.billTo?.gstin && <p className="text-xs font-medium text-slate-500">GSTIN: {doc.billTo.gstin}</p>}
            </div>
          </Card>

          {!isQuote && (
            <Card
              title="Payments"
              actions={doc.balance > 0 && can('payments:record') && <Button variant="soft" size="sm" onClick={() => setPayOpen(true)}>Add</Button>}
            >
              {doc.payments?.length ? (
                <ul className="space-y-3">
                  {doc.payments.map((p) => (
                    <li key={p._id} className="group flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-3">
                      <div className="text-sm">
                        <p className="font-semibold text-slate-900">{formatMoney(p.amount)}</p>
                        <p className="text-xs text-slate-500">{formatDate(p.date)} · {p.mode}{p.reference && ` · ${p.reference}`}</p>
                        {p.note && <p className="mt-1 text-xs text-slate-400">{p.note}</p>}
                      </div>
                      {can('payments:delete') && <button title="Remove payment" onClick={() => setConfirm({ paymentId: p._id })} className="rounded p-1 text-slate-300 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 sm:opacity-0">
                        <X className="h-4 w-4" />
                      </button>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-center text-sm text-slate-400">No payments recorded yet</p>
              )}
            </Card>
          )}
        </div>
      </div>

      <PaymentModal open={payOpen} invoice={doc} onClose={() => setPayOpen(false)} onSaved={refresh} />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={onDelete}
        loading={busy === 'delete'}
        title={`Delete ${label.toLowerCase()} ${doc.number}?`}
        message="This permanently removes the document and its payment history. This cannot be undone."
      />
      <ConfirmDialog
        open={!!confirm?.paymentId}
        onClose={() => setConfirm(null)}
        onConfirm={() => onDeletePayment(confirm.paymentId)}
        loading={busy === 'payment'}
        title="Remove this payment?"
        confirmLabel="Remove"
        message="The invoice balance will be updated."
      />
    </div>
  );
}
