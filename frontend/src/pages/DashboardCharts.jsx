import { Area, AreaChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money } from '../utils/format'

const tooltipStyle = { fontSize: 12, borderRadius: 8, borderColor: 'var(--border)' }
const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } }
const colors = { CASH_IN: 'var(--cash-in)', CASH_OUT: 'var(--cash-out)', LOAD: 'var(--load)' }
const shortDate = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const compact = new Intl.NumberFormat('en-PH', { notation: 'compact' })

export function EarningsChart({ periods }) {
  const rows = periods.map(row => ({ ...row, pesos: Number(row.earningsCentavos) / 100 }))
  return <div className="dash-plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{ top: 12, right: 20, bottom: 0, left: 0 }}>
    <defs>
      <linearGradient id="dashboard-earnings" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#4285ef" stopOpacity={0.24}/>
        <stop offset="100%" stopColor="#4285ef" stopOpacity={0.02}/>
      </linearGradient>
    </defs>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
    <XAxis {...axis} dataKey="periodStart" tickFormatter={day => shortDate.format(new Date(day))} tickMargin={10}/>
    <YAxis {...axis} width={52} domain={[0, max => max || 1]} tickFormatter={n => '₱' + compact.format(n)}/>
    <Tooltip contentStyle={tooltipStyle} labelFormatter={day => shortDate.format(new Date(day))} formatter={(_, __, item) => [money(item.payload.earningsCentavos), 'Earnings']}/>
    <Area type="monotone" dataKey="pesos" stroke="var(--accent)" strokeWidth={2} fill="url(#dashboard-earnings)" fillOpacity={1} isAnimationActive={false}
      dot={false} activeDot={{ r: 4 }}/>
  </AreaChart></ResponsiveContainer></div>
}

export function TypeChart({ rows, total }) {
  return <div className="dash-distribution">
    <div className="dash-ring">
      {total > 0 && <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows.map(row => ({ ...row, fill: colors[row.type] }))} dataKey="count" nameKey="name"
            innerRadius="76%" outerRadius="99%" startAngle={90} endAngle={-270} isAnimationActive={false} strokeWidth={2}/>
          <Tooltip contentStyle={tooltipStyle}/>
        </PieChart>
      </ResponsiveContainer>}
      <div className="ring-total"><strong>{total}</strong>Total</div>
    </div>
    <ul>{rows.map(row => <li key={row.type}>
      <i style={{ background: colors[row.type] }}/>{row.name}<strong>{row.count}</strong>
    </li>)}</ul>
  </div>
}

