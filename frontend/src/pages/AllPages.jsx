// InvoicesPage.jsx
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Download, RefreshCw } from 'lucide-react';
import { invoiceService } from '../services/api.js';
import { formatKES, formatDate, statusBadge } from '../lib/utils.js';
import toast from 'react-hot-toast';

export function InvoicesPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', status, page],
    queryFn: () => invoiceService.list({ status, page, limit: 20 }).then(r => r.data),
    keepPreviousData: true,
  });

  const bulkMut = useMutation({
    mutationFn: () => invoiceService.bulkGenerate(),
    onSuccess: (r) => { qc.invalidateQueries(['invoices']); toast.success(r.data.message); },
    onError: e => toast.error(e.response?.data?.message || 'Failed'),
  });

  const invoices = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-xl font-semibold text-gray-900">Invoices</h1><p className="text-sm text-gray-500 mt-0.5">{meta.total || 0} total invoices</p></div>
        <div className="flex gap-2">
          <button onClick={() => bulkMut.mutate()} disabled={bulkMut.isPending} className="btn-secondary flex items-center gap-2">
            <RefreshCw size={14} className={bulkMut.isPending ? 'animate-spin' : ''}/>{bulkMut.isPending ? 'Generating...' : 'Bulk generate'}
          </button>
        </div>
      </div>

      <div className="card p-4">
        <select className="input w-auto" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All invoices</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="OVERDUE">Overdue</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50">
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice #</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Subscriber</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Due date</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">PDF</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? [...Array(6)].map((_, i) => <tr key={i}><td colSpan={6} className="px-5 py-4"><div className="h-4 bg-gray-100 rounded animate-pulse" /></td></tr>)
                : invoices.length === 0 ? <tr><td colSpan={6} className="px-5 py-10 text-center text-gray-400 text-sm">No invoices found</td></tr>
                : invoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-mono text-xs text-gray-700">{inv.invoice_number}</td>
                    <td className="px-5 py-3"><div className="font-medium text-gray-800">{inv.subscriber?.full_name}</div><div className="text-xs text-gray-400">{inv.subscriber?.phone}</div></td>
                    <td className="px-5 py-3 font-semibold">{formatKES(inv.amount)}</td>
                    <td className="px-5 py-3 text-gray-500">{formatDate(inv.due_date)}</td>
                    <td className="px-5 py-3"><span className={statusBadge(inv.status)}>{inv.status}</span></td>
                    <td className="px-5 py-3">{inv.pdf_url ? <a href={inv.pdf_url} target="_blank" rel="noopener noreferrer" className="text-orbis-600 hover:underline flex items-center gap-1 text-xs"><Download size={13}/>PDF</a> : <span className="text-gray-300 text-xs">—</span>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {meta.total > 20 && (
          <div className="px-5 py-3 border-t flex items-center justify-between text-sm text-gray-500">
            <span>{meta.total} total</span>
            <div className="flex gap-2">
              <button disabled={page===1} onClick={()=>setPage(p=>p-1)} className="btn-ghost py-1 px-3 disabled:opacity-40">Previous</button>
              <button disabled={page*20>=meta.total} onClick={()=>setPage(p=>p+1)} className="btn-ghost py-1 px-3 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// PaymentsPage.jsx
export function PaymentsPage() {
  const [page, setPage] = useState(1);
  const [method, setMethod] = useState('');
  const [showManual, setShowManual] = useState(false);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['payments', method, page],
    queryFn: () => import('../services/api.js').then(m => m.paymentService.list({ method, page, limit: 20 }).then(r => r.data)),
    keepPreviousData: true,
  });

  const payments = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold text-gray-900">Payments</h1><p className="text-sm text-gray-500 mt-0.5">{meta.total||0} total payments</p></div>
        <button onClick={()=>setShowManual(true)} className="btn-primary flex items-center gap-2"><Plus size={16}/>Record payment</button>
      </div>

      <div className="card p-4">
        <select className="input w-auto" value={method} onChange={e=>{setMethod(e.target.value);setPage(1);}}>
          <option value="">All methods</option>
          <option value="MPESA">M-Pesa</option>
          <option value="AIRTEL">Airtel Money</option>
          <option value="CASH">Cash</option>
          <option value="BANK">Bank</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50">
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Subscriber</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Method</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            </tr></thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? [...Array(6)].map((_,i)=><tr key={i}><td colSpan={6} className="px-5 py-4"><div className="h-4 bg-gray-100 rounded animate-pulse"/></td></tr>)
                : payments.length===0 ? <tr><td colSpan={6} className="px-5 py-10 text-center text-gray-400 text-sm">No payments found</td></tr>
                : payments.map(p=>(
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3"><div className="font-medium text-gray-800">{p.subscriber?.full_name}</div><div className="text-xs text-gray-400">{p.subscriber?.phone}</div></td>
                    <td className="px-5 py-3 font-semibold text-green-700">{formatKES(p.amount)}</td>
                    <td className="px-5 py-3"><span className="text-xs font-medium bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">{p.method}</span></td>
                    <td className="px-5 py-3 font-mono text-xs text-gray-600">{p.mpesa_receipt || p.reference || '—'}</td>
                    <td className="px-5 py-3"><span className={statusBadge(p.status)}>{p.status}</span></td>
                    <td className="px-5 py-3 text-gray-500">{formatDate(p.paid_at || p.created_at)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// MikroTikPage.jsx
export function MikroTikPage() {
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(null);

  const { data: devices } = useQuery({ queryKey: ['mikrotik'], queryFn: () => import('../services/api.js').then(m => m.mikrotikService.list().then(r=>r.data.data)) });
  const { data: sessions } = useQuery({ queryKey: ['mikrotik-sessions', selectedDevice], queryFn: () => import('../services/api.js').then(m=>m.mikrotikService.sessions(selectedDevice).then(r=>r.data.data)), enabled: !!selectedDevice });

  const testMut = useMutation({
    mutationFn: (id) => import('../services/api.js').then(m=>m.mikrotikService.test(id)),
    onSuccess: (r) => { qc.invalidateQueries(['mikrotik']); toast.success(`Connected: ${r.data.data.identity}`); },
    onError: e => toast.error(e.response?.data?.message || 'Connection failed'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold text-gray-900">MikroTik devices</h1><p className="text-sm text-gray-500 mt-0.5">{devices?.length||0} devices</p></div>
        <button onClick={()=>setShowAdd(true)} className="btn-primary flex items-center gap-2"><Plus size={16}/>Add device</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {devices?.map(d=>(
          <div key={d.id} className={`card p-5 cursor-pointer transition-all ${selectedDevice===d.id ? 'ring-2 ring-orbis-600' : 'hover:shadow-md'}`} onClick={()=>setSelectedDevice(selectedDevice===d.id?null:d.id)}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="font-semibold text-gray-900">{d.name}</div>
                <div className="text-xs text-gray-400 mt-0.5">{d.location||'—'}</div>
              </div>
              <span className={d.status==='ONLINE' ? 'badge-online' : 'badge-offline'}><span className={`w-1.5 h-1.5 rounded-full ${d.status==='ONLINE'?'bg-green-500':'bg-gray-400'}`}/>{d.status}</span>
            </div>
            <div className="text-xs text-gray-500 space-y-1">
              <div>{d.ip_address}:{d.port}</div>
              {d.model && <div>{d.model}</div>}
              {d.last_seen && <div>Last seen {formatDate(d.last_seen)}</div>}
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={e=>{e.stopPropagation();testMut.mutate(d.id);}} disabled={testMut.isPending} className="btn-secondary text-xs py-1.5 flex-1">Test connection</button>
            </div>
          </div>
        ))}
        {!devices?.length && <div className="col-span-3 text-sm text-gray-400 py-8 text-center">No MikroTik devices added yet</div>}
      </div>

      {selectedDevice && sessions && (
        <div className="card">
          <div className="p-4 border-b"><div className="text-sm font-medium text-gray-700">Active PPPoE sessions — {sessions.length} online</div></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gray-50"><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Username</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">IP</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Uptime</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">↓ RX</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">↑ TX</th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {sessions.map((s,i)=>(
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-800">{s.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">{s.address}</td>
                    <td className="px-4 py-3 text-gray-600">{s.uptime}</td>
                    <td className="px-4 py-3 text-gray-600">{(s.rx_bytes/1024/1024).toFixed(1)} MB</td>
                    <td className="px-4 py-3 text-gray-600">{(s.tx_bytes/1024/1024).toFixed(1)} MB</td>
                  </tr>
                ))}
                {sessions.length===0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400 text-sm">No active sessions</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && <AddDeviceModal onClose={()=>setShowAdd(false)} />}
    </div>
  );
}

function AddDeviceModal({ onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', ip_address: '', port: '8728', username: 'admin', password: '', model: '', location: '' });
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));

  const mut = useMutation({
    mutationFn: (data) => import('../services/api.js').then(m=>m.mikrotikService.create(data)),
    onSuccess: () => { qc.invalidateQueries(['mikrotik']); onClose(); toast.success('Device added'); },
    onError: e => toast.error(e.response?.data?.message||'Failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="card w-full max-w-md p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-5">Add MikroTik device</h2>
        <div className="space-y-4">
          <div><label className="label">Device name</label><input className="input" placeholder="Main Router — Westlands" value={form.name} onChange={set('name')}/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">IP address</label><input className="input" placeholder="192.168.88.1" value={form.ip_address} onChange={set('ip_address')}/></div>
            <div><label className="label">API port</label><input className="input" type="number" placeholder="8728" value={form.port} onChange={set('port')}/></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Username</label><input className="input" value={form.username} onChange={set('username')}/></div>
            <div><label className="label">Password</label><input className="input" type="password" placeholder="••••••" value={form.password} onChange={set('password')}/></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Model (optional)</label><input className="input" placeholder="RB750Gr3" value={form.model} onChange={set('model')}/></div>
            <div><label className="label">Location</label><input className="input" placeholder="Westlands" value={form.location} onChange={set('location')}/></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={()=>mut.mutate(form)} disabled={mut.isPending||!form.name||!form.ip_address} className="btn-primary flex-1">{mut.isPending?'Adding...':'Add device'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// HotspotPage.jsx
export function HotspotPage() {
  const { data: vouchers } = useQuery({ queryKey: ['vouchers'], queryFn: () => import('../services/api.js').then(m=>m.hotspotService.vouchers().then(r=>r.data.data)) });
  const unused = vouchers?.filter(v=>v.status==='UNUSED').length||0;
  const active = vouchers?.filter(v=>v.status==='ACTIVE').length||0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold text-gray-900">Hotspot</h1><p className="text-sm text-gray-500 mt-0.5">{vouchers?.length||0} vouchers total</p></div>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="card p-4 text-center"><div className="text-2xl font-semibold text-orbis-600">{unused}</div><div className="text-sm text-gray-500 mt-1">Unused</div></div>
        <div className="card p-4 text-center"><div className="text-2xl font-semibold text-green-600">{active}</div><div className="text-sm text-gray-500 mt-1">Active</div></div>
        <div className="card p-4 text-center"><div className="text-2xl font-semibold text-gray-400">{vouchers?.filter(v=>v.status==='EXPIRED').length||0}</div><div className="text-sm text-gray-500 mt-1">Expired</div></div>
      </div>
      <div className="card overflow-hidden">
        <div className="p-4 border-b"><div className="text-sm font-medium text-gray-700">Vouchers</div></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50"><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Code</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Package</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Price</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Status</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Expires</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {vouchers?.slice(0,50).map(v=>(
                <tr key={v.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono font-semibold text-orbis-600 tracking-widest">{v.code}</td>
                  <td className="px-4 py-3 text-gray-700">{v.package?.name}</td>
                  <td className="px-4 py-3">{formatKES(v.price)}</td>
                  <td className="px-4 py-3"><span className={statusBadge(v.status)}>{v.status}</span></td>
                  <td className="px-4 py-3 text-gray-500">{v.expires_at ? formatDate(v.expires_at) : '—'}</td>
                </tr>
              ))}
              {!vouchers?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400 text-sm">No vouchers generated yet</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ReportsPage.jsx
export function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, refetch, isLoading } = useQuery({
    queryKey: ['reports-revenue', from, to],
    queryFn: () => import('../services/api.js').then(m=>m.reportService.revenue({from,to}).then(r=>r.data.data)),
  });

  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-semibold text-gray-900">Reports</h1></div>
      <div className="card p-5">
        <div className="text-sm font-medium text-gray-700 mb-4">Revenue report</div>
        <div className="flex flex-wrap gap-3 mb-5">
          <div><label className="label">From</label><input className="input" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div>
          <div><label className="label">To</label><input className="input" type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>
          <div className="flex items-end"><button onClick={()=>refetch()} className="btn-primary">Generate</button></div>
        </div>
        {data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
              {data.byMethod?.map(m=>(
                <div key={m.method} className="bg-gray-50 rounded-lg p-4">
                  <div className="text-xs text-gray-500 uppercase font-medium">{m.method}</div>
                  <div className="text-xl font-semibold text-gray-900 mt-1">{formatKES(m._sum.amount)}</div>
                  <div className="text-xs text-gray-400 mt-0.5">{m._count} transactions</div>
                </div>
              ))}
            </div>
            <div className="text-sm font-semibold text-gray-900 border-t pt-4">Total: {formatKES(data.total)}</div>
          </>
        )}
      </div>
    </div>
  );
}

// SettingsPage.jsx
export function SettingsPage() {
  const qc = useQueryClient();
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: () => import('../services/api.js').then(m=>m.settingsService.get().then(r=>r.data.data)) });
  const [tab, setTab] = useState('profile');

  return (
    <div className="space-y-5 max-w-2xl">
      <div><h1 className="text-xl font-semibold text-gray-900">Settings</h1></div>
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
        {['profile','mpesa','sms','staff'].map(t=>(
          <button key={t} onClick={()=>setTab(t)} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${tab===t?'bg-white text-gray-900 shadow-sm':'text-gray-600 hover:text-gray-900'}`}>{t==='mpesa'?'M-Pesa':t==='sms'?'SMS':t.charAt(0).toUpperCase()+t.slice(1)}</button>
        ))}
      </div>

      {tab==='profile' && settings && <ProfileSettings settings={settings}/>}
      {tab==='mpesa' && <MpesaSettings/>}
      {tab==='sms' && settings && <SmsSettings settings={settings}/>}
      {tab==='staff' && <StaffSettings/>}
    </div>
  );
}

function ProfileSettings({ settings }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: settings.name||'', phone: settings.phone||'', email: settings.email||'', address: settings.address||'', primary_color: settings.primary_color||'#534AB7' });
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));
  const mut = useMutation({ mutationFn: () => import('../services/api.js').then(m=>m.settingsService.updateProfile(form)), onSuccess: () => { qc.invalidateQueries(['settings']); toast.success('Profile updated'); } });
  return (
    <div className="card p-6 space-y-4">
      <div><label className="label">Company name</label><input className="input" value={form.name} onChange={set('name')}/></div>
      <div className="grid grid-cols-2 gap-4">
        <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={set('phone')}/></div>
        <div><label className="label">Email</label><input className="input" type="email" value={form.email} onChange={set('email')}/></div>
      </div>
      <div><label className="label">Address</label><input className="input" value={form.address} onChange={set('address')}/></div>
      <div><label className="label">Brand color</label><input className="input" type="color" value={form.primary_color} onChange={set('primary_color')} style={{height:40,cursor:'pointer'}}/></div>
      <button onClick={()=>mut.mutate()} disabled={mut.isPending} className="btn-primary">{mut.isPending?'Saving...':'Save profile'}</button>
    </div>
  );
}

function MpesaSettings() {
  const [form, setForm] = useState({ mpesa_shortcode:'', mpesa_consumer_key:'', mpesa_consumer_secret:'', mpesa_passkey:'' });
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));
  const mut = useMutation({ mutationFn: () => import('../services/api.js').then(m=>m.settingsService.updateMpesa(form)), onSuccess: () => toast.success('M-Pesa settings saved') });
  return (
    <div className="card p-6 space-y-4">
      <p className="text-sm text-gray-600">Enter your Safaricom Daraja API credentials. These are encrypted and stored securely.</p>
      <div><label className="label">Paybill shortcode</label><input className="input" placeholder="174379" value={form.mpesa_shortcode} onChange={set('mpesa_shortcode')}/></div>
      <div><label className="label">Consumer key</label><input className="input" value={form.mpesa_consumer_key} onChange={set('mpesa_consumer_key')}/></div>
      <div><label className="label">Consumer secret</label><input className="input" type="password" value={form.mpesa_consumer_secret} onChange={set('mpesa_consumer_secret')}/></div>
      <div><label className="label">Passkey</label><input className="input" type="password" value={form.mpesa_passkey} onChange={set('mpesa_passkey')}/></div>
      <button onClick={()=>mut.mutate()} disabled={mut.isPending} className="btn-primary">{mut.isPending?'Saving...':'Save M-Pesa settings'}</button>
    </div>
  );
}

function SmsSettings({ settings }) {
  const [form, setForm] = useState({ at_api_key: settings.at_api_key||'', at_username: settings.at_username||'', at_sender_id: settings.at_sender_id||'ORBIS' });
  const set = k => e => setForm(f=>({...f,[k]:e.target.value}));
  const mut = useMutation({ mutationFn: () => import('../services/api.js').then(m=>m.settingsService.updateSms(form)), onSuccess: () => toast.success('SMS settings saved') });
  return (
    <div className="card p-6 space-y-4">
      <p className="text-sm text-gray-600">Africa's Talking SMS credentials for payment alerts and reminders.</p>
      <div><label className="label">API key</label><input className="input" type="password" value={form.at_api_key} onChange={set('at_api_key')}/></div>
      <div><label className="label">Username</label><input className="input" placeholder="sandbox" value={form.at_username} onChange={set('at_username')}/></div>
      <div><label className="label">Sender ID</label><input className="input" placeholder="ORBIS" value={form.at_sender_id} onChange={set('at_sender_id')}/></div>
      <button onClick={()=>mut.mutate()} disabled={mut.isPending} className="btn-primary">{mut.isPending?'Saving...':'Save SMS settings'}</button>
    </div>
  );
}

function StaffSettings() {
  const { data: staff } = useQuery({ queryKey: ['staff'], queryFn: () => import('../services/api.js').then(m=>m.settingsService.staff().then(r=>r.data.data)) });
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b"><div className="text-sm font-medium text-gray-700">Staff members ({staff?.length||0})</div></div>
      <div className="divide-y">
        {staff?.map(u=>(
          <div key={u.id} className="flex items-center justify-between px-5 py-3">
            <div>
              <div className="text-sm font-medium text-gray-800">{u.name}</div>
              <div className="text-xs text-gray-400">{u.email}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs bg-orbis-50 text-orbis-600 px-2 py-0.5 rounded-full font-medium">{u.role}</span>
              <span className={u.status==='ACTIVE'?'badge-active':'badge-offline'}>{u.status}</span>
            </div>
          </div>
        ))}
        {!staff?.length && <div className="px-5 py-8 text-center text-sm text-gray-400">No staff added yet</div>}
      </div>
    </div>
  );
}

// NotificationsPage.jsx
export function NotificationsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['notifications'], queryFn: () => import('../services/api.js').then(m=>m.notificationService.list({ limit: 50 }).then(r=>r.data.data)) });

  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-semibold text-gray-900">Notifications</h1><p className="text-sm text-gray-500 mt-0.5">SMS and email log</p></div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50"><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Subscriber</th><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Channel</th><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Message</th><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th><th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sent</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading ? [...Array(5)].map((_,i)=><tr key={i}><td colSpan={6} className="px-5 py-4"><div className="h-4 bg-gray-100 rounded animate-pulse"/></td></tr>)
                : data?.length===0 ? <tr><td colSpan={6} className="px-5 py-10 text-center text-gray-400 text-sm">No notifications sent yet</td></tr>
                : data?.map(n=>(
                  <tr key={n.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-800">{n.subscriber?.full_name||'—'}</td>
                    <td className="px-5 py-3 text-xs text-gray-600">{n.type.replace(/_/g,' ')}</td>
                    <td className="px-5 py-3"><span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">{n.channel}</span></td>
                    <td className="px-5 py-3 text-gray-600 max-w-xs truncate">{n.message}</td>
                    <td className="px-5 py-3"><span className={n.status==='SENT'?'badge-paid':n.status==='FAILED'?'badge-suspended':'badge-pending'}>{n.status}</span></td>
                    <td className="px-5 py-3 text-gray-400 text-xs">{n.sent_at ? formatDate(n.sent_at) : '—'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Re-exports so App.jsx imports work ────────────────────────────────────────
export { useState } from 'react';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { formatKES, formatDate, statusBadge } from '../lib/utils.js';
import toast from 'react-hot-toast';
