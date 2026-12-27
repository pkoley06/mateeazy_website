import { useState } from 'react';
import { Star, X } from 'lucide-react';

export function ChatRatingModal({
  partnerName,
  initialScore = 0,
  isEdit = false,
  saving = false,
  onSubmit,
  onClose,
}: {
  partnerName: string;
  initialScore?: number;
  isEdit?: boolean;
  saving?: boolean;
  onSubmit: (score: number) => void;
  onClose: () => void;
}) {
  const [score, setScore] = useState(initialScore);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? `Edit rating for ${partnerName}` : `Rate ${partnerName}`}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 400, padding: 24, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 19 }}>
            {isEdit ? 'Edit rating' : 'Rate user'}
          </h3>
          <button type="button" className="btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--muted)' }}>
          How was your conversation with <strong>{partnerName}</strong>?
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 22 }}>
          {[1, 2, 3, 4, 5].map((value) => {
            const active = value <= score;
            return (
              <button
                key={value}
                type="button"
                aria-label={`Rate ${value} out of 5`}
                onClick={() => setScore(value)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 4,
                  cursor: 'pointer',
                }}
              >
                <Star
                  size={34}
                  color={active ? 'var(--gold)' : 'var(--border)'}
                  fill={active ? 'var(--gold)' : 'none'}
                />
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ flex: 1 }}
            disabled={score < 1 || saving}
            onClick={() => onSubmit(score)}
          >
            {saving ? 'Saving…' : isEdit ? 'Update' : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}
