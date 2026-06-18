// SubscriberDetailPage.jsx
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserX, UserCheck, MessageSquare, Smartphone, FileText } from 'lucide-react';
import { subscriberService, paymentService } from '../services/api.js';
import { formatKES, formatDate, formatDateTime, statusBadge } from '../lib/utils.js';
import toast from 'react-hot-toast';

export function SubscriberDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [smsMsg, setSmsMsg] = useState('');
  const [showSms, setShowSms] = useState(false);
  const [stkAmount, setStkAmount] = useState('');
  const [showStk, setShowStk] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['subscriber', id],
    queryFn: () => subscriberService.get(id).then(r => r.data.data),
  });

  const suspendMut = useMutation({ mutationFn: () => subscriberService.suspend(id), onSuccess: () => { qc.invalidateQueries(['subscriber', id]); toast.success('Suspended'); } });
  const reactivateMut = useMutation({ mutationFn: () => subscriberService.reactivate(id), onSuccess: () => { qc.invalidateQueries(['subscriber', id]); toast.success('Reactivated'); } });
  const smsMut = useMutation({ mutationFn: () => subscriberService.sendSms(id, smsMsg), onSuccess: () => { setShowSms(false); setSmsMsg(''); toast.success('SMS sent'); } });
  const stkMut = useMutation({ mutationFn: () => paymentService.stkPush({ subscriberId: id, amount: parseFloat(stkAmount) }), onSuccess: () => { setShowStk(false); setStkAmount(''); toast.success('STK Push sent to phone'); } });

  if (isLoading) return <div className="animate-pulse space-y-4"><div className="h-8 w-48 bg-gray-200 rounded" /><div className="h-48 bg-gray-200 rounded-xl" /></div>;

  const s = data;
  const activePackage = s?.packages?.find(p => p.status === 'ACTIVE');

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center gap-3">
        <Link to="/subscribers" className="text-gray-400 hover:text-gray-700"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{s?.full_name}</h1>
          <p className="text-sm text-gray-500">{s?.phone} {s?.email ? `· ${s.email}` : ''}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className={statusBadge(s?.status)}>{s?.status}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {s?.status === 'ACTIVE' && <button onClick={() => suspendMut.mutate()} disabled={suspendMut.isPending} className="btn-danger flex items-center gap-2"><UserX size={14}/>Suspend</button>}
        {s?.status === 'SUSPENDED' && <button onClick={() => reactivateMut.mutate()} disabled={reactivateMut.isPending} className="btn-secondary flex items-center gap-2"><UserCheck size={14}/>Reactivate</button>}
        <button onClick={() => setShowSms(true)} className="btn-secondary flex items-center gap-2"><MessageSquare size={14}/>Send SMS</button>
        <button onClick={() => setShowStk(true)} className="btn-secondary flex items-center gap-2"><Smartphone size={14}/>M-Pesa STK Push</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Profile */}
        <div className="card p-5 space-y-3">
          <div className="text-sm font-medium text-gray-700 border-b pb-2">Account details</div>
          <Row label="PPPoE Username" value={s?.pppoe_username || '—'} />
          <Row label="Static IP" value={s?.static_ip || '—'} />
          <Row label="ID Number" value={s?.id_number || '—'} />
          <Row label="Balance" value={<span className="font-semibold text-orbis-600">{formatKES(s?.balance)}</span>} />
          <Row label="Joined" value={formatDate(s?.created_at)} />
        </div>

        {/* Package */}
        <div className="card p-5 space-y-3">
          <div className="text-sm font-medium text-gray-700 border-b pb-2">Current package</div>
          {activePackage ? (
            <>
              <Row label="Package" value={activePackage.package?.name} />
              <Row label="Speed" value={`${activePackage.package?.speed_download}↓ / ${activePackage.package?.speed_upload}↑ Mbps`} />
              <Row label="Price" value={formatKES(activePackage.package?.price)} />
              <Row label="Expires" value={formatDate(activePackage.end_date)} />
              <Row label="Type" value={activePackage.package?.type} />
            </>
          ) : <p className="text-sm text-gray-400">No active package</p>}
        </div>

        {/* Quick stats */}
        <div className="card p-5 space-y-3">
          <div className="text-sm font-medium text-gray-700 border-b pb-2">Billing summary</div>
          <Row label="Total invoices" value={s?.invoices?.length || 0} />
          <Row label="Paid invoices" value={s?.invoices?.filter(i => i.status === 'PAID').length || 0} />
          <Row label="Overdue invoices" value={s?.invoices?.filter(i => i.status === 'OVERDUE').length || 0} />
          <Row label="Total paid" value={formatKES(s?.payments?.filter(p => p.status === 'COMPLETED').reduce((a, p) => a + p.amount, 0))} />
        </div>
      </div>

      {/* Invoices */}
      <div className="card">
        <div className="p-4 border-b flex items-center gap-2"><FileText size={16} className="text-gray-400" /><span className="text-sm font-medium text-gray-700">Invoice history</span></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50"><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Invoice</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Amount</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Due</th><th className="px-4 py-2.5 text-left text-xs font-medium text-gray-500 uppercase">Status</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {s?.invoices?.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400 text-sm">No invoices yet</td></tr>}
              {s?.invoices?.map(inv => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-700">{inv.invoice_number}</td>
                  <td className="px-4 py-3 font-medium">{formatKES(inv.amount)}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(inv.due_date)}</td>
                  <td className="px-4 py-3"><span className={statusBadge(inv.status)}>{inv.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SMS Modal */}
      {showSms && (
        <Modal title="Send SMS" onClose={() => setShowSms(false)}>
          <div className="space-y-4">
            <div><label className="label">Message</label><textarea className="input h-28 resize-none" placeholder="Type your message..." value={smsMsg} onChange={e => setSmsMsg(e.target.value)} /></div>
            <div className="text-xs text-gray-400">{smsMsg.length}/160 characters</div>
            <div className="flex gap-3"><button onClick={() => setShowSms(false)} className="btn-ghost flex-1">Cancel</button><button onClick={() => smsMut.mutate()} disabled={smsMut.isPending || !smsMsg.trim()} className="btn-primary flex-1">{smsMut.isPending ? 'Sending...' : 'Send SMS'}</button></div>
          </div>
        </Modal>
      )}

      {/* STK Push Modal */}
      {showStk && (
        <Modal title="M-Pesa STK Push" onClose={() => setShowStk(false)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">A payment prompt will be sent to <strong>{s?.phone}</strong></p>
            <div><label className="label">Amount (KSh)</label><input className="input" type="number" placeholder="e.g. 1500" value={stkAmount} onChange={e => setStkAmount(e.target.value)} /></div>
            <div className="flex gap-3"><button onClick={() => setShowStk(false)} className="btn-ghost flex-1">Cancel</button><button onClick={() => stkMut.mutate()} disabled={stkMut.isPending || !stkAmount} className="btn-primary flex-1">{stkMut.isPending ? 'Sending...' : 'Send STK Push'}</button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between items-center text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 font-medium text-right">{value}</span>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
      <div className="card w-full max-w-md p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export default SubscriberDetailPage;
