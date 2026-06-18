// PackagesPage.jsx
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Wifi, Router } from 'lucide-react';
import { packageService } from '../services/api.js';
import { formatKES } from '../lib/utils.js';
import toast from 'react-hot-toast';

export function PackagesPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const { data } = useQuery({ queryKey: ['packages'], queryFn: () => packageService.list().then(r => r.data.data) });

  const deleteMut = useMutation({
    mutationFn: (id) => packageService.remove(id),
    onSuccess: () => { qc.invalidateQueries(['packages']); toast.success('Package deactivated'); },
  });

  const pppoe = data?.filter(p => p.type === 'PPPOE' && p.is_active) || [];
  const hotspot = data?.filter(p => p.type === 'HOTSPOT' && p.is_active) || [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold text-gray-900">Packages</h1><p className="text-sm text-gray-500 mt-0.5">{data?.filter(p=>p.is_active).length || 0} active packages</p></div>
        <button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-primary flex items-center gap-2"><Plus size={16}/>New package</button>
      </div>

      {['PPPoE', 'Hotspot'].map((type, ti) => {
        const pkgs = ti === 0 ? pppoe : hotspot;
        return (
          <div key={type}>
            <div className="flex items-center gap-2 mb-3">
              {ti === 0 ? <Router size={16} className="text-orbis-600" /> : <Wifi size={16} className="text-orbis-600" />}
              <h2 className="text-sm font-semibold text-gray-700">{type} packages</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pkgs.map(p => (
                <div key={p.id} className="card p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="font-semibold text-gray-900">{p.name}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{p.billing_cycle}</div>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => { setEditing(p); setShowForm(true); }} className="p-1.5 text-gray-400 hover:text-orbis-600 hover:bg-orbis-50 rounded-lg transition-colors"><Pencil size={14}/></button>
                      <button onClick={() => deleteMut.mutate(p.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={14}/></button>
                    </div>
                  </div>
                  <div className="text-2xl font-semibold text-orbis-600 mb-1">{formatKES(p.price)}</div>
                  <div className="text-sm text-gray-500">{p.speed_download}↓ / {p.speed_upload}↑ Mbps</div>
                  {p.data_limit_gb && <div className="text-xs text-gray-400 mt-1">{p.data_limit_gb}GB data cap</div>}
                </div>
              ))}
              {pkgs.length === 0 && <div className="col-span-3 text-sm text-gray-400 py-4">No {type} packages — add one</div>}
            </div>
          </div>
        );
      })}

      {showForm && <PackageFormModal editing={editing} onClose={() => setShowForm(false)} />}
    </div>
  );
}

function PackageFormModal({ editing, onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(editing || { name: '', speed_download: '', speed_upload: '', price: '', billing_cycle: 'MONTHLY', type: 'PPPOE', data_limit_gb: '' });
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const mut = useMutation({
    mutationFn: (data) => editing ? packageService.update(editing.id, data) : packageService.create(data),
    onSuccess: () => { qc.invalidateQueries(['packages']); onClose(); toast.success(editing ? 'Package updated' : 'Package created'); },
    onError: e => toast.error(e.response?.data?.message || 'Failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="card w-full max-w-md p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-5">{editing ? 'Edit package' : 'New package'}</h2>
        <div className="space-y-4">
          <div><label className="label">Package name</label><input className="input" placeholder="Home Basic 10Mbps" value={form.name} onChange={set('name')} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Download (Mbps)</label><input className="input" type="number" placeholder="10" value={form.speed_download} onChange={set('speed_download')} /></div>
            <div><label className="label">Upload (Mbps)</label><input className="input" type="number" placeholder="5" value={form.speed_upload} onChange={set('speed_upload')} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Price (KSh)</label><input className="input" type="number" placeholder="1500" value={form.price} onChange={set('price')} /></div>
            <div><label className="label">Data cap (GB)</label><input className="input" type="number" placeholder="Unlimited" value={form.data_limit_gb} onChange={set('data_limit_gb')} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Type</label><select className="input" value={form.type} onChange={set('type')}><option value="PPPOE">PPPoE</option><option value="HOTSPOT">Hotspot</option></select></div>
            <div><label className="label">Billing cycle</label><select className="input" value={form.billing_cycle} onChange={set('billing_cycle')}><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button onClick={() => mut.mutate(form)} disabled={mut.isPending} className="btn-primary flex-1">{mut.isPending ? 'Saving...' : 'Save package'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PackagesPage;
