import React from 'react';
import {
  Compass,
  Search,
} from 'lucide-react';
import { Streetlight, StreetlightStatus, STREETLIGHT_STATUS_META } from '@streetlight-care/shared';

export const AdminStreetlightsTab: React.FC = () => {
  const [streetlights, setStreetlights] = React.useState<Streetlight[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [localityFilter, setLocalityFilter] = React.useState('');

  React.useEffect(() => {
    fetchStreetlights();
  }, [localityFilter]);

  const fetchStreetlights = async () => {
    setIsLoading(true);
    try {
      const url = localityFilter ? `/api/v1/streetlights?locality=${encodeURIComponent(localityFilter)}` : '/api/v1/streetlights';
      const res = await fetch(url);
      const json = await res.json();
      if (json.success) {
        setStreetlights(json.data.streetlights || []);
      }
    } catch (err) {
      console.error('Failed to load streetlights:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const filtered = streetlights.filter((sl) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      sl.poleNumber.toLowerCase().includes(term) ||
      sl.locality.toLowerCase().includes(term) ||
      (sl.addressText && sl.addressText.toLowerCase().includes(term))
    );
  });

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Compass size={18} className="text-sky-600" />
            Streetlight Physical Asset Inventory
            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-normal">
              Pilot Survey (19 Poles)
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Synthetic pilot demonstration records for Belagavi City (unverified physical inventory awaiting formal municipal tagging).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-56">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pole number, street..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus:bg-white focus:outline-none font-medium text-slate-700"
          >
            <option value="">All Municipal Localities</option>
            <option value="Macche">Macche (Ward 52)</option>
            <option value="Tilakwadi">Tilakwadi (Ward 38)</option>
            <option value="Shahapur">Shahapur (Ward 44)</option>
            <option value="Belagavi Camp / Fort">Camp / Fort (Ward 15)</option>
            <option value="Vadgaon">Vadgaon (Ward 47)</option>
            <option value="Khasbag">Khasbag (Ward 49)</option>
          </select>
        </div>
      </div>

      {/* Asset Inventory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Pole ID</th>
                <th className="py-3 px-4">Locality / Ward</th>
                <th className="py-3 px-4">GPS Coordinates</th>
                <th className="py-3 px-4">Luminaire Spec</th>
                <th className="py-3 px-4">Operational State</th>
                <th className="py-3 px-4">Associated Complaint</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading streetlight assets...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-medium">
                    No physical streetlight assets found.
                  </td>
                </tr>
              ) : (
                filtered.map((sl) => {
                  const meta = STREETLIGHT_STATUS_META[sl.status as StreetlightStatus] || {
                    label: sl.status,
                    badgeBg: 'rgba(100, 116, 139, 0.15)',
                    badgeText: '#64748b',
                  };
                  return (
                    <tr key={sl.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {sl.poleNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <span className="font-semibold block">{sl.locality}</span>
                        <span className="text-[11px] text-slate-400">
                          {sl.wardNumber ? `Ward ${sl.wardNumber}` : 'General Ward'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                        {sl.latitude.toFixed(6)}, {sl.longitude.toFixed(6)}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <span className="font-medium block">{sl.lampType}</span>
                        <span className="text-[10px] text-slate-400">{sl.poleType}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase"
                          style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {sl.activeReportCode || sl.activeReportId ? (
                          <span className="font-mono text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">
                            {sl.activeReportCode || (sl.activeReportId ? `${sl.activeReportId.substring(0, 8)}...` : '')}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">None</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
