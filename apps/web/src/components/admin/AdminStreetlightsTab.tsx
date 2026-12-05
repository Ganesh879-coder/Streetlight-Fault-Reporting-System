import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Search,
  Plus,
  Upload,
  Edit3,
  CheckCircle2,
  Archive,
  X,
  AlertCircle,
} from 'lucide-react';
import { Streetlight } from '@streetlight-care/shared';

const CSV_TEMPLATE = `poleNumber,locality,wardNumber,latitude,longitude,poleType,lampType,addressText,landmark,coordinateSource,isVerifiedAsset
SL-BGV-901,Macche,52,15.80510,74.47820,Steel Tubular,LED 60W,Macche Cross Road,Near Ganesh Temple,FIELD_SURVEY,true
SL-BGV-902,Tilakwadi,28,15.83840,74.50120,Concrete Octagonal,LED 90W,2nd Railway Gate Road,Opp City Library,MUNICIPAL_GIS,true`;

export const AdminStreetlightsTab: React.FC = () => {
  const [streetlights, setStreetlights] = useState<Streetlight[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [localityFilter, setLocalityFilter] = useState('ALL');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add / Edit Pole Modal State
  const [showPoleModal, setShowPoleModal] = useState(false);
  const [editingPole, setEditingPole] = useState<Streetlight | null>(null);
  const [poleNumber, setPoleNumber] = useState('');
  const [locality, setLocality] = useState('Macche');
  const [wardNumber, setWardNumber] = useState('52');
  const [latitude, setLatitude] = useState('15.8050');
  const [longitude, setLongitude] = useState('74.4770');
  const [poleType, setPoleType] = useState('Steel Tubular');
  const [lampType, setLampType] = useState('LED 60W');
  const [addressText, setAddressText] = useState('');
  const [landmark, setLandmark] = useState('');
  const [coordinateSource, setCoordinateSource] = useState<string>('FIELD_SURVEY');
  const [isVerifiedAsset, setIsVerifiedAsset] = useState(false);
  const [isSavingPole, setIsSavingPole] = useState(false);

  // Bulk CSV Modal State
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(CSV_TEMPLATE);
  const [csvDefaultSource, setCsvDefaultSource] = useState<string>('MUNICIPAL_GIS');
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [csvReport, setCsvReport] = useState<{
    importedCount: number;
    skippedDuplicates: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  useEffect(() => {
    fetchStreetlights();
  }, [includeArchived]);

  const fetchStreetlights = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/v1/streetlights/admin/all?includeArchived=${includeArchived ? 'true' : 'false'}`,
        { credentials: 'include' }
      );
      const json = await res.json();
      if (json.success) {
        setStreetlights(json.data.streetlights || []);
      }
    } catch (err) {
      console.error('Failed to fetch streetlights:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingPole(null);
    setPoleNumber('');
    setLocality('Macche');
    setWardNumber('52');
    setLatitude('15.8050');
    setLongitude('74.4770');
    setPoleType('Steel Tubular');
    setLampType('LED 60W');
    setAddressText('');
    setLandmark('');
    setCoordinateSource('FIELD_SURVEY');
    setIsVerifiedAsset(false);
    setShowPoleModal(true);
  };

  const openEditModal = (pole: Streetlight) => {
    setEditingPole(pole);
    setPoleNumber(pole.poleNumber);
    setLocality(pole.locality);
    setWardNumber(pole.wardNumber ? String(pole.wardNumber) : '');
    setLatitude(String(pole.latitude));
    setLongitude(String(pole.longitude));
    setPoleType(pole.poleType || 'Steel Tubular');
    setLampType(pole.lampType || 'LED 60W');
    setAddressText(pole.addressText || '');
    setLandmark(pole.landmark || '');
    setCoordinateSource(pole.coordinateSource || 'FIELD_SURVEY');
    setIsVerifiedAsset(Boolean(pole.isVerifiedAsset));
    setShowPoleModal(true);
  };

  const handleSavePole = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPole(true);
    setBanner(null);
    try {
      const latNum = parseFloat(latitude);
      const lngNum = parseFloat(longitude);
      if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
        setBanner({ type: 'err', text: 'Latitude and longitude must be valid numbers.' });
        setIsSavingPole(false);
        return;
      }

      const wardNum = wardNumber.trim() ? parseInt(wardNumber.trim(), 10) : undefined;
      const payload: Record<string, unknown> = {
        locality,
        wardNumber: wardNum && !Number.isNaN(wardNum) && wardNum > 0 ? wardNum : undefined,
        latitude: latNum,
        longitude: lngNum,
        poleType: poleType || undefined,
        lampType: lampType || undefined,
        addressText: addressText || undefined,
        landmark: landmark || undefined,
        coordinateSource,
        isVerifiedAsset,
      };

      const url = editingPole
        ? `/api/v1/streetlights/${editingPole.id}`
        : '/api/v1/streetlights';
      const method = editingPole ? 'PATCH' : 'POST';
      if (!editingPole) {
        payload.poleNumber = poleNumber.trim().toUpperCase();
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.success) {
        setBanner({
          type: 'ok',
          text: editingPole
            ? `Updated streetlight pole ${editingPole.poleNumber}.`
            : `Added streetlight pole ${payload.poleNumber}.`,
        });
        setShowPoleModal(false);
        fetchStreetlights();
      } else {
        setBanner({ type: 'err', text: json.message || 'Failed to save streetlight pole.' });
      }
    } catch {
      setBanner({ type: 'err', text: 'Network error saving streetlight asset.' });
    } finally {
      setIsSavingPole(false);
    }
  };

  const handleArchiveToggle = async (pole: Streetlight) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/v1/streetlights/${pole.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isArchived: !pole.isArchived }),
      });
      const json = await res.json();
      if (json.success) {
        setBanner({
          type: 'ok',
          text: `${pole.poleNumber} ${!pole.isArchived ? 'archived' : 'restored'} successfully.`,
        });
        fetchStreetlights();
      } else {
        setBanner({ type: 'err', text: json.message || 'Failed to update archive state.' });
      }
    } catch {
      setBanner({ type: 'err', text: 'Network error updating archive status.' });
    }
  };

  const handleBulkCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsImportingCsv(true);
    setCsvReport(null);
    setBanner(null);
    try {
      const res = await fetch('/api/v1/streetlights/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          csvText,
          defaultCoordinateSource: csvDefaultSource,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setCsvReport(json.data);
        setBanner({
          type: 'ok',
          text: `CSV import finished: ${json.data.importedCount} imported, ${json.data.skippedDuplicates} duplicates skipped.`,
        });
        fetchStreetlights();
      } else {
        setBanner({ type: 'err', text: json.message || 'Bulk CSV import failed.' });
      }
    } catch {
      setBanner({ type: 'err', text: 'Network error during bulk CSV import.' });
    } finally {
      setIsImportingCsv(false);
    }
  };

  const localities = Array.from(new Set(streetlights.map((s) => s.locality))).sort();

  const filteredLights = streetlights.filter((s) => {
    if (localityFilter !== 'ALL' && s.locality !== localityFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.poleNumber.toLowerCase().includes(q) ||
        s.locality.toLowerCase().includes(q) ||
        (s.addressText && s.addressText.toLowerCase().includes(q)) ||
        (s.landmark && s.landmark.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <MapPin size={18} className="text-sky-600" />
              Municipal Streetlight Asset Registry ({filteredLights.length})
            </h2>
            <p className="text-xs text-slate-500">
              Manage Belagavi pole assets, coordinate provenance, verification state, and bulk CSV imports.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-open-csv-import"
              type="button"
              onClick={() => {
                setCsvReport(null);
                setShowCsvModal(true);
              }}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload size={14} /> Bulk CSV Import
            </button>
            <button
              id="btn-open-add-pole"
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus size={14} /> Add Pole
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pole ID, locality, landmark..."
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
            >
              <option value="ALL">All Localities ({streetlights.length})</option>
              {localities.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-600 font-medium cursor-pointer px-2 py-1 bg-slate-50 rounded-lg border border-slate-200">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              Include Archived
            </label>
          </div>
        </div>
      </div>

      {banner && (
        <div
          id="admin-inventory-feedback"
          className={`p-3 rounded-xl text-xs font-medium flex items-center justify-between border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Pole ID</th>
                <th className="py-3 px-4">Locality & Ward</th>
                <th className="py-3 px-4">Coordinates & Source</th>
                <th className="py-3 px-4">Hardware</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading Belagavi streetlight registry...
                  </td>
                </tr>
              ) : filteredLights.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No streetlight poles match the current filter.
                  </td>
                </tr>
              ) : (
                filteredLights.map((pole) => (
                  <tr
                    key={pole.id}
                    className={`hover:bg-slate-50/70 ${pole.isArchived ? 'opacity-60 bg-slate-50' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-sky-700 block">{pole.poleNumber}</span>
                      {pole.isArchived && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                          ARCHIVED
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-800 block">
                        {pole.locality} {pole.wardNumber ? `• ${pole.wardNumber}` : ''}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate max-w-[200px] block">
                        {pole.addressText || pole.landmark || 'Belagavi Municipal Corridor'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      <span>
                        {Number(pole.latitude).toFixed(5)}, {Number(pole.longitude).toFixed(5)}
                      </span>
                      <span className="block font-sans text-[10px] text-slate-400">
                        {pole.coordinateSource || 'SYNTHETIC_PILOT_SURVEY'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="block">{pole.lampType || 'LED Luminaire'}</span>
                      <span className="text-[10px] text-slate-400">{pole.poleType || 'Standard Pole'}</span>
                    </td>
                    <td className="py-3 px-4">
                      {pole.isVerifiedAsset ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 size={11} /> Verified Asset
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                          <AlertCircle size={11} /> Survey Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(pole)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Edit3 size={11} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle(pole)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                            pole.isArchived
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          <Archive size={11} /> {pole.isArchived ? 'Restore' : 'Archive'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Pole Modal */}
      {showPoleModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                {editingPole ? `Edit Streetlight • ${editingPole.poleNumber}` : 'Register Streetlight Pole Asset'}
              </h3>
              <button onClick={() => setShowPoleModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePole} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Pole Number *</label>
                  <input
                    id="pole-form-number"
                    type="text"
                    required
                    disabled={Boolean(editingPole)}
                    value={poleNumber}
                    onChange={(e) => setPoleNumber(e.target.value)}
                    placeholder="SL-BGV-910"
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Locality *</label>
                  <input
                    id="pole-form-locality"
                    type="text"
                    required
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Ward</label>
                  <input
                    type="text"
                    value={wardNumber}
                    onChange={(e) => setWardNumber(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Latitude *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Longitude *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Pole Type</label>
                  <input
                    type="text"
                    value={poleType}
                    onChange={(e) => setPoleType(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Lamp Type</label>
                  <input
                    type="text"
                    value={lampType}
                    onChange={(e) => setLampType(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Address / Road</label>
                <input
                  type="text"
                  value={addressText}
                  onChange={(e) => setAddressText(e.target.value)}
                  placeholder="Street / Road name"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Landmark</label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Opposite landmark"
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Coordinate Provenance</label>
                  <select
                    value={coordinateSource}
                    onChange={(e) => setCoordinateSource(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  >
                    <option value="FIELD_SURVEY">FIELD_SURVEY</option>
                    <option value="MUNICIPAL_GIS">MUNICIPAL_GIS</option>
                    <option value="RESIDENT_GEOTAG">RESIDENT_GEOTAG</option>
                    <option value="SYNTHETIC_PILOT_SURVEY">SYNTHETIC_PILOT_SURVEY</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isVerifiedAsset}
                  onChange={(e) => setIsVerifiedAsset(e.target.checked)}
                />
                Mark as Municipal Field-Verified Asset
              </label>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPoleModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  id="btn-save-pole-asset"
                  type="submit"
                  disabled={isSavingPole}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isSavingPole ? 'Saving...' : editingPole ? 'Save Changes' : 'Create Streetlight'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">Validated Bulk CSV Streetlight Import</h3>
              <button onClick={() => setShowCsvModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkCsvSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <p className="text-[11px] text-slate-500">
                  Paste CSV rows with header. Duplicate pole IDs or out-of-bounds coordinates are skipped with row errors.
                </p>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Default Coordinate Source</label>
                  <select
                    value={csvDefaultSource}
                    onChange={(e) => setCsvDefaultSource(e.target.value)}
                    className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  >
                    <option value="MUNICIPAL_GIS">MUNICIPAL_GIS</option>
                    <option value="FIELD_SURVEY">FIELD_SURVEY</option>
                    <option value="SYNTHETIC_PILOT_SURVEY">SYNTHETIC_PILOT_SURVEY</option>
                  </select>
                </div>
              </div>

              <textarea
                id="csv-bulk-textarea"
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full font-mono text-[11px] p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
              />

              {csvReport && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                  <p className="font-semibold text-slate-800">
                    Result: {csvReport.importedCount} imported, {csvReport.skippedDuplicates} duplicates skipped
                  </p>
                  {csvReport.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-[11px] text-rose-700 max-h-24 overflow-y-auto">
                      {csvReport.errors.map((err, idx) => (
                        <li key={idx}>
                          Row {err.row}: {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  id="btn-submit-csv-import"
                  type="submit"
                  disabled={isImportingCsv}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isImportingCsv ? 'Validating & Importing...' : 'Run Bulk Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
