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
3. Authenticate signaling/relay, encrypted peer transport, and direct-connect recovery.
4. Wire membership, bootstrap a common initial state/version across the three replicas, manage exclusive browser replica ownership (Web Locks), and handle reconnects. Never create a new cluster automatically when persistent state is missing.
5. Add timer policy (commit pause/resume on lost quorum, reconcile deadlines after failover) and presence events. Do not treat a disconnected transport alone as a player removal. Reconfiguration and checkpoint/log compaction are future work.
6. Expose an experimental Fishbowl room only once the above is wired, then test on mixed Android/iOS devices with WAN loss, lock/refresh, partitions and failover.

The IndexedDB adapter requests strict durability; browser storage can still be evicted. The protocol is a prototype, not a production-certified Raft implementation. The in-memory harness exercises majority commits, conflict recovery, persistence and Fishbowl privacy/deduplication without needing a browser. No cloud checkpointing or paid TURN service is planned.
