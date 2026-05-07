# System Design — Finpump Protocol

> C4 Container-level architecture for the Finpump hold-to-mint cNFT protocol on Solana.

---

## System Context

Finpump operates as a backend-mediated NFT minting protocol. There is **no custom Solana program**. All on-chain logic relies on standard Metaplex Bubblegum and SPL programs. The anti-cheese mechanics, eligibility tracking, and rarity roll logic live entirely in the backend listener layer, verified against on-chain state at execution time.

### Actors

| Actor | Description |
|---|---|
| **Holder** | Buys and holds $FINS tokens to earn chest credits |
| **Collector** | Acquires NFTs from secondary marketplaces |
| **Bot / Sniper** | Adversarial actor filtered by the 1-hour hold gate |
| **Treasury Operator** | Manages reward pool and buyback execution |

---

## Container Diagram

```mermaid
C4Container
    title Container Diagram for Finpump Protocol

    Person(holder, "Token Holder", "Holds $FINS to earn chests and mint pixel-fish cNFTs")
    Person(collector, "NFT Collector", "Trades fish NFTs on secondary markets")

    System_Boundary(finpump, "Finpump Protocol") {
        Container(frontend, "Web Application", "Next.js 15, Vercel", "Dashboard, chest open UI, collection gallery, live feed")
        Container(miniapp, "Telegram Mini App", "Next.js 15, /tg route", "Mobile-native dashboard accessible via @finpumpfun_bot")
        Container(backend, "Backend Listener", "Node.js, Express", "Tracks balances, manages hold sessions, validates eligibility, mints cNFTs")
        Container(tgbot, "Telegram Bot", "grammY, Node.js", "Roll broadcast, holder notifications, Mini App launcher")
        ContainerDb(postgres, "PostgreSQL Database", "PostgreSQL 15", "wallet_balances, holding_sessions, chest_eligibility, chests_opened")
        Container(websocket, "WebSocket Server", "ws, Node.js", "Pushes real-time roll feed to connected clients")
    }

    System_Ext(solana, "Solana Mainnet", "SPL token ledger, Merkle tree, Collection NFT")
    System_Ext(rpc, "Solana RPC Provider", "Helius/Triton webhook + query endpoint")
    System_Ext(pinata, "Pinata IPFS", "Hosts 10,000 cNFT image files")
    System_Ext(jupiter, "Jupiter Aggregator", "Price oracle for $FINS reward calculations")
    System_Ext(marketplaces, "NFT Marketplaces", "Magic Eden, Tensor — secondary trading")

    Rel(holder, frontend, "Connects wallet, opens chests", "HTTPS")
    Rel(holder, miniapp, "Opens via Telegram deep link", "HTTPS")
    Rel(collector, marketplaces, "Buys/sells pixel-fish NFTs", "HTTPS")
    Rel(frontend, backend, "POST /api/open-chest, GET /api/wallet/:addr", "JSON/HTTPS")
    Rel(miniapp, backend, "Same API endpoints as web", "JSON/HTTPS")
    Rel(backend, postgres, "Read/write session and chest state", "SQL/TCP")
    Rel(backend, solana, "Mint cNFT via Bubblegum, query balance", "RPC/HTTPS")
    Rel(backend, pinata, "Resolve image URI for minted cNFT", "HTTPS")
    Rel(backend, jupiter, "Query live $FINS price for reward calc", "HTTPS")
    Rel(backend, websocket, "Push roll events", "WS")
    Rel(frontend, websocket, "Subscribe to live roll feed", "WSS")
    Rel(rpc, backend, "Webhook: $FINS token transfer events", "POST/HTTPS")
    Rel(backend, tgbot, "Trigger Mythic/Legendary roll broadcast", "Internal")
    Rel(tgbot, holder, "Broadcast rare roll alerts", "Telegram API")
```

---

## Container Details

### 1. Backend Listener

| Property | Value |
|---|---|
| **Technology** | Node.js 20 LTS, Express 4.x |
| **Deployment** | Railway / Render persistent container |
| **Scaling** | Single instance (stateful session tracking) |

**Responsibilities:**
- Ingest $FINS token transfer events via RPC webhook
- Maintain per-wallet holding sessions with strict 60-minute timers
- Detect sell transactions and reset timers immediately
- Award chest credits when sessions complete
- Process `/open-chest` requests with live on-chain validation
- Execute rarity roll (weighted random) and cNFT mint via Bubblegum
- Trigger Legendary/Mythic reward flow (Jupiter price → SOL swap → $FINS transfer)
- Broadcast rare rolls to WebSocket and Telegram bot

**Critical Path — `/open-chest` Request:**

