import React from 'react';
import { ReportStatus, REPORT_STATUS_LABELS } from '@streetlight-care/shared';

interface StatusBadgeProps {
  status: ReportStatus;
  isResidentView?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, isResidentView = false }) => {
  const meta = REPORT_STATUS_LABELS[status] || {
    label: status,
    residentLabel: status,
    color: '#64748b',
    bgColor: '#f1f5f9',
    description: '',
  };

  const text = isResidentView ? meta.residentLabel : meta.label;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 10px',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 600,
        color: meta.color,
        backgroundColor: meta.bgColor,
        border: `1px solid ${meta.color}40`,
      }}
      title={meta.description}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: meta.color,
        }}
      />
      {text}
    </span>
  );
};
