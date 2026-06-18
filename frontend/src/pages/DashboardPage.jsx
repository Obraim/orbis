import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Users, TrendingUp, AlertTriangle, Server, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { dashboardService } from '../services/api.js';
import { formatKES, formatDate, timeAgo } from '../lib/utils.js';

function KpiCard({ label, value, sub, icon: Icon, trend, color = 'purple' }) {
  const colors = {
    purple: 'bg-orbis-50 text-orbis-600',
    gold: 'bg-gold-50 text-gold-600',
    red: 'bg-red-50 text-red-600',
    green: 'bg-green-50 text-green-600',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${colors[color]}`}>
          <Icon size={18} />
        </div>
        {trend !== undefined && (
          <span className={`text-xs font-medium flex items-center gap-0.5 ${trend >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            {trend >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {Math.abs(trend)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-semibold text-gray-900">{value}</div>
      <div className="text-sm text-gray-500 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-gray-400 mt-1">{sub}</div>}
    </div>
  );
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardService.get().then((r) => r.data.data),
    refetchInterval: 60_000,
  });

  if (isLoading) return <DashboardSkeleton />;
  const { kpis, charts, recentPayments, devices, expiringToday, overdueInvoices } = data || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-0.5">Overview of your ISP operations</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Revenue this month" value={formatKES(kpis?.revenueThisMonth)} trend={kpis?.revenueChange} icon={TrendingUp} color="gold" />
        <KpiCard label="Active subscribers" value={kpis?.activeSubscribers?.toLocaleString()} sub={`${kpis?.suspendedSubscribers} suspended`} icon={Users} color="purple" />
        <KpiCard label="Overdue invoices" value={kpis?.overdueCount} sub={formatKES(kpis?.overdueTotal) + ' owed'} icon={AlertTriangle} color="red" />
        <KpiCard label="Devices online" value={`${kpis?.devicesOnline}/${kpis?.devicesTotal}`} icon={Server} color="green" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <div className="text-sm font-medium text-gray-700 mb-4">Revenue — last 6 months</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={charts?.revenueTrend} barSize={28}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v) => formatKES(v)} labelStyle={{ fontSize: 12 }} contentStyle={{ borderRadius: 8, border: '1px solid #e4e2f4', fontSize: 12 }} />
              <Bar dataKey="revenue" fill="#534AB7" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <div className="text-sm font-medium text-gray-700 mb-4">New subscribers — last 6 months</div>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={charts?.subscriberGrowth}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0eef8" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <Tooltip labelStyle={{ fontSize: 12 }} contentStyle={{ borderRadius: 8, border: '1px solid #e4e2f4', fontSize: 12 }} />
              <Line dataKey="subscribers" stroke="#EF9F27" strokeWidth={2.5} dot={{ fill: '#EF9F27', r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent payments */}
        <div className="card lg:col-span-2">
          <div className="p-5 border-b border-gray-100">
            <div className="text-sm font-medium text-gray-700">Recent payments</div>
          </div>
          <div className="divide-y divide-gray-50">
            {recentPayments?.slice(0, 8).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="text-sm font-medium text-gray-800">{p.subscriber?.full_name}</div>
                  <div className="text-xs text-gray-400">{p.method} · {p.mpesa_receipt || p.reference || '—'}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-semibold text-gray-900">{formatKES(p.amount)}</div>
                  <div className="text-xs text-gray-400">{timeAgo(p.paid_at || p.created_at)}</div>
                </div>
              </div>
            ))}
            {!recentPayments?.length && <div className="px-5 py-8 text-center text-sm text-gray-400">No payments yet</div>}
          </div>
        </div>

        {/* Devices + expiring */}
        <div className="space-y-4">
          <div className="card">
            <div className="p-4 border-b border-gray-100">
              <div className="text-sm font-medium text-gray-700">MikroTik devices</div>
            </div>
            <div className="divide-y divide-gray-50">
              {devices?.map((d) => (
                <div key={d.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-medium text-gray-800">{d.name}</div>
                    <div className="text-xs text-gray-400">{d.location || '—'}</div>
                  </div>
                  <span className={d.status === 'ONLINE' ? 'badge-online' : 'badge-offline'}>
                    <span className={`w-1.5 h-1.5 rounded-full ${d.status === 'ONLINE' ? 'bg-green-500' : 'bg-gray-400'}`} />
                    {d.status}
                  </span>
                </div>
              ))}
              {!devices?.length && <div className="px-4 py-6 text-center text-sm text-gray-400">No devices added</div>}
            </div>
          </div>

          {expiringToday?.length > 0 && (
            <div className="card">
              <div className="p-4 border-b border-gray-100">
                <div className="text-sm font-medium text-orange-600">⚠ Expiring today ({expiringToday.length})</div>
              </div>
              <div className="divide-y divide-gray-50">
                {expiringToday.slice(0, 4).map((sp) => (
                  <div key={sp.id} className="px-4 py-3">
                    <div className="text-sm font-medium text-gray-800">{sp.subscriber?.full_name}</div>
                    <div className="text-xs text-gray-400">{sp.package?.name} — {formatKES(sp.package?.price)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-7 w-40 bg-gray-200 rounded" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <div key={i} className="h-28 bg-gray-200 rounded-xl" />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-56 bg-gray-200 rounded-xl" />
        <div className="h-56 bg-gray-200 rounded-xl" />
      </div>
    </div>
  );
}
