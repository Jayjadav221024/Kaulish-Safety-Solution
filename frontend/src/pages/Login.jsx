import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff, ShieldCheck, ReceiptText, IndianRupee } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button, Input } from '../components/ui';
import { errorMessage } from '../utils/helpers';

export default function Login() {
  const { login } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err), { id: 'login-error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* brand panel */}
      <div className="relative hidden overflow-hidden bg-brand-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-accent-400/15 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-lg font-extrabold text-brand-800">KS</div>
          <div>
            <p className="text-lg font-bold tracking-tight">KUALISH SAFETY SOLUTION</p>
            <p className="text-sm text-brand-200">Safety • Strength • Style</p>
          </div>
        </div>
        <div className="relative">
          <h2 className="text-[42px] leading-[1.1] font-extrabold tracking-tight text-white">
            Billing made simple<br />for your safety business.
          </h2>
          <ul className="mt-8 space-y-4 text-brand-100">
            {[
              [ReceiptText, 'GST invoices and quotations in seconds'],
              [IndianRupee, 'Track payments and outstanding balances'],
              [ShieldCheck, 'Professional PDFs with UPI QR code'],
            ].map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-accent-300 ring-1 ring-white/10"><Icon className="h-5 w-5" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-300">Vadodara, Gujarat</p>
      </div>

      {/* form */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 font-bold text-white">KS</div>
            <p className="font-bold">KUALISH SAFETY SOLUTION</p>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to manage your invoices.</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Input label="Email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <input className="input pr-10" type={show ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600">
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={loading}>Sign in</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
