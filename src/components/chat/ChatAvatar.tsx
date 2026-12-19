/** The other person's round photo, initials on coral when they have none. */
export function ChatAvatar({
  name,
  url,
  size = 44,
  online = false,
}: {
  name: string;
  url?: string | null;
  size?: number;
  online?: boolean;
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?';
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      {url ? (
        <img
          src={url}
          alt={name}
          style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', background: 'var(--surface-alt)' }}
        />
      ) : (
        <span
          aria-label={name}
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            background: 'var(--coral)',
            color: '#fff',
            fontWeight: 700,
            fontSize: Math.round(size * 0.38),
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {initials}
        </span>
      )}
      {online && (
        <span
          title="Online"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: Math.max(9, Math.round(size * 0.24)),
            height: Math.max(9, Math.round(size * 0.24)),
            borderRadius: '50%',
            background: 'var(--success)',
            border: '2px solid var(--card)',
          }}
        />
      )}
    </span>
  );
}
