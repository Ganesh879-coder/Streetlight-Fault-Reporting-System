import React, { useState, useEffect } from 'react';
import {
  Wrench,
  UserCheck,
  Plus,
  Phone,
  X,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  RotateCcw,
  ArrowRightLeft,
  Clock,
  Eye,
} from 'lucide-react';
import {
  Technician,
  WorkOrder,
  WorkOrderChecklist,
  WorkOrderStatus,
  ComplaintPriority,
} from '@streetlight-care/shared';

interface AdminMaintenanceTabProps {
  onWorkOrderReviewed?: () => void;
}

const CHECKLIST_LABELS: Array<{ key: keyof WorkOrderChecklist; label: string }> = [
  { key: 'safetyIsolationChecked', label: 'Mains / Feeder Power Isolated & Lockout Verified' },
  { key: 'fixtureInspected', label: 'Luminaire Housing, Bracket & Gasket Inspected' },
  { key: 'wiringChecked', label: 'Internal Wiring, MCB & Weatherproofing Secured' },
  { key: 'powerSupplyTested', label: 'Supply Voltage & Load Current Verified' },
  { key: 'lampReplacedOrRepaired', label: 'LED Module / Driver / Photocell Repaired or Replaced' },
  { key: 'postRepairTestPassed', label: 'Post-Repair Load & Night Illumination Test Passed' },
];

