import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { chatApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';

/**
 * "Message" on a room or a profile: open the chat with that person, creating
 * it when it is the first time (about the room, when started from one).
 */
export function useStartChat() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [starting, setStarting] = useState(false);

  const start = useCallback(
    async (otherUserId: string, listingId?: string) => {
      if (starting) return;
      setStarting(true);
      try {
        const conversation = await chatApi.startOrGetConversation(otherUserId, listingId);
        navigate(`/chat/${conversation.id}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not start the chat', 'error');
      } finally {
        setStarting(false);
      }
    },
    [navigate, showToast, starting]
  );

  return { start, starting };
}
