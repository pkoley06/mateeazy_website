import type { HostResidency } from '../types/api';
import { HOST_RESIDENCIES, HOST_RESIDENCY } from '../utils/roomFit';

/** "Who will they live with?": nothing is pre-selected. */
export function ResidencyPicker({
  value,
  onChange,
  disabled,
}: {
  value: HostResidency | null;
  onChange: (v: HostResidency) => void;
  disabled?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {HOST_RESIDENCIES.map((r) => {
        const selected = r === value;
        return (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onChange(r)}
            style={{
              textAlign: 'left',
              padding: '12px 14px',
              borderRadius: 16,
              cursor: disabled ? 'default' : 'pointer',
              border: selected ? '2px solid var(--coral)' : '1px solid var(--border)',
              background: selected ? 'var(--chip)' : 'var(--input-fill)',
              color: 'var(--text)',
            }}
          >
            <strong style={{ display: 'block', fontSize: 15 }}>{HOST_RESIDENCY[r].title}</strong>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{HOST_RESIDENCY[r].body}</span>
          </button>
        );
      })}
    </div>
  );
}

/** "People looking will see …", under the picker. */
export function ResidencyOutcome({
  residency,
  selfContained,
}: {
  residency: HostResidency;
  selfContained: boolean;
}) {
  const livesHere = residency === 'LIVES_HERE';
  const match = livesHere && !selfContained;
  return (
    <div style={{ borderRadius: 16, padding: 14, background: 'rgba(244,196,48,0.18)' }}>
      <div style={{ fontSize: 12, color: 'var(--muted)' }}>People looking will see</div>
      <strong style={{ display: 'block', fontSize: 16 }}>{match ? 'Match % with you' : 'Home fit'}</strong>
      <span style={{ fontSize: 13 }}>
        {match
          ? 'Their daily habits compared with yours.'
          : livesHere
          ? 'The room has its own kitchen and washroom, so their habits are checked against your house rules.'
          : 'Their habits checked against your house rules. Your own habits are not scored.'}
      </span>
    </div>
  );
}
