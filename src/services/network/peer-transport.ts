// src/services/network/peer-transport.ts
import { DataConnection, Peer } from 'peerjs';
import { ClientToHostMessage, HostToClientMessage } from './p2p.models';

const PEER_PREFIX = 'risik2-p2p-room-';
/** Room code alphabet without the look-alike characters 0, O, 1 and I. */
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ],
  },
};

/** A guest message after JOIN_LOBBY, once its connection is bound to a secret. */
export type GuestMessage = Exclude<ClientToHostMessage, { type: 'JOIN_LOBBY' }>;

/** What the host session learns from its guests. */
export interface HostTransportListener {
  onGuestJoined(secret: string, playerName: string): void;
  onGuestMessage(secret: string, message: GuestMessage): void;
  onGuestLeft(secret: string): void;
}

/** What a guest session learns from its host. */
export interface GuestTransportListener {
  onHostMessage(message: HostToClientMessage): void;
  onHostClosed(): void;
}

/** Outcome of opening a room or reaching one. */
export interface ConnectionStatusListener {
  onOpen(): void;
  onError(type: string): void;
}

/** Creates a room code such as RSK-7KQ2MX from the Web Crypto random source. */
export function createRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  // 256 is a multiple of the 32-character alphabet, so the modulo is unbiased.
  const body = Array.from(bytes, (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join('');

  return `RSK-${body}`;
}

/** Accepts `4821`, `rsk-4821` or `RSK-4821` and returns `RSK-4821`. */
export function normalizeRoomCode(input: string): string {
  const clean = input.trim().toUpperCase();

  return clean.startsWith('RSK-') ? clean : `RSK-${clean}`;
}

/**
 * PeerJS transport of the star topology: the host keeps one data connection
 * per guest, each bound to the client secret of its first JOIN_LOBBY; a guest
 * keeps one connection to the host. Session rules stay in the gateway.
 */
export class PeerTransport {
  private peer: Peer | null = null;
  private hostConnection: DataConnection | null = null;
  private readonly guestConnections = new Map<string, DataConnection>();

  constructor(
    private readonly ownSecret: string,
    private readonly hostListener: HostTransportListener,
    private readonly guestListener: GuestTransportListener,
  ) {}

  /** Opens a room as host under the given code. */
  hostRoom(roomCode: string, status: ConnectionStatusListener): void {
    this.close();
    const peer = new Peer(`${PEER_PREFIX}${roomCode}`, PEER_CONFIG);

    this.peer = peer;
    peer.on('open', () => status.onOpen());
    peer.on('connection', (conn) => this.acceptGuestConnection(conn));
    peer.on('error', (err) => status.onError(err.type));
  }

  /** Reaches the room of a host as guest. */
  joinRoom(roomCode: string, status: ConnectionStatusListener): void {
    this.close();
    const peer = new Peer(PEER_CONFIG);

    this.peer = peer;
    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${roomCode}`, { reliable: true });

      this.hostConnection = conn;
      conn.on('open', () => status.onOpen());
      conn.on('data', (raw) => this.guestListener.onHostMessage(raw as HostToClientMessage));
      conn.on('close', () => this.guestListener.onHostClosed());
    });

    peer.on('error', (err) => status.onError(err.type));
  }

  /**
   * Binds a new data connection to the secret of its first JOIN_LOBBY. Secrets
   * in later messages are ignored, so a guest cannot act with another seat.
   */
  acceptGuestConnection(conn: DataConnection): void {
    let guestSecret: string | null = null;

    conn.on('data', (raw) => {
      const message = raw as ClientToHostMessage;

      if (guestSecret === null) {
        if (!this.isValidJoin(message)) {
          return;
        }

        guestSecret = message.clientSecretId;
        this.guestConnections.set(guestSecret, conn);
        this.hostListener.onGuestJoined(guestSecret, message.playerName);

        return;
      }

      if (message.type !== 'JOIN_LOBBY') {
        this.hostListener.onGuestMessage(guestSecret, message);
      }
    });

    conn.on('close', () => {
      if (guestSecret !== null && this.guestConnections.get(guestSecret) === conn) {
        this.guestConnections.delete(guestSecret);
        this.hostListener.onGuestLeft(guestSecret);
      }
    });
  }

  /** Secrets of the guests connected to this host. */
  connectedGuests(): string[] {
    return [...this.guestConnections.keys()];
  }

  sendToGuest(secret: string, message: HostToClientMessage): void {
    this.guestConnections.get(secret)?.send(message);
  }

  sendToHost(message: ClientToHostMessage): void {
    this.hostConnection?.send(message);
  }

  /** Closes every connection and the peer. */
  close(): void {
    // Each close reports onGuestLeft, so the session marks the seat offline.
    for (const conn of [...this.guestConnections.values()]) {
      conn.close();
    }

    this.guestConnections.clear();
    this.hostConnection?.close();
    this.hostConnection = null;
    this.peer?.destroy();
    this.peer = null;
  }

  private isValidJoin(
    message: ClientToHostMessage,
  ): message is Extract<ClientToHostMessage, { type: 'JOIN_LOBBY' }> {
    return (
      message.type === 'JOIN_LOBBY' &&
      typeof message.clientSecretId === 'string' &&
      message.clientSecretId !== this.ownSecret
    );
  }
}
