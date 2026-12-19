import React from 'react';

interface OdooIconProps {
  iconKey: string;
  sizeClass?: string;
}

export const OdooIcon: React.FC<OdooIconProps> = ({
  iconKey,
  sizeClass = 'w-7 h-7',
}) => {
  switch (iconKey) {
    case 'discuss':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M12 14h20a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H19l-7 5v-5a6 6 0 0 1-4-5.6V20a6 6 0 0 1 4-6z" fill="#F97316" />
          <path d="M16 14h16a6 6 0 0 1 6 6v4a8 8 0 0 1-8 8H18a8 8 0 0 1-6-8v-4a6 6 0 0 1 4-6z" fill="#FB923C" opacity="0.85" />
        </svg>
      );
    case 'meeting':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="13" width="18" height="22" rx="3" fill="#0D9488" />
          <path d="M28 19l10-5v20l-10-5V19z" fill="#34D399" />
          <path d="M14 19h10v10H14z" fill="#0F766E" opacity="0.35" />
        </svg>
      );
    case 'calendar':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="9" y="10" width="30" height="28" rx="4" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.5" />
          <path d="M9 14a4 4 0 0 1 4-4h22a4 4 0 0 1 4 4v4H9v-4z" fill="#EF4444" />
          <text x="24" y="33" textAnchor="middle" fill="#D97706" fontSize="16" fontWeight="700" fontFamily="sans-serif">31</text>
        </svg>
      );
    case 'todo':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M12 34l18-18 4 4-18 18H12v-4z" fill="#1E293B" />
          <path d="M12 34h24v3H12z" fill="#0EA5E9" />
          <path d="M30 16l3-3 4 4-3 3z" fill="#38BDF8" />
        </svg>
      );
    case 'appointments':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="9" y="10" width="28" height="28" rx="4" fill="#E0F2FE" />
          <text x="22" y="31" textAnchor="middle" fill="#0284C7" fontSize="15" fontWeight="700" fontFamily="sans-serif">31</text>
          <circle cx="34" cy="33" r="6" fill="#0F766E" />
          <path d="M31.5 33l1.7 1.7 3.3-3.4" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'knowledge':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="12" width="14" height="24" rx="2" fill="#0F766E" />
          <rect x="23" y="10" width="14" height="26" rx="2" fill="#14B8A6" />
          <path d="M27 10v11l3-2 3 2V10z" fill="#F43F5E" />
        </svg>
      );
    case 'contacts':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="11" width="26" height="26" rx="4" fill="#0F766E" />
          <rect x="11" y="11" width="5" height="26" rx="2" fill="#115E59" />
          <circle cx="26" cy="21" r="4.5" fill="#F8FAFC" />
          <path d="M19 32c0-3.5 3.1-6 7-6s7 2.5 7 6" fill="#99F6E4" />
        </svg>
      );
    case 'crm':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M10 20l10-7 8 6-10 8z" fill="#0EA5E9" />
          <path d="M38 20l-10-7-8 6 10 8z" fill="#14B8A6" opacity="0.9" />
          <path d="M16 29l8 6 8-6-8-5z" fill="#714B67" />
        </svg>
      );
    case 'sales':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="24" width="7" height="13" rx="1.5" fill="#F59E0B" />
          <rect x="20.5" y="17" width="7" height="20" rx="1.5" fill="#EA580C" />
          <rect x="31" y="11" width="7" height="26" rx="1.5" fill="#9333EA" />
        </svg>
      );
    case 'overview':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="11" width="12" height="12" rx="2" fill="#0EA5E9" />
          <rect x="26" y="11" width="12" height="7" rx="2" fill="#EC4899" />
          <rect x="26" y="21" width="12" height="16" rx="2" fill="#10B981" />
          <rect x="10" y="26" width="12" height="11" rx="2" fill="#714B67" />
        </svg>
      );
    case 'subscriptions':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 11a13 13 0 1 1-11.2 6.5" stroke="#10B981" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          <path d="M11 11v8h8" stroke="#F59E0B" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'rental':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="30" cy="18" r="7" fill="#714B67" />
          <circle cx="32" cy="16" r="2.2" fill="#fff" />
          <path d="M25 23L12 36l4 2 4-4 3 2 4-4-2-3z" fill="#14B8A6" />
        </svg>
      );
    case 'pos':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M11 19h26v18a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V19z" fill="#FDE68A" />
          <path d="M9 13h30l2 7H7l2-7z" fill="#714B67" />
          <rect x="14" y="13" width="5" height="7" fill="#F59E0B" />
          <rect x="24" y="13" width="5" height="7" fill="#F59E0B" />
          <rect x="34" y="13" width="5" height="7" fill="#F59E0B" />
        </svg>
      );
    case 'ai':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 8c5 5 5 11 0 15-5-4-5-10 0-15z" fill="#714B67" />
          <text x="24" y="38" textAnchor="middle" fill="#D97706" fontSize="17" fontWeight="800" fontFamily="sans-serif">AI</text>
        </svg>
      );
    case 'kitchen':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M12 30h24a4 4 0 0 1-4 5H16a4 4 0 0 1-4-5z" fill="#F59E0B" />
          <path d="M14 26l14-8 2 3-14 8z" fill="#DC2626" />
          <circle cx="33" cy="16" r="2.5" fill="#F59E0B" />
        </svg>
      );
    case 'accounting':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="16" cy="17" r="4.5" fill="#714B67" />
          <circle cx="32" cy="31" r="4.5" fill="#14B8A6" />
          <path d="M33 14L15 34" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case 'equity':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 10v14l12 7A14 14 0 1 1 24 10z" fill="#0EA5E9" />
          <path d="M26 10a14 14 0 0 1 12 19l-12-7V10z" fill="#10B981" />
        </svg>
      );
    case 'documents_db':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="13" width="14" height="14" rx="2.5" fill="#EF4444" />
          <rect x="22" y="17" width="15" height="15" rx="2.5" fill="#F59E0B" />
          <rect x="14" y="23" width="15" height="14" rx="2.5" fill="#0EA5E9" />
        </svg>
      );
    case 'esg':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M35 24a11 11 0 1 1-4.5-8.9" stroke="#0F766E" strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <path d="M29 11l7 4-4 7" fill="#14B8A6" />
          <path d="M24 19c4 0 6 3 6 6-4 0-6-3-6-6z" fill="#10B981" />
        </svg>
      );
    case 'documents':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="15" width="16" height="21" rx="2" transform="rotate(-10 18 25)" fill="#0EA5E9" />
          <rect x="16" y="13" width="16" height="21" rx="2" fill="#F59E0B" />
          <rect x="21" y="14" width="16" height="21" rx="2" transform="rotate(8 29 24)" fill="#EF4444" />
        </svg>
      );
    case 'project':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M12 25l8 8 16-17" stroke="#0F766E" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 29l12-13" stroke="#38BDF8" strokeWidth="5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'timesheets':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="14" fill="#0F766E" />
          <path d="M24 10a14 14 0 0 1 14 14H24V10z" fill="#14B8A6" />
          <path d="M24 24l6-6" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="24" cy="24" r="2.5" fill="#fff" />
        </svg>
      );
    case 'planning':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="13" width="12" height="22" rx="2" fill="#F59E0B" />
          <rect x="26" y="13" width="12" height="22" rx="2" fill="#14B8A6" />
          <path d="M14 24l4-4v8z" fill="#fff" />
          <path d="M34 24l-4-4v8z" fill="#fff" />
        </svg>
      );
    case 'helpdesk':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="13" stroke="#0F766E" strokeWidth="6" fill="none" />
          <path d="M24 8v8M24 32v8M8 24h8M32 24h8" stroke="#F8FAFC" strokeWidth="4" />
        </svg>
      );
    case 'website':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="14" fill="#0EA5E9" />
          <path d="M10 24c4-5 10-5 14 0s10 5 14 0" fill="#0F766E" opacity="0.85" />
          <ellipse cx="24" cy="24" rx="14" ry="6" fill="none" stroke="#BAE6FD" strokeWidth="2" />
        </svg>
      );
    case 'elearning':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 12L8 20l16 8 16-8-16-8z" fill="#0D9488" />
          <path d="M14 23v8c0 3 4.5 5 10 5s10-2 10-5v-8l-10 5-10-5z" fill="#115E59" />
          <path d="M38 21v9" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'social':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 37s-12-7.5-12-16a7 7 0 0 1 12-4.8A7 7 0 0 1 36 21c0 8.5-12 16-12 16z" fill="#F97316" />
          <path d="M24 16.2A7 7 0 0 1 36 21c0 8.5-12 16-12 16V16.2z" fill="#EC4899" opacity="0.85" />
        </svg>
      );
    case 'marketing_auto':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="13" width="12" height="5" rx="2" fill="#0EA5E9" />
          <rect x="26" y="13" width="12" height="5" rx="2" fill="#EF4444" />
          <rect x="10" y="29" width="12" height="5" rx="2" fill="#714B67" />
          <rect x="26" y="29" width="12" height="5" rx="2" fill="#0F766E" />
          <path d="M22 15.5h4M16 18v11M32 18v11" stroke="#64748B" strokeWidth="2.5" />
        </svg>
      );
    case 'email_marketing':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M10 24L38 11 29 37l-8-8-11-5z" fill="#0284C7" />
          <path d="M38 11L21 29l8 8 9-26z" fill="#38BDF8" />
        </svg>
      );
    case 'sms_marketing':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="14" y="11" width="16" height="26" rx="3" fill="#14B8A6" />
          <rect x="18" y="15" width="16" height="14" rx="2" fill="#EF4444" opacity="0.9" />
        </svg>
      );
    case 'events':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M13 35L24 13l11 22" stroke="#F97316" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 27h12" stroke="#EC4899" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );
    case 'surveys':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="14" width="8" height="8" rx="1.5" fill="#0EA5E9" />
          <rect x="23" y="16" width="14" height="4" rx="1.5" fill="#714B67" />
          <circle cx="15" cy="30" r="4" fill="#14B8A6" />
          <rect x="23" y="28" width="14" height="4" rx="1.5" fill="#0284C7" />
        </svg>
      );
    case 'purchase':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="15" width="26" height="20" rx="3" fill="#0EA5E9" />
          <rect x="11" y="15" width="26" height="6" rx="2" fill="#14B8A6" />
          <rect x="15" y="25" width="10" height="3" rx="1" fill="#fff" />
        </svg>
      );
    case 'inventory':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 10l13 7.5v15L24 40 11 32.5v-15L24 10z" fill="#F59E0B" />
          <path d="M24 10l13 7.5L24 25 11 17.5 24 10z" fill="#FBBF24" />
          <path d="M24 25l13-7.5v15L24 40V25z" fill="#714B67" />
        </svg>
      );
    case 'manufacturing':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="21" width="7" height="16" fill="#10B981" />
          <rect x="20.5" y="15" width="7" height="22" fill="#F59E0B" />
          <rect x="30" y="24" width="7" height="13" fill="#0F766E" />
          <path d="M10 17l10-6 18 8" stroke="#714B67" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'shopfloor':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="14" width="28" height="20" rx="3" fill="#0EA5E9" />
          <path d="M15 28l9-10 9 10H15z" fill="#F97316" />
        </svg>
      );
    case 'quality':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="11" width="18" height="22" rx="2" fill="#0EA5E9" />
          <circle cx="28" cy="27" r="7" fill="#fff" stroke="#714B67" strokeWidth="3.5" />
          <path d="M33 32l5 5" stroke="#714B67" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'barcode':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="14" width="3" height="20" fill="#714B67" />
          <rect x="16" y="14" width="5" height="20" fill="#714B67" />
          <rect x="23" y="14" width="2" height="20" fill="#714B67" />
          <rect x="27" y="14" width="4" height="20" fill="#714B67" />
          <rect x="33" y="14" width="3" height="20" fill="#714B67" />
        </svg>
      );
    case 'maintenance':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M16 32l16-16" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" />
          <circle cx="15" cy="33" r="5.5" fill="#fff" stroke="#0284C7" strokeWidth="3" />
          <circle cx="33" cy="15" r="5.5" fill="#fff" stroke="#0EA5E9" strokeWidth="3" />
        </svg>
      );
    case 'repairs':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="19" y="10" width="10" height="28" rx="5" transform="rotate(45 24 24)" fill="#14B8A6" />
          <rect x="19" y="10" width="10" height="28" rx="5" transform="rotate(-45 24 24)" fill="#F43F5E" opacity="0.88" />
        </svg>
      );
    case 'plm':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M11 13l9 11-9 11h6l9-11-9-11h-6z" fill="#0EA5E9" />
          <path d="M21 13l9 11-9 11h6l9-11-9-11h-6z" fill="#EC4899" />
          <path d="M30 13l7 11-7 11h5l7-11-7-11h-5z" fill="#714B67" />
        </svg>
      );
    case 'sign':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M12 31c4-10 10-18 12-14 2 4-6 14-2 14 4 0 8-8 11-6 2 1 1 5 4 5" stroke="#0F766E" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 35h24" stroke="#0EA5E9" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'hr':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="17" r="5" fill="#714B67" />
          <path d="M15 33c0-4.5 4-7.5 9-7.5s9 3 9 7.5" fill="#714B67" />
          <circle cx="13" cy="21" r="3.5" fill="#0EA5E9" />
          <circle cx="35" cy="21" r="3.5" fill="#10B981" />
          <path d="M8 33c0-3 2.5-5 5.5-5" stroke="#0EA5E9" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M40 33c0-3-2.5-5-5.5-5" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'appraisal':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 10l4.3 8.8 9.7 1.4-7 6.8 1.6 9.6-8.6-4.5-8.6 4.5 1.6-9.6-7-6.8 9.7-1.4z" fill="#F59E0B" />
          <path d="M24 10v22.1l8.6 4.5-1.6-9.6 7-6.8-9.7-1.4z" fill="#EA580C" opacity="0.7" />
        </svg>
      );
    case 'attendance':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="20" cy="20" r="6" fill="#F59E0B" />
          <path d="M10 35c0-4.5 4.5-7.5 10-7.5s10 3 10 7.5" fill="#EA580C" />
          <circle cx="33" cy="27" r="6" fill="#0F766E" />
          <path d="M33 24v3.5l2.5 1.5" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'recruitment':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="23" cy="21" r="10" fill="#14B8A6" />
          <circle cx="23" cy="21" r="5" fill="#fff" />
          <circle cx="23" cy="21" r="2.2" fill="#0F766E" />
          <path d="M30 28l7 7" stroke="#0F766E" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'referrals':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="13" fill="#FDA4AF" />
          <circle cx="24" cy="24" r="8" fill="#E11D48" />
          <path d="M24 19l1.5 3.1 3.5.5-2.5 2.4.6 3.5-3.1-1.6-3.1 1.6.6-3.5-2.5-2.4 3.5-.5z" fill="#fff" />
        </svg>
      );
    case 'timeoff':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 11c-8 0-14 5-14 11h28c0-6-6-11-14-11z" fill="#F59E0B" />
          <path d="M24 11c-3 0-6 5-6 11h12c0-6-3-11-6-11z" fill="#0EA5E9" />
          <path d="M24 22v14a3 3 0 0 0 6 0" stroke="#EF4444" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'fleet':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="12" stroke="#714B67" strokeWidth="4.5" fill="none" />
          <circle cx="24" cy="24" r="3.5" fill="#EC4899" />
          <path d="M13 22h22M24 27v9" stroke="#714B67" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'payroll':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="15" width="28" height="18" rx="3" fill="#714B67" />
          <rect x="10" y="19" width="28" height="4" fill="#F43F5E" />
          <rect x="14" y="27" width="8" height="3" rx="1" fill="#FDE68A" />
        </svg>
      );
    case 'expenses':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="20" cy="17" r="5" fill="#0EA5E9" />
          <circle cx="30" cy="24" r="6" fill="#0284C7" />
          <text x="30" y="27.5" textAnchor="middle" fill="#fff" fontSize="9" fontWeight="700">$</text>
          <path d="M12 34c0-4 3.5-6.5 8-6.5s8 2.5 8 6.5" fill="#38BDF8" />
        </svg>
      );
    case 'frontdesk':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="17" cy="18" r="4" fill="#F59E0B" />
          <circle cx="31" cy="20" r="3.5" fill="#714B67" />
          <rect x="10" y="26" width="28" height="9" rx="2" fill="#D97706" />
        </svg>
      );
    case 'lunch':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="10" fill="#F59E0B" />
          <ellipse cx="24" cy="24" rx="16" ry="5" transform="rotate(-22 24 24)" fill="none" stroke="#14B8A6" strokeWidth="2.8" />
        </svg>
      );
    case 'livechat':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="18" cy="18" r="5" fill="#EC4899" />
          <path d="M10 34c0-4.5 3.6-7.5 8-7.5s8 3 8 7.5" fill="#EC4899" />
          <circle cx="30" cy="18" r="5" fill="#714B67" />
          <path d="M22 34c0-4.5 3.6-7.5 8-7.5s8 3 8 7.5" fill="#714B67" opacity="0.9" />
        </svg>
      );
    case 'data_cleaning':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M11 13h26l-10 12v10l-6-3v-7L11 13z" fill="#0284C7" />
          <path d="M15 16h18" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'approvals':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="21" cy="18" r="5.5" fill="#14B8A6" />
          <path d="M11 35c0-5 4.5-8.5 10-8.5s10 3.5 10 8.5" fill="#14B8A6" />
          <circle cx="33" cy="22" r="6" fill="#0F766E" />
          <path d="M30.5 22l1.8 1.8 3.2-3.4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="23" r="13" fill="#22C55E" />
          <path d="M13 36l3-7 6 4z" fill="#22C55E" />
          <path d="M19 18c1 4 5 8 9 9l2.5-2.5c.4-.4 1-.4 1.4 0l2.5 2.5c.4.4.4 1 0 1.4-1.5 1.5-4 1.8-6.5.8-4.5-1.8-8.3-5.6-10.1-10.1-1-2.5-.7-5 .8-6.5.4-.4 1-.4 1.4 0l2.5 2.5c.4.4.4 1 0 1.4L19 18z" fill="#fff" />
        </svg>
      );
    case 'voip':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M16 12c2 0 4 3 4 5s-2 3-2 4c1.5 3.5 4.5 6.5 8 8 1 0 2-2 4-2s5 2 5 4-2 5-5 5c-9 0-19-10-19-19 0-3 3-5 5-5z" fill="#14B8A6" />
        </svg>
      );
    case 'iot':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M11 21a18 18 0 0 1 26 0" stroke="#0EA5E9" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M16 26a11 11 0 0 1 16 0" stroke="#0284C7" strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="24" cy="33" r="3.5" fill="#0F766E" />
        </svg>
      );
    case 'marketing_cards':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="10" y="19" width="20" height="14" rx="2.5" fill="#14B8A6" />
          <rect x="18" y="13" width="20" height="14" rx="2.5" fill="#EF4444" opacity="0.9" />
        </svg>
      );
    case 'obox':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <circle cx="24" cy="24" r="11" stroke="#714B67" strokeWidth="4.5" fill="none" />
          <rect x="20" y="20" width="8" height="8" rx="1.5" fill="#F59E0B" />
        </svg>
      );
    case 'apps':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M23 11a12 12 0 0 0-12 12h12V11z" fill="#0EA5E9" />
          <path d="M25 11v12h12a12 12 0 0 0-12-12z" fill="#EF4444" />
          <path d="M11 25a12 12 0 0 0 12 12V25H11z" fill="#10B981" />
          <path d="M25 25v12a12 12 0 0 0 12-12H25z" fill="#F59E0B" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <path d="M24 10l12 7v14l-12 7-12-7V17l12-7z" fill="#714B67" />
          <path d="M24 10l12 7v7H24V10z" fill="#F97316" />
          <circle cx="24" cy="24" r="5" fill="#F8FAFC" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 48" className={sizeClass}>
          <rect x="11" y="13" width="26" height="22" rx="4" fill="#714B67" />
          <circle cx="24" cy="24" r="6" fill="#F59E0B" />
        </svg>
      );
  }
};
