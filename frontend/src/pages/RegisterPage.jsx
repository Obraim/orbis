import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/api.js';
import { useAuthStore } from '../store/auth.store.js';
import toast from 'react-hot-toast';

export default function RegisterPage() {
  const [form, setForm] = useState({ companyName: '', subdomain: '', name: '', email: '', password: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await authService.register(form);
      setAuth(data.data);
      toast.success('Account created! Welcome to Orbis.');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orbis-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-4">
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
              <rect width="36" height="36" rx="9" fill="#26215C"/>
              <ellipse cx="18" cy="18" rx="11" ry="4.5" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
              <ellipse cx="18" cy="18" rx="4.5" ry="11" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
              <circle cx="18" cy="18" r="8" stroke="#EF9F27" strokeWidth="0.8" fill="none" strokeDasharray="2 2"/>
              <circle cx="18" cy="18" r="2" fill="#EF9F27"/>
            </svg>
            <span className="text-xl font-semibold text-orbis-900 tracking-widest">ORBIS</span>
          </div>
          <h1 className="text-xl font-semibold text-gray-900">Create your ISP account</h1>
          <p className="text-sm text-gray-500 mt-1">14-day free trial · No credit card required</p>
        </div>

        <div className="card p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="label">ISP Company Name</label>
                <input className="input" placeholder="Nairobi Connect Ltd" value={form.companyName} onChange={set('companyName')} required />
              </div>
              <div className="col-span-2">
                <label className="label">Subdomain</label>
                <div className="flex">
                  <input className="input rounded-r-none" placeholder="nairobiconnect" value={form.subdomain}
                    onChange={(e) => setForm((f) => ({ ...f, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))} required />
                  <span className="flex items-center px-3 bg-gray-100 border border-l-0 border-gray-200 rounded-r-lg text-sm text-gray-500 whitespace-nowrap">.orbisbilling.com</span>
                </div>
              </div>
              <div>
                <label className="label">Your Name</label>
                <input className="input" placeholder="John Kamau" value={form.name} onChange={set('name')} required />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" placeholder="0712345678" value={form.phone} onChange={set('phone')} required />
              </div>
              <div className="col-span-2">
                <label className="label">Email</label>
                <input className="input" type="email" placeholder="john@nairobiconnect.co.ke" value={form.email} onChange={set('email')} required />
              </div>
              <div className="col-span-2">
                <label className="label">Password</label>
                <input className="input" type="password" placeholder="Min 8 characters" value={form.password} onChange={set('password')} required minLength={8} />
              </div>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5 mt-2">
              {loading ? 'Creating account...' : 'Create free account'}
            </button>
          </form>
          <p className="text-center text-sm text-gray-500 mt-4">
            Already have an account?{' '}
            <Link to="/login" className="text-orbis-600 font-medium hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