export const AdminMaintenanceTab: React.FC<AdminMaintenanceTabProps> = ({
  onWorkOrderReviewed,
}) => {
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [woFilter, setWoFilter] = useState<string>('ALL');
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add Technician Modal State
  const [showAddTechModal, setShowAddTechModal] = useState(false);
  const [techName, setTechName] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techZone, setTechZone] = useState('Macche & Belagavi Industrial Area');
  const [techSpec, setTechSpec] = useState('ELECTRICAL_LINE');
  const [techQual, setTechQual] = useState('ITI Electrical Wireman');
  const [techSafety, setTechSafety] = useState(true);
  const [isSubmittingTech, setIsSubmittingTech] = useState(false);

  // Provision Portal Account Modal State
  const [accountModalTech, setAccountModalTech] = useState<Technician | null>(null);
  const [acctEmail, setAcctEmail] = useState('');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctIsActive, setAcctIsActive] = useState(true);
  const [isProvisioningAcct, setIsProvisioningAcct] = useState(false);

  // Repair Review Modal State
  const [reviewWorkOrder, setReviewWorkOrder] = useState<WorkOrder | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [confirmStreetlightWorking, setConfirmStreetlightWorking] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);

  // Reassign Modal State
  const [reassignWo, setReassignWo] = useState<WorkOrder | null>(null);
  const [reassignTechId, setReassignTechId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [isReassigning, setIsReassigning] = useState(false);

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
    setFeedbackBanner(null);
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
          specialization: techSpec,
          qualification: techQual,
          safetyCertified: techSafety,
          isAvailable: true,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setShowAddTechModal(false);
        setTechName('');
        setTechPhone('');
        setTechEmail('');
        setFeedbackBanner({ type: 'ok', text: `Technician ${techName} registered successfully.` });
        fetchData();
      } else {
        setFeedbackBanner({ type: 'err', text: json.message || 'Failed to register technician.' });
      }
    } catch (err) {
      console.error('Failed to create technician:', err);
      setFeedbackBanner({ type: 'err', text: 'Network error while creating technician.' });
    } finally {
      setIsSubmittingTech(false);
    }
  };

  const openAccountModal = (t: Technician) => {
    setAccountModalTech(t);
    setAcctEmail(t.email || '');
    setAcctPassword('');
    setAcctIsActive(t.accountActive !== false);
  };

  const handleProvisionAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountModalTech || !acctEmail || acctPassword.length < 8) return;
    setIsProvisioningAcct(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/v1/admin/technicians/${accountModalTech.id}/account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: acctEmail,
          password: acctPassword,
          isActive: acctIsActive,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setFeedbackBanner({
          type: 'ok',
          text: `Portal login provisioned for ${accountModalTech.fullName} (${acctEmail}).`,
        });
        setAccountModalTech(null);
        fetchData();
      } else {
        setFeedbackBanner({ type: 'err', text: json.message || 'Failed to provision account.' });
      }
    } catch {
      setFeedbackBanner({ type: 'err', text: 'Network error while provisioning technician account.' });
    } finally {
      setIsProvisioningAcct(false);
    }
  };

  const handleToggleTechnicianStatus = async (
    t: Technician,
    patch: { isAvailable?: boolean; isActive?: boolean; safetyCertified?: boolean }
  ) => {
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/v1/admin/technicians/${t.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (json.success) {
        setFeedbackBanner({ type: 'ok', text: `Updated status for ${t.fullName}.` });
        fetchData();
      } else {
        setFeedbackBanner({ type: 'err', text: json.message || 'Update failed.' });
      }
    } catch {
      setFeedbackBanner({ type: 'err', text: 'Network error updating technician status.' });
    }
  };

  const openReviewModal = async (wo: WorkOrder) => {
    setReviewWorkOrder(wo);
    setReviewRemarks('');
    setConfirmStreetlightWorking(false);
    try {
      const res = await fetch(`/api/v1/admin/work-orders/${wo.id}`, { credentials: 'include' });
      const json = await res.json();
      if (json.success && json.data.workOrder) {
        setReviewWorkOrder(json.data.workOrder);
      }
    } catch {
      // Keep list data fallback
    }
  };

  const handleSubmitReview = async (decision: 'APPROVE' | 'RETURN') => {
    if (!reviewWorkOrder) return;
    if (reviewRemarks.trim().length < 3) {
      setFeedbackBanner({ type: 'err', text: 'Please enter review remarks (at least 3 characters).' });
      return;
    }
    setIsReviewing(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/v1/admin/work-orders/${reviewWorkOrder.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          decision,
          remarks: reviewRemarks.trim(),
          confirmStreetlightWorking: decision === 'APPROVE' ? confirmStreetlightWorking : false,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setFeedbackBanner({
          type: 'ok',
          text:
            decision === 'APPROVE'
              ? `Work order ${reviewWorkOrder.workOrderCode} approved and complaint resolved.`
              : `Work order ${reviewWorkOrder.workOrderCode} returned to technician for rework.`,
        });
        setReviewWorkOrder(null);
        await fetchData();
        onWorkOrderReviewed?.();
      } else {
        setFeedbackBanner({ type: 'err', text: json.message || 'Review failed.' });
      }
    } catch {
      setFeedbackBanner({ type: 'err', text: 'Network error during repair review.' });
    } finally {
      setIsReviewing(false);
    }
  };

  const openReassignModal = (wo: WorkOrder) => {
    setReassignWo(wo);
    const other = technicians.find((t) => t.id !== wo.technicianId && t.isAvailable);
    setReassignTechId(other?.id || wo.technicianId);
    setReassignReason('');
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignWo || !reassignTechId || reassignReason.trim().length < 3) return;
    setIsReassigning(true);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/v1/admin/work-orders/${reassignWo.id}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          technicianId: reassignTechId,
          reason: reassignReason.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setFeedbackBanner({
          type: 'ok',
          text: `Work order ${reassignWo.workOrderCode} reassigned cleanly.`,
        });
        setReassignWo(null);
        fetchData();
      } else {
        setFeedbackBanner({ type: 'err', text: json.message || 'Reassignment failed.' });
      }
    } catch {
      setFeedbackBanner({ type: 'err', text: 'Network error during reassignment.' });
    } finally {
      setIsReassigning(false);
    }
  };

  const awaitingCount = workOrders.filter(
    (w) => w.status === WorkOrderStatus.AWAITING_VERIFICATION
  ).length;
  const delayedCount = workOrders.filter((w) => w.status === WorkOrderStatus.DELAYED).length;

  const filteredWorkOrders = workOrders.filter((wo) => {
    if (woFilter === 'ALL') return true;
    if (woFilter === 'ACTIVE') {
      return [
        WorkOrderStatus.ASSIGNED,
        WorkOrderStatus.ACCEPTED,
        WorkOrderStatus.IN_PROGRESS,
        WorkOrderStatus.RETURNED,
        WorkOrderStatus.DELAYED,
      ].includes(wo.status);
    }
    return wo.status === woFilter;
  });

  const getWoBadgeClass = (status: WorkOrderStatus) => {
    switch (status) {
      case WorkOrderStatus.AWAITING_VERIFICATION:
        return 'bg-amber-100 text-amber-800 border border-amber-300';
      case WorkOrderStatus.COMPLETED:
        return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
      case WorkOrderStatus.DELAYED:
      case WorkOrderStatus.RETURNED:
        return 'bg-rose-100 text-rose-800 border border-rose-300';
      case WorkOrderStatus.IN_PROGRESS:
      case WorkOrderStatus.ACCEPTED:
        return 'bg-indigo-100 text-indigo-800 border border-indigo-300';
      default:
        return 'bg-sky-100 text-sky-800 border border-sky-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Field Maintenance Operations</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Provision technician portal credentials, review before/after evidence, approve or return repairs, and manage work order assignments.
          </p>
        </div>
        <button
          id="btn-open-add-tech"
          onClick={() => setShowAddTechModal(true)}
          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <Plus size={15} /> Add Technician
        </button>
      </div>

      {feedbackBanner && (
        <div
          id="admin-maintenance-feedback"
          className={`p-3 rounded-xl text-xs font-medium flex items-center justify-between border ${
            feedbackBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button onClick={() => setFeedbackBanner(null)} className="opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {technicians.map((t) => (
            <div
              key={t.id}
              data-tech-id={t.id}
              className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-slate-900 truncate">{t.fullName}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {t.safetyCertified && (
                      <span
                        title="Safety Certified"
                        className="text-[10px] font-semibold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5"
                      >
                        <ShieldCheck size={10} /> Safe
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        t.hasPortalAccount && t.accountActive !== false
                          ? 'bg-sky-100 text-sky-700'
                          : t.hasPortalAccount
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {t.hasPortalAccount
                        ? t.accountActive !== false
                          ? 'Portal Active'
                          : 'Suspended'
                        : 'No Portal Login'}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                  <Phone size={11} /> {t.phone}
                </p>
                <p className="text-[10px] text-sky-700 font-medium mt-0.5 truncate">
                  Zone: {t.assignedZone}
                </p>
                {t.qualification && (
                  <p className="text-[10px] text-slate-500 truncate">Qual: {t.qualification}</p>
                )}
                {t.email && (
                  <p className="text-[10px] text-slate-600 font-mono mt-0.5 truncate">
                    Login: {t.email}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] text-slate-500">
                  Active Orders:{' '}
                  <strong className="text-slate-800">{t.activeWorkOrdersCount || 0}</strong>
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openAccountModal(t)}
                    className="px-2 py-1 text-[10px] font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white inline-flex items-center gap-1"
                  >
                    <KeyRound size={11} /> {t.hasPortalAccount ? 'Update Login' : 'Provision Login'}
                  </button>
                  {t.hasPortalAccount && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTechnicianStatus(t, { isActive: t.accountActive === false })
                      }
                      className={`px-2 py-1 text-[10px] font-semibold rounded-lg border ${
                        t.accountActive === false
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {t.accountActive === false ? 'Activate' : 'Suspend'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Work Orders List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Wrench size={17} className="text-sky-600" />
            Issued Maintenance Work Orders ({workOrders.length})
          </h3>

          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'ALL', label: `All (${workOrders.length})` },
              {
                key: WorkOrderStatus.AWAITING_VERIFICATION,
                label: `Review Queue (${awaitingCount})`,
              },
              { key: WorkOrderStatus.DELAYED, label: `Delayed (${delayedCount})` },
              { key: 'ACTIVE', label: 'Active Field' },
              { key: WorkOrderStatus.COMPLETED, label: 'Approved' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setWoFilter(tab.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  woFilter === tab.key
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">Work Order</th>
                <th className="py-3 px-4">Complaint</th>
                <th className="py-3 px-4">Assigned Technician</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Target / ETA</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Loading work orders...
                  </td>
                </tr>
              ) : filteredWorkOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 font-medium">
                    No maintenance work orders match this filter.
                  </td>
                </tr>
              ) : (
                filteredWorkOrders.map((wo) => (
                  <tr key={wo.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-bold text-sky-700">
                      {wo.workOrderCode}
                      {wo.delayReason && (
                        <span className="block text-[10px] font-sans font-normal text-rose-600 truncate max-w-[160px]">
                          Delay: {wo.delayReason}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-medium text-slate-800 block">{wo.reportCode}</span>
                      <span className="text-[11px] text-slate-400 truncate max-w-[160px] block">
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
                      {wo.estimatedCompletionAt
                        ? `ETA ${new Date(wo.estimatedCompletionAt).toLocaleDateString()}`
                        : wo.targetDate
                          ? new Date(wo.targetDate).toLocaleDateString()
                          : 'Immediate'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${getWoBadgeClass(
                          wo.status
                        )}`}
                      >
                        {wo.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {wo.status === WorkOrderStatus.AWAITING_VERIFICATION ? (
                          <button
                            type="button"
                            onClick={() => openReviewModal(wo)}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 size={12} /> Review Repair
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openReviewModal(wo)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> Inspect
                          </button>
                        )}
                        {wo.status !== WorkOrderStatus.COMPLETED && (
                          <button
                            type="button"
                            onClick={() => openReassignModal(wo)}
                            className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-sky-200"
                          >
                            <ArrowRightLeft size={11} /> Reassign
                          </button>
                        )}
                      </div>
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
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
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
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={techPhone}
                    onChange={(e) => setTechPhone(e.target.value)}
                    placeholder="+91 94481 00000"
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Specialization</label>
                  <input
                    type="text"
                    value={techSpec}
                    onChange={(e) => setTechSpec(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={techEmail}
                  onChange={(e) => setTechEmail(e.target.value)}
                  placeholder="technician@demo.belagavi.local"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Assigned Zone</label>
                <input
                  type="text"
                  value={techZone}
                  onChange={(e) => setTechZone(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Qualification</label>
                  <input
                    type="text"
                    value={techQual}
                    onChange={(e) => setTechQual(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none text-slate-800"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 mt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={techSafety}
                    onChange={(e) => setTechSafety(e.target.checked)}
                  />
                  HT/LT Safety Certified
                </label>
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

      {/* Provision / Update Portal Login Modal */}
      {accountModalTech && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                Technician Portal Credentials • {accountModalTech.fullName}
              </h3>
              <button
                onClick={() => setAccountModalTech(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleProvisionAccount} className="space-y-3">
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-[11px] text-sky-900">
                Admin-only action: Technicians cannot self-register. Accounts receive <code>TECHNICIAN</code> role scoped exclusively to assigned work orders.
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Portal Login Email *</label>
                <input
                  id="provision-tech-email"
                  type="email"
                  required
                  value={acctEmail}
                  onChange={(e) => setAcctEmail(e.target.value)}
                  placeholder="lineman@demo.belagavi.local"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Password (min 8 chars) *
                </label>
                <input
                  id="provision-tech-password"
                  type="password"
                  required
                  minLength={8}
                  value={acctPassword}
                  onChange={(e) => setAcctPassword(e.target.value)}
                  placeholder="Strong technician password"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acctIsActive}
                  onChange={(e) => setAcctIsActive(e.target.checked)}
                />
                Portal Access Active
              </label>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAccountModalTech(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  id="btn-submit-provision-account"
                  type="submit"
                  disabled={isProvisioningAcct}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isProvisioningAcct ? 'Saving...' : 'Save Portal Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Repair Review / Inspection Modal */}
      {reviewWorkOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Repair Verification & Work Order Detail • {reviewWorkOrder.workOrderCode}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Complaint {reviewWorkOrder.reportCode} • Pole {reviewWorkOrder.poleNumber || 'Unlinked'} • Assigned to {reviewWorkOrder.technicianName}
                </p>
              </div>
              <button onClick={() => setReviewWorkOrder(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {/* Evidence Comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50">
                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Initial Complaint</p>
                {reviewWorkOrder.initialImageUrl ? (
                  <img
                    src={reviewWorkOrder.initialImageUrl}
                    alt="Initial Complaint"
                    className="w-full h-32 object-cover rounded-lg"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-[11px] text-slate-400">
                    No initial image
                  </div>
                )}
              </div>
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50">
                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">Before Repair</p>
                {reviewWorkOrder.beforeImageUrl ? (
                  <img
                    src={reviewWorkOrder.beforeImageUrl}
                    alt="Before Repair"
                    className="w-full h-32 object-cover rounded-lg"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-[11px] text-slate-400">
                    Not uploaded
                  </div>
                )}
              </div>
              <div className="border border-slate-200 rounded-xl p-2 bg-slate-50">
                <p className="text-[10px] font-bold text-slate-500 uppercase mb-1">After Repair Proof</p>
                {reviewWorkOrder.repairImageUrl ? (
                  <img
                    src={reviewWorkOrder.repairImageUrl}
                    alt="After Repair Proof"
                    className="w-full h-32 object-cover rounded-lg"
                  />
                ) : (
                  <div className="h-32 flex items-center justify-center text-[11px] text-slate-400">
                    Pending completion
                  </div>
                )}
              </div>
            </div>

            {/* 6-Point Safety Checklist */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs font-bold text-slate-800 mb-2">6-Point Electrical Safety & Repair Checklist</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {CHECKLIST_LABELS.map((item) => {
                  const checked = Boolean(reviewWorkOrder.checklist?.[item.key]);
                  return (
                    <div
                      key={item.key}
                      className={`text-[11px] flex items-center gap-1.5 ${
                        checked ? 'text-emerald-700 font-medium' : 'text-slate-400'
                      }`}
                    >
                      <span>{checked ? '✓' : '○'}</span>
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {reviewWorkOrder.completionNotes && (
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-slate-700">
                <strong className="block text-emerald-900 mb-0.5">Technician Completion Summary:</strong>
                {reviewWorkOrder.completionNotes}
              </div>
            )}

            {reviewWorkOrder.updates && reviewWorkOrder.updates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Clock size={12} /> Field & Review Timeline
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                  {reviewWorkOrder.updates.map((u) => (
                    <div
                      key={u.id}
                      className="text-[11px] bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 flex justify-between gap-2"
                    >
                      <span>
                        <strong>{u.actionType}:</strong> {u.notes || 'Status transition'} (
                        {u.actorName || 'Staff'})
                      </span>
                      <span className="text-slate-400 shrink-0">
                        {new Date(u.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {reviewWorkOrder.status === WorkOrderStatus.AWAITING_VERIFICATION ? (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Administrator Review Remarks *
                  </label>
                  <textarea
                    id="admin-review-remarks"
                    rows={2}
                    value={reviewRemarks}
                    onChange={(e) => setReviewRemarks(e.target.value)}
                    placeholder="Verify after-repair illumination, pole safety, and resolution remarks..."
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                  />
                </div>

                {reviewWorkOrder.poleNumber && (
                  <label className="flex items-start gap-2 text-xs text-slate-700 bg-amber-50 border border-amber-200 p-2.5 rounded-xl cursor-pointer">
                    <input
                      id="confirm-streetlight-working"
                      type="checkbox"
                      checked={confirmStreetlightWorking}
                      onChange={(e) => setConfirmStreetlightWorking(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Confirm linked streetlight ({reviewWorkOrder.poleNumber}) operational (WORKING).</strong>
                      <span className="block text-[10px] text-amber-800">
                        If left unchecked—or if another active complaint remains on this pole—the pole will NOT auto-mark WORKING.
                      </span>
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    id="btn-admin-return-repair"
                    type="button"
                    disabled={isReviewing}
                    onClick={() => handleSubmitReview('RETURN')}
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCcw size={13} /> Return for Rework
                  </button>
                  <button
                    id="btn-admin-approve-repair"
                    type="button"
                    disabled={isReviewing}
                    onClick={() => handleSubmitReview('APPROVE')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 size={13} /> Approve & Resolve Complaint
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewWorkOrder(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reassign Work Order Modal */}
      {reassignWo && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                Reassign Work Order • {reassignWo.workOrderCode}
              </h3>
              <button onClick={() => setReassignWo(null)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleReassignSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">New Technician *</label>
                <select
                  value={reassignTechId}
                  onChange={(e) => setReassignTechId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                >
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.assignedZone})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reassignment Reason *</label>
                <textarea
                  rows={2}
                  required
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="e.g. Zone load balancing or lineman unavailability"
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReassignWo(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-semibold"
                >
                  {isReassigning ? 'Reassigning...' : 'Confirm Reassignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
