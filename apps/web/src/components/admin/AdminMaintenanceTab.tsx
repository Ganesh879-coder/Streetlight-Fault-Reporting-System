import React, { useState, useEffect } from 'react';
import {
  Wrench,
  UserCheck,
  Plus,
  Phone,
  X,
} from 'lucide-react';
import {
  Technician,
  WorkOrder,
  ComplaintPriority,
} from '@streetlight-care/shared';

export const AdminMaintenanceTab: React.FC = () => {
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // New Technician Modal State
  const [showAddTechModal, setShowAddTechModal] = useState(false);
  const [techName, setTechName] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techZone, setTechZone] = useState('Macche & Belagavi Industrial Area');
  const [isSubmittingTech, setIsSubmittingTech] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [techRes, woRes] = await Promise.all([
        fetch('/api/v1/admin/technicians', { credentials: 'include' }),
        fetch('/api/v1/admin/work-orders', { credentials: 'include' }),
      ]);
      const techJson = await techRes.json();
      const woJson = await woRes.json();

      if (techJson.success) setTechnicians(techJson.data.technicians || []);
      if (woJson.success) setWorkOrders(woJson.data.workOrders || []);
    } catch (err) {
      console.error('Failed to load maintenance data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!techName || !techPhone) return;

    setIsSubmittingTech(true);
    try {
      const res = await fetch('/api/v1/admin/technicians', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          fullName: techName,
          phone: techPhone,
          email: techEmail || undefined,
          assignedZone: techZone,
          specialization: 'ELECTRICAL_LINE',
          isAvailable: true,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setShowAddTechModal(false);
        setTechName('');
        setTechPhone('');
        setTechEmail('');
        fetchData();
      }
    } catch (err) {
      console.error('Failed to create technician:', err);
    } finally {
      setIsSubmittingTech(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Field Maintenance Operations</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage lineman crews, work orders, repair assignments, and target deadlines.
          </p>
        </div>
        <button
          onClick={() => setShowAddTechModal(true)}
          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <Plus size={15} /> Add Technician
        </button>
      </div>

      {/* Available Lineman / Technicians Workforce */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <UserCheck size={17} className="text-sky-600" />
            Field Maintenance Roster ({technicians.length})
          </h3>
          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
            Pilot Demonstration Data
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {technicians.map((t) => (
            <div
              key={t.id}
              className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-slate-900 truncate">{t.fullName}</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active"></span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <Phone size={11} /> {t.phone}
                </p>
                <p className="text-[10px] text-sky-700 font-medium mt-1 truncate">
                  Zone: {t.assignedZone}
                </p>
              </div>
              <div className="pt-2 mt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px]">
                <span className="text-slate-400">Active Work Orders:</span>
                <span className="font-bold text-slate-700 bg-slate-200/60 px-1.5 py-0.5 rounded">
                  {t.activeWorkOrdersCount || 0}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Work Orders List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Wrench size={17} className="text-sky-600" />
            Issued Maintenance Work Orders ({workOrders.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Work Order</th>
                <th className="py-3 px-4">Complaint</th>
                <th className="py-3 px-4">Assigned Technician</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Target Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading work orders...
                  </td>
                </tr>
              ) : workOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 font-medium">
                    No active maintenance work orders. Assign technicians from the Complaints or AI Verification tab.
                  </td>
                </tr>
              ) : (
                workOrders.map((wo) => (
                  <tr key={wo.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-sky-700">
                      {wo.workOrderCode}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-medium text-slate-800 block">{wo.reportCode}</span>
                      <span className="text-[11px] text-slate-400 truncate max-w-[150px] block">
                        {wo.locality} • {wo.poleNumber || 'Unlinked'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <span className="font-semibold block">{wo.technicianName}</span>
                      <span className="text-[11px] text-slate-500">{wo.technicianPhone}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                          wo.priority === ComplaintPriority.CRITICAL
                            ? 'bg-rose-100 text-rose-800'
                            : wo.priority === ComplaintPriority.HIGH
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {wo.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      {wo.targetDate ? new Date(wo.targetDate).toLocaleDateString() : 'Immediate'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 text-sky-800 uppercase">
                        {wo.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                      {new Date(wo.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Technician Modal */}
      {showAddTechModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">Register Maintenance Technician (Demo)</h3>
              <button
                onClick={() => setShowAddTechModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTechnician} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={techName}
                  onChange={(e) => setTechName(e.target.value)}
                  placeholder="e.g. Ramesh Patil (Wireman)"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={techPhone}
                  onChange={(e) => setTechPhone(e.target.value)}
                  placeholder="+91 94481 00000"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={techEmail}
                  onChange={(e) => setTechEmail(e.target.value)}
                  placeholder="technician@demo.belagavi.local"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Assigned Zone</label>
                <input
                  type="text"
                  value={techZone}
                  onChange={(e) => setTechZone(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTechModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTech}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold shadow-xs"
                >
                  {isSubmittingTech ? 'Registering...' : 'Register Technician'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
