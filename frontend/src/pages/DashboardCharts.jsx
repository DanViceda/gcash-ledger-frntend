import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money } from '../utils/format'

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } }
const colors = { CASH_IN: '#477AB4', CASH_OUT: '#73A399', LOAD: '#9990B5' }
const shortDate = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const compact = new Intl.NumberFormat('en-PH', { notation: 'compact' })

export function EarningsChart({ periods }) {
  const rows = periods.map(row => ({ ...row, pesos: Number(row.earningsCentavos) / 100 }))
  return <div className="dash-plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{ top: 12, right: 20, bottom: 0, left: 0 }}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
    <XAxis {...axis} dataKey="periodStart" tickFormatter={day => shortDate.format(new Date(day))} tickMargin={10}/>
    <YAxis {...axis} width={52} domain={[0, max => max || 1]} tickFormatter={n => '₱' + compact.format(n)}/>
    <Tooltip formatter={(_, __, item) => [money(item.payload.earningsCentavos), 'Earnings']}/>
    <Area dataKey="pesos" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.08} isAnimationActive={false}
      dot={({ cx, cy, index }) => <circle key={index} cx={cx} cy={cy} r={index === rows.length - 1 ? 5 : 3} stroke="var(--accent)" strokeWidth={2} fill={index === rows.length - 1 ? 'var(--accent)' : 'white'}/>}/>
  </AreaChart></ResponsiveContainer></div>
}

export function TypeChart({ rows }) {
  return <div className="dash-plot"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows.map(row => ({ ...row, fill: colors[row.type] }))} margin={{ top: 24, right: 10, bottom: 0, left: 0 }}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
    <XAxis {...axis} dataKey="name" tickMargin={10}/>
    <YAxis {...axis} width={36} allowDecimals={false} domain={[0, max => max || 1]}/>
    <Tooltip formatter={n => [n, 'Transactions']}/>
    <Bar dataKey="count" maxBarSize={52} radius={[4,4,0,0]} isAnimationActive={false}><LabelList dataKey="count" position="top" fontSize={12}/></Bar>
  </BarChart></ResponsiveContainer></div>
}

