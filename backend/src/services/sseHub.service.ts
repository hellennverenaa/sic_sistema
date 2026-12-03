import crypto from 'crypto';
import { Request, Response } from 'express';
import type { CommunicationCardDto } from './communicationQuery.service';

export interface SseClient {
  id: string;
  unitCode: string;
  brandCode: string;
  res: Response;
  heartbeatTimer: NodeJS.Timeout;
}

const HEARTBEAT_INTERVAL_MS = 25_000;

export class SseHubService {
  private readonly channels = new Map<string, Set<SseClient>>();

  private buildChannelKey(unitCode: string, brandCode: string): string {
    return `${unitCode.trim().toUpperCase()}:${brandCode.trim().toUpperCase()}`;
  }

  /**
   * Registers an SSE client for a (unitCode, brandCode) channel with 25s heartbeat and cleanup on close.
   */
  public subscribe(
    unitCode: string,
    brandCode: string,
    req: Request,
    res: Response,
  ): void {
    const normalizedUnit = unitCode.trim().toUpperCase();
    const normalizedBrand = brandCode.trim().toUpperCase();
    const channelKey = this.buildChannelKey(normalizedUnit, normalizedBrand);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.status(200);
    res.flushHeaders?.();

    const connectedPayload = JSON.stringify({
      unitCode: normalizedUnit,
      brandCode: normalizedBrand,
      connectedAt: new Date().toISOString(),
    });
    res.write(`event: connected\ndata: ${connectedPayload}\n\n`);

    let cleaned = false;

    const cleanup = (): void => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(client.heartbeatTimer);

      const channel = this.channels.get(channelKey);
      if (channel) {
        channel.delete(client);
        if (channel.size === 0) {
          this.channels.delete(channelKey);
        }
      }
    };

    const heartbeatTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        cleanup();
      }
    }, HEARTBEAT_INTERVAL_MS);

    const client: SseClient = {
      id: crypto.randomUUID(),
      unitCode: normalizedUnit,
      brandCode: normalizedBrand,
      res,
      heartbeatTimer,
    };

    let channel = this.channels.get(channelKey);
    if (!channel) {
      channel = new Set<SseClient>();
      this.channels.set(channelKey, channel);
    }
    channel.add(client);

    req.on('close', cleanup);
  }

  /**
   * Broadcasts a ready-to-render CommunicationCardDto to (unitCode, brandCode) and (unitCode, 'MASTER').
   */
  public broadcastNewCommunication(
    unitCode: string,
    brandCode: string | null,
    payload: CommunicationCardDto,
  ): number {
    const normalizedUnit = unitCode.trim().toUpperCase();
    const targetKeys = new Set<string>([this.buildChannelKey(normalizedUnit, 'MASTER')]);

    if (brandCode && brandCode.trim().toUpperCase() !== 'MASTER') {
      targetKeys.add(this.buildChannelKey(normalizedUnit, brandCode));
    }

    const recipients = new Set<SseClient>();
    for (const key of targetKeys) {
      const channel = this.channels.get(key);
      if (!channel) continue;
      for (const client of channel) {
        recipients.add(client);
      }
    }

    if (recipients.size === 0) {
      return 0;
    }

    const serialized = `event: new-communication\ndata: ${JSON.stringify(payload)}\n\n`;
    let delivered = 0;

    for (const client of recipients) {
      try {
        client.res.write(serialized);
        delivered += 1;
      } catch {
        clearInterval(client.heartbeatTimer);
        const key = this.buildChannelKey(client.unitCode, client.brandCode);
        const channel = this.channels.get(key);
        if (channel) {
          channel.delete(client);
          if (channel.size === 0) {
            this.channels.delete(key);
          }
        }
      }
    }

    return delivered;
  }

  public getConnectionCount(unitCode?: string, brandCode?: string): number {
    if (unitCode && brandCode) {
      return this.channels.get(this.buildChannelKey(unitCode, brandCode))?.size ?? 0;
    }

    let total = 0;
    for (const channel of this.channels.values()) {
      total += channel.size;
    }
    return total;
  }

  public clearAll(): void {
    for (const channel of this.channels.values()) {
      for (const client of channel) {
        clearInterval(client.heartbeatTimer);
      }
    }
    this.channels.clear();
  }
}

export const sseHub = new SseHubService();
