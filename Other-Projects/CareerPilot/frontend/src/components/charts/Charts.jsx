import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_COLORS } from "../../utils/constants";

function ChartEmpty({ label = "No data yet" }) {
  return (
    <div className="flex h-60 items-center justify-center text-xs text-zinc-400">
      {label}
    </div>
  );
}

const tooltipStyle = {
  backgroundColor: "rgba(24, 24, 27, 0.92)",
  border: "1px solid #3f3f46",
  borderRadius: "8px",
  color: "#f4f4f5",
  fontSize: "12px",
};

export function ApplicationsOverTimeChart({ data = [] }) {
  if (!data.length) return <ChartEmpty label="Add applications to see timeline trends" />;

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="cpAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.5} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area
            type="monotone"
            dataKey="applications"
            name="Applications"
            stroke="#4f46e5"
            strokeWidth={2}
            fill="url(#cpAreaFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ApplicationsByStatusChart({ data = [] }) {
  if (!data.length) return <ChartEmpty label="No status breakdown available yet" />;

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.5} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="value" name="Applications" radius={[6, 6, 0, 0]}>
            {data.map((entry, idx) => (
              <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ApplicationsByTypeChart({ data = [] }) {
  if (!data.length) return <ChartEmpty label="No job type distribution yet" />;

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={48}
            outerRadius={78}
            paddingAngle={3}
          >
            {data.map((entry, idx) => (
              <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyPerformanceChart({ data = [] }) {
  if (!data.length) return <ChartEmpty label="No monthly performance data yet" />;

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.5} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#71717a" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#71717a" }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="applied" name="Applied" fill="#4f46e5" radius={[4, 4, 0, 0]} />
          <Bar dataKey="interviews" name="Interviews" fill="#f59e0b" radius={[4, 4, 0, 0]} />
          <Bar dataKey="offers" name="Offers" fill="#10b981" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
