import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../services/api.js';
import { useAuthStore } from '../store/auth.store.js';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await authService.login(form);
      setAuth(data.data);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orbis-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-6">
            <svg width="40" height="40" viewBox="0 0 36 36" fill="none">
              <rect width="36" height="36" rx="9" fill="#26215C"/>
              <ellipse cx="18" cy="18" rx="11" ry="4.5" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
              <ellipse cx="18" cy="18" rx="4.5" ry="11" stroke="#534AB7" strokeWidth="1.2" fill="none"/>
              <circle cx="18" cy="18" r="8" stroke="#EF9F27" strokeWidth="0.8" fill="none" strokeDasharray="2 2"/>
              <circle cx="18" cy="18" r="2" fill="#EF9F27"/>
              <circle cx="26" cy="18" r="1.8" fill="#EEEDFE"/>
            </svg>
            <span className="text-2xl font-semibold text-orbis-900 tracking-widest">ORBIS</span>
          </div>
          <h1 className="text-xl font-semibold text-gray-900">Welcome back</h1>
          <p className="text-sm text-gray-500 mt-1">Sign in to your ISP dashboard</p>
        </div>

        <div className="card p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Email address</label>
              <input className="input" type="email" placeholder="admin@myisp.co.ke" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" placeholder="••••••••" value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <p className="text-center text-sm text-gray-500 mt-4">
            Don't have an account?{' '}
            <Link to="/register" className="text-orbis-600 font-medium hover:underline">Get started free</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
