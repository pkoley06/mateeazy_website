import { useState } from 'react';
import { listingApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import type { HostResidency, ListingDetail } from '../types/api';
import { ResidencyPicker } from './ResidencyPicker';

/** For rooms listed before "who will they live with?" was asked: answer once. */
export function ConfirmResidencyCard({
  listingId,
  onSaved,
}: {
  listingId: string;
  onSaved: (listing: ListingDetail) => void;
}) {
  const { showToast } = useToast();
  const [picked, setPicked] = useState<HostResidency | null>(null);

  const save = async (r: HostResidency) => {
    setPicked(r);
    try {
      onSaved(await listingApi.update(listingId, { hostResidency: r }));
    } catch (err) {
      setPicked(null);
      showToast(err instanceof Error ? err.message : 'Could not update the room', 'error');
    }
  };

  return (
    <div className="card" style={{ padding: 18, marginTop: 16 }}>
      <h3 style={{ fontSize: 16, marginBottom: 2 }}>Do you live in this home?</h3>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--muted)' }}>
        Tell people who they would live with. You can answer this once.
      </p>
      <ResidencyPicker value={picked} onChange={(r) => void save(r)} disabled={picked !== null} />
    </div>
  );
}
