import type { CommunicationCardDto } from '@/types/sic';

export type SseConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface SseClientOptions {
  unitCode: string;
  brandCode: string;
  onConnected?: (payload: { unitCode: string; brandCode: string; connectedAt: string }) => void;
  onNewCommunication: (card: CommunicationCardDto) => void;
  onStateChange?: (state: SseConnectionState) => void;
}

export interface CommunicationsSseClient {
  close: () => void;
}

export function createCommunicationsSseClient(options: SseClientOptions): CommunicationsSseClient {
  let source: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let attempt = 0;

  const notifyState = (state: SseConnectionState) => {
    options.onStateChange?.(state);
  };

  const connect = () => {
    if (closed) return;

    notifyState(attempt === 0 ? 'connecting' : 'reconnecting');

    const url = `/api/public/events/${encodeURIComponent(options.unitCode)}/${encodeURIComponent(options.brandCode)}`;
    source = new EventSource(url);

    source.addEventListener('connected', (event) => {
      attempt = 0;
      notifyState('connected');
      if (options.onConnected && event instanceof MessageEvent) {
        try {
          options.onConnected(JSON.parse(event.data));
        } catch {
          // Payload de handshake opcional
        }
      }
    });

    source.addEventListener('new-communication', (event) => {
      if (!(event instanceof MessageEvent)) return;
      try {
        const card = JSON.parse(event.data) as CommunicationCardDto;
        options.onNewCommunication(card);
      } catch (err) {
        console.warn('Falha ao interpretar evento SSE new-communication:', err);
      }
    });

    source.onopen = () => {
      attempt = 0;
      notifyState('connected');
    };

    source.onerror = () => {
      if (closed) return;
      source?.close();
      source = null;
      notifyState('reconnecting');

      const delay = Math.min(15_000, 2_000 * Math.pow(2, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    };
  };

  connect();

  return {
    close: () => {
      closed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      source?.close();
      source = null;
      notifyState('closed');
    },
  };
}
