import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Search, UserX, UserCheck, MessageSquare, ChevronRight } from 'lucide-react';
import { subscriberService, packageService } from '../services/api.js';
import { formatKES, formatDate, statusBadge } from '../lib/utils.js';
import toast from 'react-hot-toast';

export default function SubscribersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['subscribers', search, status, page],
    queryFn: () => subscriberService.list({ search, status, page, limit: 20 }).then(r => r.data),
    keepPreviousData: true,
  });

  const suspendMut = useMutation({
    mutationFn: (id) => subscriberService.suspend(id),
    onSuccess: () => { qc.invalidateQueries(['subscribers']); toast.success('Subscriber suspended'); },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const reactivateMut = useMutation({
    mutationFn: (id) => subscriberService.reactivate(id),
    onSuccess: () => { qc.invalidateQueries(['subscribers']); toast.success('Subscriber reactivated'); },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const subscribers = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Subscribers</h1>
          <p className="text-sm text-gray-500 mt-0.5">{meta.total || 0} total subscribers</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add subscriber
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input pl-9" placeholder="Search by name, phone, username..." value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <select className="input w-auto" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All status</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="TERMINATED">Terminated</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left">
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Subscriber</th>
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Package</th>
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Balance</th>
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Joined</th>
                <th className="px-5 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i}><td colSpan={6} className="px-5 py-4"><div className="h-4 bg-gray-100 rounded animate-pulse" /></td></tr>
                ))
              ) : subscribers.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-12 text-center text-gray-400 text-sm">
                  {search || status ? 'No subscribers match your filters' : 'No subscribers yet — add your first one'}
                </td></tr>
              ) : subscribers.map(s => {
                const pkg = s.packages?.[0]?.package;
                return (
                  <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-gray-900">{s.full_name}</div>
                      <div className="text-xs text-gray-400">{s.phone} {s.pppoe_username ? `· ${s.pppoe_username}` : ''}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      {pkg ? (
                        <div>
                          <div className="text-gray-800">{pkg.name}</div>
                          <div className="text-xs text-gray-400">{pkg.speed_download}↓/{pkg.speed_upload}↑ Mbps</div>
                        </div>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-gray-800">{formatKES(s.balance)}</td>
                    <td className="px-5 py-3.5"><span className={statusBadge(s.status)}>{s.status}</span></td>
                    <td className="px-5 py-3.5 text-gray-500">{formatDate(s.created_at)}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1">
                        {s.status === 'ACTIVE' ? (
                          <button onClick={() => suspendMut.mutate(s.id)} title="Suspend"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                            <UserX size={15} />
                          </button>
                        ) : s.status === 'SUSPENDED' ? (
                          <button onClick={() => reactivateMut.mutate(s.id)} title="Reactivate"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-green-600 hover:bg-green-50 transition-colors">
                            <UserCheck size={15} />
                          </button>
                        ) : null}
                        <Link to={`/subscribers/${s.id}`} className="p-1.5 rounded-lg text-gray-400 hover:text-orbis-600 hover:bg-orbis-50 transition-colors">
                          <ChevronRight size={15} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {meta.total > 20 && (
          <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between text-sm text-gray-500">
            <span>Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, meta.total)} of {meta.total}</span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="btn-ghost py-1 px-3 disabled:opacity-40">Previous</button>
              <button disabled={page * 20 >= meta.total} onClick={() => setPage(p => p + 1)} className="btn-ghost py-1 px-3 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {showAdd && <AddSubscriberModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddSubscriberModal({ onClose }) {
  const qc = useQueryClient();
  const { data: pkgs } = useQuery({ queryKey: ['packages'], queryFn: () => packageService.list().then(r => r.data.data) });
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', pppoe_username: '', pppoe_password: '', package_id: '' });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const mut = useMutation({
    mutationFn: (data) => subscriberService.create(data),
    onSuccess: () => { qc.invalidateQueries(['subscribers']); onClose(); toast.success('Subscriber added'); },
    onError: (e) => toast.error(e.response?.data?.message || 'Failed to add subscriber'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="card w-full max-w-lg p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-5">Add subscriber</h2>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><label className="label">Full name *</label>
              <input className="input" placeholder="John Kamau" value={form.full_name} onChange={set('full_name')} /></div>
            <div><label className="label">Phone *</label>
              <input className="input" placeholder="0712345678" value={form.phone} onChange={set('phone')} /></div>
            <div><label className="label">Email</label>
              <input className="input" type="email" placeholder="john@email.com" value={form.email} onChange={set('email')} /></div>
            <div><label className="label">PPPoE username</label>
              <input className="input" placeholder="john_isp" value={form.pppoe_username} onChange={set('pppoe_username')} /></div>
            <div><label className="label">PPPoE password</label>
              <input className="input" type="password" placeholder="••••••••" value={form.pppoe_password} onChange={set('pppoe_password')} /></div>
            <div className="col-span-2"><label className="label">Package</label>
              <select className="input" value={form.package_id} onChange={set('package_id')}>
                <option value="">Select package</option>
                {pkgs?.filter(p => p.is_active).map(p => (
                  <option key={p.id} value={p.id}>{p.name} — {p.speed_download}Mbps — KSh {p.price}/mo</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={() => mut.mutate(form)} disabled={mut.isPending || !form.full_name || !form.phone}
              className="btn-primary flex-1">{mut.isPending ? 'Adding...' : 'Add subscriber'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