```
Client POST /api/open-chest
    │
    ▼
1. Verify wallet signature (ed25519)
    │
    ▼
2. Query Postgres: chest_eligibility.unopened_chests > 0?
    │
    ▼
3. LIVE RPC call: getTokenAccountsByOwner → balance ≥ 5M?
    │
    ▼
4. Check lifetime_opened < 50
    │
    ▼
5. Execute weighted rarity roll
    │
    ▼
6. Select random unused edition from tier pool
    │
    ▼
7. Mint cNFT via Bubblegum (treasury keypair signs)
    │
    ▼
8. Write chests_opened record, decrement unopened_chests
    │
    ▼
9. If Legendary/Mythic → trigger reward pipeline
    │
    ▼
10. Broadcast to WebSocket + Telegram bot
    │
    ▼
11. Return { tier, species, variant, edition, cnft_asset_id }
```

### 2. PostgreSQL Database

| Table | Purpose | Key Fields |
|---|---|---|
| `wallet_balances` | Cache of latest known $FINS balance per wallet | `wallet_address`, `balance`, `last_tx_signature` |
| `holding_sessions` | Individual 60-minute hold tracking records | `wallet_address`, `slot_index`, `start_at`, `ends_at`, `status` |
| `chest_eligibility` | Aggregated chest credit state per wallet | `wallet_address`, `unopened_chests`, `lifetime_opened` |
| `chests_opened` | Permanent record of every chest roll and mint | `wallet_address`, `tier`, `species`, `variant_id`, `cnft_asset_id` |

### 3. Frontend (Next.js 15)

| Route | Screen | Description |
|---|---|---|
| `/` | Landing page | Hero, mechanics explainer, buy CTA |
| `/app` | Dashboard | Balance, timer bars, chest count, collection |
| `/app/open` | Chest open | Animated reveal, tier color flash, share button |
| `/app/collection` | Gallery | Filter by tier, grid view, live global feed |
| `/app/stats` | Leaderboard | Global stats, top collectors, buyback tracker |
| `/tg` | Telegram Mini App | Same dashboard optimized for Telegram WebApp SDK |

### 4. Telegram Bot

| Feature | Implementation |
|---|---|
| Framework | grammY (TypeScript) |
| Deployment | Persistent container (Railway) |
| Inline button | `[Open Finpump]` → launches Mini App |
| Broadcast | Auto-post to @finpumpfun channel on Legendary/Mythic |
| Commands | `/start`, `/balance`, `/stats` |

### 5. On-Chain Components

| Component | Type | Details |
|---|---|---|
| $FINS token | SPL Token | Deployed via PumpFun, 1B supply, 6 decimals |
| Merkle tree | Bubblegum | Depth 14 (16,384 leaf capacity for 10K cNFTs) |
| Collection NFT | Metaplex | Parent metadata binding all 10K cNFTs |
| Treasury wallet | Solana keypair | Mint authority, receives PumpFun fees |
| Buyback wallet | Solana keypair | Executes SOL → $FINS swaps via Jupiter |

---

## Data Flow — Webhook to Chest

```
Solana Mainnet
    │
    │  $FINS token transfer (buy/sell/transfer)
    │
    ▼
RPC Provider (Helius)
    │
    │  Webhook POST to /webhook/rpc-events
    │
    ▼
Backend Listener
    │
    ├──► Parse tx: extract from_wallet, to_wallet, amount
    │
    ├──► Is this a SELL? (to_wallet = AMM pool or known DEX)
    │    YES → Reset all active holding_sessions for from_wallet
    │    NO  → Continue
    │
    ├──► Update wallet_balances with new balance
    │
    ├──► Balance ≥ 5M?
    │    YES → Start or maintain holding_session
    │    NO  → Mark active sessions as 'reset' (balance_drop)
    │
    └──► Session timer reaches 60min?
         YES → Increment chest_eligibility.unopened_chests
               Mark session as 'completed'
```

---

## Security Boundaries

| Boundary | Trust Level | Validation |
|---|---|---|
| Client → Backend | Untrusted | Wallet signature verification (ed25519) |
| Webhook → Backend | Semi-trusted | Shared secret header validation |
| Backend → Solana RPC | Trusted | Direct RPC queries for live state |
| Backend → Postgres | Internal | Connection pooling, parameterized queries |
| Backend → Bubblegum | Trusted | Treasury keypair signs mint transactions |

### Threat Surface (No Custom Program)

Because Finpump uses **no custom Solana program**, the attack surface is limited to:

1. **Backend logic bugs** — Mitigated by comprehensive test coverage and live RPC rechecks
2. **Webhook spoofing** — Mitigated by shared secret validation
3. **Treasury key compromise** — Mitigated by key rotation procedures and minimal SOL balance
4. **Multi-wallet farming** — Mitigated by economic barriers (5M × N wallets) and public cluster monitoring

---

## Infrastructure Requirements

| Service | Estimated Cost | Notes |
|---|---|---|
| Backend container | $20/month | Railway or Render |
| PostgreSQL | $10/month | Railway managed Postgres |
| Vercel (frontend) | $0–20/month | Free tier sufficient for launch |
| Helius RPC | $49/month | Standard plan with webhook access |
| Pinata IPFS | $20/month | 10K images, ~500MB total |
| Telegram Bot hosting | $0 | Runs on same backend container |
| cNFT minting gas | ~$10 total | ~$0.001 per cNFT × 10,000 |
| **Total estimated** | **~$100–120/month** | |
