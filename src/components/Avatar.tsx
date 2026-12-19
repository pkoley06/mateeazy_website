import type { CSSProperties } from 'react';

/**
 * A person's photo. Without one it shows their initials on coral, never a
 * stand-in photo of someone else. Size and shape come from [style], like an img.
 */
export function Avatar({
  src,
  name,
  style,
  title,
}: {
  src?: string | null;
  name?: string | null;
  style?: CSSProperties;
  title?: string;
}) {
  const label = (name ?? '').trim();
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        title={title}
        style={{ borderRadius: '50%', objectFit: 'cover', background: 'var(--surface-alt)', ...style }}
      />
    );
  }
  const initials =
    label
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?';
  const size = typeof style?.width === 'number' ? style.width : 40;
  return (
    <span
      role="img"
      aria-label={label || 'No photo'}
      title={title}
      style={{
        borderRadius: '50%',
        background: 'var(--coral)',
        color: '#fff',
        fontWeight: 700,
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
        fontSize: Math.round(size * 0.38),
        ...style,
      }}
    >
      {initials}
    </span>
  );
}
