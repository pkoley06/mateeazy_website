import { Link } from 'react-router-dom';
import { Check, MessageCircle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { homeFit, homeFitSummary, type RuleFit } from '../utils/roomFit';

const FIT_LABEL: Record<RuleFit, string> = {
  clash: 'Clashes',
  chat: 'Chat',
  fits: 'Fits',
  unknown: '',
};

/** "Home fit": your habits against this home's house rules. */
export function HomeFitCard({ houseRules }: { houseRules: string[] }) {
  const { profile } = useAuth();
  const fit = homeFit(houseRules, profile);
  const judged = fit.checks.filter((c) => c.fit !== 'unknown');
  const unknown = fit.checks.filter((c) => c.fit === 'unknown');

  return (
    <div>
      <h3 style={{ fontSize: 16, marginBottom: 2 }}>Home fit</h3>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--muted)' }}>
        Your habits against this home&apos;s rules.
      </p>
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {houseRules.length === 0 && (
          <p style={{ margin: 0, fontSize: 14 }}>
            No house rules listed. Ask about guests, food and quiet hours in chat.
          </p>
        )}

        {judged.length > 0 && (
          <strong style={{ fontSize: 14 }}>
            {homeFitSummary(fit.count('clash'), fit.count('chat'), fit.count('fits'))}
          </strong>
        )}

        {judged.map((c) => (
          <div key={c.rule} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                color: '#fff',
                background:
                  c.fit === 'fits' ? 'var(--success, #2e9e6b)' : c.fit === 'clash' ? '#B91C1C' : '#D99A1E',
              }}
            >
              {c.fit === 'fits' ? <Check size={14} /> : c.fit === 'clash' ? <X size={14} /> : <MessageCircle size={13} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{c.rule}</div>
              {c.habit && <div style={{ fontSize: 12, color: 'var(--muted)' }}>You: {c.habit}</div>}
            </div>
            <span style={{ fontSize: 12, fontWeight: 700 }}>{FIT_LABEL[c.fit]}</span>
          </div>
        ))}

        {unknown.length > 0 && (
          <>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Add your habits to check them against these rules.
            </p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {unknown.map((c) => (
                <span key={c.rule} className="chip">{c.rule}</span>
              ))}
            </div>
            <Link to="/profile/strength" className="btn-secondary" style={{ alignSelf: 'flex-start' }}>
              Add my habits
            </Link>
          </>
        )}

        {fit.others.length > 0 && (
          <div>
            <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--muted)' }}>Also good to know</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {fit.others.map((r) => (
                <span key={r} className="chip">{r}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
