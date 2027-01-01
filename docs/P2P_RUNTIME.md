# Peer-to-peer runtime (experimental)

## Architecture

- `core/games/` owns game rules and private player projections. Both browser and Cloudflare use these modules. No Cloudflare/React dependencies in the core.
- `core/runtime/engine.ts` defines the existing room engine contract.
- `src/lib/runtime/types.ts` defines the client port; the existing React hook uses the default Cloudflare adapter, and can later receive a peer adapter.
- `core/runtime/replication/` contains a transport-independent three-node replication protocol and a shared-engine adapter. The browser storage adapter uses IndexedDB.

The current UI and production Worker continue using Cloudflare's authoritative rooms. The peer path is not exposed to players yet.

## Consistency and trust

Fixed three-member configuration, majority of two, term/vote/log persisted before sending acknowledgements. The current-term no-op on election commits inherited log entries safely. An isolated primary can propose, but cannot confirm a transition without a second replica. Clients only see committed state. The engine leader and lobby host are independent identities.

The protocol assumes non-malicious replicas. Each trusted replica can inspect private roles, deck contents and the full room state. The normal clients should receive only `project()` views. Do not transmit raw replication messages to ordinary players. Admission and membership changes must not proceed without a committed authority decision.

The first increment uses *full resulting state entries* rather than rerunning nondeterministic commands at replicas. This preserves shuffle/role assignments and requires no change to existing mutation-based engines. Entries carry a revision and command receipts; retries of the same committed command are ignored. A stale revision is rejected. On timer expiry the clock transition may be proposed first; a command is acknowledged only when its receipt appears in a committed entry. Compaction, bounded log size, and more efficient event/delta entries are subsequent work.

## Current implementation and next steps

1. Extract shared engines and the pluggable client port. (Done.)
2. Implement/test fixed-membership replication, durable local storage, and Fishbowl's replicated rule adapter. (Done.)
3. Authenticated signaling directory, encrypted batched relay, WebRTC link and hybrid browser session. (Implemented; actual mobile WebRTC requires field testing.)
4. Wire membership, bootstrap a common initial state/version across the three replicas, manage exclusive browser replica ownership (Web Locks), and handle reconnects. Never create a new cluster automatically when persistent state is missing.
5. Add timer policy (commit pause/resume on lost quorum, reconcile deadlines after failover) and presence events. Do not treat a disconnected transport alone as a player removal. Reconfiguration and checkpoint/log compaction are future work.
6. Expose an experimental Fishbowl room only once the above is wired, then test on mixed Android/iOS devices with WAN loss, lock/refresh, partitions and failover.

The IndexedDB adapter requests strict durability; browser storage can still be evicted. The protocol is a prototype, not a production-certified Raft implementation. The in-memory harness exercises majority commits, conflict recovery, persistence and Fishbowl privacy/deduplication without needing a browser. No cloud checkpointing or paid TURN service is planned.

## Experimental transport

The API Worker has a separate `/api/peer/rooms` rendezvous namespace and a new SQLite Durable Object migration. It stores only room ID, public peer keys, hashed session tokens, admission status and TTL. Signaling messages and encrypted relay packets are forwarded without persistence. Directory reads still consume Cloudflare resources; game state is never uploaded as plaintext to the directory. A room code is a join invitation, not a private credential.

`PeerSession` binds the transport primitives: one idle authenticated WebSocket for signaling and fallback, deterministic offerer selection, bounded retries, and WebRTC DataChannels with LAN ICE only. On connection loss it continues to relay while re-negotiating. It does not close established local channels if signaling disappears. The higher-level runtime must call `selectPeers()` with the chosen topology. No TURN or paid service is configured. A cold browser reload still needs persistent credentials/key material and re-signaling; that is not connected to the UI yet.

Pairwise ECDH P-256/HKDF/AES-GCM encrypts payloads on both transports, binds room/sender/recipient/message ID to authentication, and batches fallback packets. The authenticated signaling service is trusted to publish correct public keys (no protection from malicious signaling-server substitution). Current keys are session-memory only; persistent keys, admission/rate limits suitable for public rollout, snapshot fragmentation/compaction, and binding replica identities to the game runtime are still required. The directory itself has no game authority.

`npm run test:integration:peer` tests the signaling and relay endpoints against a local API Worker. Unit tests exercise real WebCrypto, fallback batching, direct restoration using a simulated link and cross-transport deduplication; they do not substitute for mixed-device browser tests.
