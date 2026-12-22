import React from 'react';

export function ServiceIcon({ name, className = 'w-7 h-7' }) {
  const icons = {
    'globe-shield': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="15" cy="16" r="10" stroke="currentColor" strokeWidth="1.8" className="text-cyan-400" />
        <ellipse cx="15" cy="16" rx="4.5" ry="10" stroke="currentColor" strokeWidth="1.5" className="text-blue-400" />
        <path d="M5.5 16H24.5" stroke="currentColor" strokeWidth="1.5" className="text-blue-400" />
        <path
          d="M23 15L28 17.2V21.5C28 25.1 25.8 28 23 29C20.2 28 18 25.1 18 21.5V17.2L23 15Z"
          fill="#071126"
          stroke="#22D3EE"
          strokeWidth="1.8"
        />
      </svg>
    ),
    'cpu-shield': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="8" y="8" width="16" height="16" rx="4" stroke="#3B82F6" strokeWidth="1.8" />
        <rect x="12" y="12" width="8" height="8" rx="2" fill="#22D3EE" fillOpacity="0.22" stroke="#22D3EE" strokeWidth="1.6" />
        <path d="M12 4V8M20 4V8M12 24V28M20 24V28M4 12H8M4 20H8M24 12H28M24 20H28" stroke="#60A5FA" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    'terminal-shield': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="4" y="6" width="24" height="20" rx="4" stroke="#60A5FA" strokeWidth="1.8" />
        <path d="M9 13L13 16.5L9 20" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 20H22" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
    'network-nodes': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="16" cy="7" r="3" stroke="#22D3EE" strokeWidth="1.8" />
        <circle cx="7" cy="24" r="3" stroke="#3B82F6" strokeWidth="1.8" />
        <circle cx="25" cy="24" r="3" stroke="#3B82F6" strokeWidth="1.8" />
        <circle cx="16" cy="17" r="2.5" fill="#22D3EE" />
        <path d="M16 10V14.5M14 18.5L9 22M18 18.5L23 22" stroke="#60A5FA" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    'router-wave': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="5" y="18" width="22" height="8" rx="3" stroke="#3B82F6" strokeWidth="1.8" />
        <circle cx="10" cy="22" r="1.3" fill="#22D3EE" />
        <circle cx="14.5" cy="22" r="1.3" fill="#60A5FA" />
        <path d="M10 14C13.3 10.7 18.7 10.7 22 14" stroke="#22D3EE" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M7 10.5C12 5.5 20 5.5 25 10.5" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    'fingerprint-search': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="14" cy="14" r="8" stroke="#22D3EE" strokeWidth="1.8" />
        <path d="M11 14C11 12.3 12.3 11 14 11C15.7 11 17 12.3 17 14V16.5" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M20 20L27 27" stroke="#3B82F6" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
    'key-lock': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="7" y="14" width="18" height="13" rx="3.5" stroke="#22D3EE" strokeWidth="1.8" />
        <path d="M11 14V10.5C11 7.7 13.2 5.5 16 5.5C18.8 5.5 21 7.7 21 10.5V14" stroke="#60A5FA" strokeWidth="1.8" />
        <circle cx="16" cy="20.5" r="2" fill="#22D3EE" />
      </svg>
    ),
    'radar-pulse': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="16" cy="16" r="10.5" stroke="#3B82F6" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="6" stroke="#22D3EE" strokeWidth="1.5" strokeDasharray="3 2" />
        <path d="M16 16L23.5 9.5" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2" fill="#22D3EE" />
      </svg>
    ),
    'device-link': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="4.5" y="7" width="12.5" height="17" rx="2.5" stroke="#38BDF8" strokeWidth="1.8" />
        <path d="M9 21H12.5" stroke="#22D3EE" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M19.5 14.5H22C24.2 14.5 26 12.7 26 10.5C26 8.3 24.2 6.5 22 6.5H19.5"
          stroke="#22D3EE"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M20.5 24.5H23C25.2 24.5 27 22.7 27 20.5C27 18.3 25.2 16.5 23 16.5H20.5"
          stroke="#60A5FA"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path d="M15 15.5H21.5" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
    'usb-shield': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <rect x="4.5" y="5.5" width="13" height="21" rx="3" stroke="#38BDF8" strokeWidth="1.8" />
        <path d="M9.5 8.5H12.5" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="11" cy="23" r="1.2" fill="#22D3EE" />
        <path d="M11 12.5V18.5" stroke="#22D3EE" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M11 15L8.5 13.5M11 16.5L13.5 15" stroke="#60A5FA" strokeWidth="1.5" strokeLinecap="round" />
        <path
          d="M23 13L28.5 15.2V19.6C28.5 23.3 26.2 26.2 23 27.4C19.8 26.2 17.5 23.3 17.5 19.6V15.2L23 13Z"
          fill="#071126"
          stroke="#22D3EE"
          strokeWidth="1.8"
        />
        <path d="M20.8 20.1L22.3 21.6L25.4 18.4" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    'iraq-map-shield': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="16" cy="16" r="11" stroke="#A855F7" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="6.5" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="3 2" />
        <path
          d="M13 10.5L18.5 11.2L21.5 15.8L19.2 21.2L14 21.8L10.8 17.5L13 10.5Z"
          fill="#4C1D95"
          fillOpacity="0.65"
          stroke="#FBBF24"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="16.2" cy="16.2" r="2" fill="#EF4444" />
      </svg>
    ),
    'osint-radar': (
      <svg viewBox="0 0 32 32" fill="none" className={className}>
        <circle cx="16" cy="16" r="11" stroke="#22D3EE" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="6.5" stroke="#A855F7" strokeWidth="1.4" strokeDasharray="3 2" />
        <circle cx="16" cy="16" r="2.2" fill="#FBBF24" />
        <path d="M16 5V9M16 23V27M5 16H9M23 16H27" stroke="#67E8F9" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M16 16L22.5 9.5" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    )
  };

  return icons[name] || icons['globe-shield'];
}
