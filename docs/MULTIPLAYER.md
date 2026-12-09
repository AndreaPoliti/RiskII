# Peer-to-peer multiplayer

Online play uses PeerJS over WebRTC data channels in a star topology.
The host browser runs the only `RiskEngine`. Guests send commands and render the views they receive.
Session rules (slots, command checks, view sync) live in `src/services/gateway/local-session.gateway.ts`.
The PeerJS transport (peer, connections, secret binding, routing) lives in `src/services/network/peer-transport.ts`.
Message types live in `src/services/network/p2p.models.ts`.

## Rooms

- The host calls `hostOnlineRoom(name)`. `createRoomCode()` builds `RSK-` plus 6 characters from `crypto.getRandomValues`, without 0, O, 1 and I.
- The PeerJS id is `risik2-p2p-room-<code>` on the public PeerJS broker.
- ICE uses four public STUN servers: three Google servers and `stun.cloudflare.com:3478`. No TURN server is configured.
- A guest calls `joinOnlineRoom(code, name)`. The `RSK-` prefix is added if missing, and the input is upper-cased.
- `disconnectNetwork()` closes every connection, destroys the peer and returns to `OFFLINE`.

## Identity

Each browser keeps a client secret in `localStorage` under `risik2_client_secret_id`.
It is a UUID v4 from `crypto.randomUUID()`. A stored value in an older format is replaced.
The host maps lobby slots to secrets through `LobbySlotInfo.assignedClientSecretId`. Secrets never leave the host.
Each data connection is bound to the secret of its first `JOIN_LOBBY` by `PeerTransport.acceptGuestConnection`. Messages before it are ignored,
and the secret inside later messages is ignored too. A `JOIN_LOBBY` that carries the host secret is refused.

## Messages

Guests send `ClientToHostMessage` values.

| Type | Payload | Host action |
| --- | --- | --- |
| `JOIN_LOBBY` | `clientSecretId`, `playerName` | Reconnect to the known slot. Else take a free human slot. Else convert the first AI slot. Else add a slot, up to 8. Then send `LOBBY_SYNC`, plus `STATE_SYNC` during a match. |
| `CLAIM_SLOT` | `clientSecretId`, `slotId`, `playerName` | Free the guest's old slot and take the requested one, unless the host or another guest holds it. Then `LOBBY_SYNC`. |
| `GAME_COMMAND` | `clientSecretId`, `command` | Refuse `CLOSE_AUCTION_LOT`. Else rewrite `command.playerId` to the slot of the bound secret, dispatch, reply `COMMAND_ERROR` on failure. |

The host answers with `HostToClientMessage` values.

| Type | Payload | Sent when |
| --- | --- | --- |
| `LOBBY_SYNC` | `roomCode`, `mapVariant`, `settings`, `slots` (`PublicLobbySlot[]`, no secrets), `yourPlayerId`, `isGameInProgress` | Any lobby change. |
| `STATE_SYNC` | `yourPlayerId`, `state`, `isAiThinking`, `isLobbyOpen`, `auctionCountdown` | After every dispatch, AI step, load, start, lobby open or close, and each countdown change. |
| `COMMAND_ERROR` | `error` | A guest command fails or the guest owns no slot. |

Each guest gets its own `STATE_SYNC` built with `getPlayerView(slotId)`, so it sees only its own cards.
A guest without a slot gets `getPlayerView(null)`, which hides every hand and every mission.

## ELECTION auction clock

The engine never reads the clock. During an ELECTION allocation the host gateway, or the offline gateway, runs it.

- A 250 ms interval watches the current lot. A new lot restarts the lot clock; a new bid restarts the idle clock.
- After 5 s without a raise, `auctionCountdown` counts 5 seconds down. A raise cancels it.
- When the countdown ends, or 60 s after the lot opened, the gateway dispatches `CLOSE_AUCTION_LOT`.
- After 1.2 s without a raise, the first AI general in rotating order that wants the lot raises by 5.
- Every countdown change is sent to guests in `STATE_SYNC`, so all screens show the same lot, leader and seconds.
- Guests bid with `PLACE_BID` through `GAME_COMMAND`. A `CLOSE_AUCTION_LOT` from a guest is refused.
- The clock stops while the lobby is open. A match saved mid-auction resumes the lot with a fresh clock.

## Reconnection

A reloaded guest sends `JOIN_LOBBY` with the same secret. The host finds the slot and marks it connected again.
When a guest's connection closes, its slot is marked `isOnlineConnected: false` and kept.
When the host loads a save, slots keep their secrets by position, so guests rejoin the same seats.

## Guest restrictions

- `startNewGame`, `loadSavedGame`, `saveManualGame`, autosave and the auction clock do nothing in GUEST mode.
- The guest's `dispatch` only forwards the command and returns `success: true` at once.
- The lobby controls and the settings are disabled for guests, and the saves list is hidden.

## Known security issues

| Issue | Where | Effect |
| --- | --- | --- |
| A guest joining mid-match can take an AI seat | `assignOrReconnectGuestSlot` converts a lobby AI slot while the match keeps the AI player | The guest receives that AI player's view, including its hand. |
| No TURN server | `PEER_CONFIG` | Peers behind symmetric NAT cannot connect. |

The fix plan is in [plans/_fix-known-issues.md](plans/_fix-known-issues.md).
