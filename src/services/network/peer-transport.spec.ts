import type { DataConnection } from 'peerjs';
import { ClientToHostMessage, HostToClientMessage } from './p2p.models';
import {
  createRoomCode,
  GuestMessage,
  HostTransportListener,
  PeerTransport,
} from './peer-transport';

const HOST_SECRET = 'host-secret';

class FakeConnection {
  readonly sent: HostToClientMessage[] = [];
  closed = false;
  private readonly handlers = new Map<string, (arg?: unknown) => void>();

  on(event: string, handler: (arg?: unknown) => void): this {
    this.handlers.set(event, handler);
    return this;
  }

  send(message: HostToClientMessage): void {
    this.sent.push(structuredClone(message));
  }

  close(): void {
    this.closed = true;
    this.handlers.get('close')?.();
  }

  receive(message: ClientToHostMessage): void {
    this.handlers.get('data')?.(message);
  }
}

class RecordingListener implements HostTransportListener {
  readonly joined: Array<[string, string]> = [];
  readonly messages: Array<[string, GuestMessage]> = [];
  readonly left: string[] = [];

  onGuestJoined(secret: string, playerName: string): void {
    this.joined.push([secret, playerName]);
  }

  onGuestMessage(secret: string, message: GuestMessage): void {
    this.messages.push([secret, message]);
  }

  onGuestLeft(secret: string): void {
    this.left.push(secret);
  }
}

function setup(): { transport: PeerTransport; listener: RecordingListener } {
  const listener = new RecordingListener();
  const transport = new PeerTransport(HOST_SECRET, listener, {
    onHostMessage: () => undefined,
    onHostClosed: () => undefined,
  });
  return { transport, listener };
}

function accept(transport: PeerTransport): FakeConnection {
  const conn = new FakeConnection();
  transport.acceptGuestConnection(conn as unknown as DataConnection);
  return conn;
}

describe('PeerTransport host side', () => {
  it('binds a connection to the secret of its first JOIN_LOBBY', () => {
    const { transport, listener } = setup();
    const conn = accept(transport);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });
    conn.receive({
      type: 'CLAIM_SLOT',
      clientSecretId: 'someone-else',
      slotId: 'p3',
      playerName: 'A',
    });

    expect(listener.joined).toEqual([['guest-a', 'A']]);
    expect(listener.messages.map(([secret]) => secret)).toEqual(['guest-a']);
    expect(transport.connectedGuests()).toEqual(['guest-a']);
  });

  it('ignores messages sent before JOIN_LOBBY', () => {
    const { transport, listener } = setup();
    const conn = accept(transport);

    conn.receive({ type: 'CLAIM_SLOT', clientSecretId: 'guest-a', slotId: 'p3', playerName: 'A' });

    expect(listener.messages).toEqual([]);
    expect(transport.connectedGuests()).toEqual([]);
  });

  it('refuses a JOIN_LOBBY that carries the host secret', () => {
    const { transport, listener } = setup();
    const conn = accept(transport);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: HOST_SECRET, playerName: 'Impostore' });

    expect(listener.joined).toEqual([]);
  });

  it('drops later JOIN_LOBBY messages on a bound connection', () => {
    const { transport, listener } = setup();
    const conn = accept(transport);

    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-b', playerName: 'B' });

    expect(listener.joined).toEqual([['guest-a', 'A']]);
    expect(listener.messages).toEqual([]);
  });

  it('routes messages to the connection of one guest', () => {
    const { transport } = setup();
    const a = accept(transport);
    const b = accept(transport);
    a.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });
    b.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-b', playerName: 'B' });

    transport.sendToGuest('guest-b', { type: 'COMMAND_ERROR', error: 'x' });

    expect(a.sent).toEqual([]);
    expect(b.sent).toEqual([{ type: 'COMMAND_ERROR', error: 'x' }]);
  });

  it('reports a guest that leaves, and forgets its connection', () => {
    const { transport, listener } = setup();
    const conn = accept(transport);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });

    conn.close();

    expect(listener.left).toEqual(['guest-a']);
    expect(transport.connectedGuests()).toEqual([]);
  });

  it('closes every guest connection on close()', () => {
    const { transport } = setup();
    const conn = accept(transport);
    conn.receive({ type: 'JOIN_LOBBY', clientSecretId: 'guest-a', playerName: 'A' });

    transport.close();

    expect(conn.closed).toBe(true);
    expect(transport.connectedGuests()).toEqual([]);
  });
});

describe('createRoomCode', () => {
  it('creates 6-character room codes from an unambiguous alphabet', () => {
    const codes = Array.from({ length: 200 }, () => createRoomCode());
    for (const code of codes) {
      expect(code).toMatch(/^RSK-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    }
    expect(new Set(codes).size).toBeGreaterThan(190);
  });
});
