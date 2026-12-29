import { Infinity as InfinityIcon, Network } from 'lucide-react';

export function StudyOSLogo({ size = 29 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g fill="#f15a25">
        <path d="M1 8 17 1l14 6-16 7.1Z" />
        <path d="M1 11.5 15 17l16-7v5.5l-16 7L1 17Z" />
        <path d="M1 20.2 15 26l16-7.1v5.4l-16 7-14-5.8Z" />
      </g>
    </svg>
  );
}

export function DefaultAvatar({ name, image }: { name: string; image?: string | null }) {
  if (image === '/assets/sample-avatar.svg') {
    return (
      <svg viewBox="0 0 36 36" width="36" height="36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <clipPath id="so-avatar-head">
            <circle cx="18" cy="18" r="18" />
          </clipPath>
        </defs>
        <g clipPath="url(#so-avatar-head)">
          <rect width="36" height="36" fill="#f8bd86" />
          <path d="M1 39Q2 26 15 26h5q12 0 15 13" fill="#363e40" />
          <path d="M13 20h10v9q-6 4-10 0z" fill="#b1673f" />
          <path d="M10 14Q10 5 18 5T27 14v6q-1 7-8 7t-9-8Q6 20 7 16t3-2" fill="#df9360" />
          <path d="M10 19q-5-8 0-11Q10 4 16 4q4-3 9 0 8 2 2 9l-1-4q-4 3-11 2l-2 5v4zM12 19q3 4 5 3 3-2 6 0l4-3q-1 9-8 9-6-1-7-9" fill="#2d2827" />
          <g fill="none" stroke="#312722" strokeWidth="1.3">
            <circle cx="17" cy="16.5" r="3.1" />
            <circle cx="25" cy="16.5" r="3.1" />
            <path d="M20 16h2M14 16l-4-2" />
          </g>
          <path d="M19 23q1 1 3 0" stroke="#fff3da" />
        </g>
      </svg>
    );
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  return (
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        background: 'var(--tint)',
        color: 'var(--accent)',
        fontWeight: 620,
        fontSize: 13,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {initials || 'U'}
    </div>
  );
}

const SVG_ICON_FILES = new Set([
  'linux',
  'bash',
  'git',
  'docker',
  'kubernetes',
  'terraform',
  'jenkins',
  'amazonwebservices',
]);

export function SubjectIcon({ icon, size = 27 }: { icon: string; size?: number }) {
  if (icon === 'Infinity') {
    return <InfinityIcon size={size} strokeWidth={1.9} style={{ color: 'var(--blue)' }} />;
  }
  if (icon === 'Network') {
    return <Network size={size} strokeWidth={1.9} style={{ color: 'var(--blue)' }} />;
  }
  const file = SVG_ICON_FILES.has(icon) ? icon : 'linux';
  const dim = file === 'docker' && size === 27 ? 33 : size;
  return <img src={`/assets/icons/${file}.svg`} width={dim} height={dim} alt="" />;
}
