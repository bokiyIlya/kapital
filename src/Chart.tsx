import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { money } from "./model";
export default function Chart({
  points,
  keys = ["Капитал"],
}: {
  points: Record<string, string | number>[];
  keys?: string[];
}) {
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={points}
          margin={{ left: 0, right: 12, top: 10, bottom: 0 }}
        >
          <defs>
            <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#58d79f" stopOpacity={0.33} />
              <stop offset="100%" stopColor="#58d79f" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--line)"
            strokeDasharray="3 5"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#85968f", fontSize: 11 }}
            minTickGap={25}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={53}
            tick={{ fill: "#85968f", fontSize: 11 }}
            tickFormatter={(n) => Math.round(n / 100000) + " тыс."}
          />
          <Tooltip
            formatter={(v) => money(Number(v))}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--line)",
              borderRadius: 10,
            }}
          />
          {keys.map((k, i) => (
            <Area
              key={k}
              dataKey={k}
              type="linear"
              stroke={["#61dfa4", "#89adef", "#f2bd71", "#d792db"][i % 4]}
              strokeWidth={2.5}
              fill={i ? "transparent" : "url(#fill)"}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
