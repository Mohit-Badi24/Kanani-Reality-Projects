import { Construction } from 'lucide-react';

export default function PlaceholderView({ title, description, badge, features = [] }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
            {badge && (
              <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                {badge}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400 mt-1">{description}</p>
        </div>
      </div>

      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center mx-auto text-blue-400 mb-4">
          <Construction className="w-6 h-6 animate-pulse" />
        </div>

        <h2 className="text-lg font-semibold text-white">Module Under Staged Construction</h2>
        <p className="text-xs text-slate-400 mt-1.5 max-w-md mx-auto">
          This module is part of the planned StockFlow implementation roadmap. The core data models, REST endpoints, and schemas are already designed in the architecture specification.
        </p>

        {features.length > 0 && (
          <div className="mt-6 pt-6 border-t border-slate-800 text-left">
            <p className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-3">
              Planned Capabilities:
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-400">
              {features.map((feat, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
