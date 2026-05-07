<div align="center">

# 🐟 Finpump

**Fins on the chart. NFTs in your wallet.**

Hold **$FINS** for one hour. Open chests. Mint pixel-fish NFTs.
10,000 hardcap. Six rarity tiers. Solana cNFT.

[![Solana](https://img.shields.io/badge/Solana-Mainnet-9945FF?style=flat-square&logo=solana)](https://solana.com)
[![NFT Standard](https://img.shields.io/badge/NFT-Bubblegum%20cNFT-E6007A?style=flat-square)](https://developers.metaplex.com/bubblegum)
[![Launch](https://img.shields.io/badge/Launch-PumpFun%20Fair%20Launch-00C896?style=flat-square)](https://pump.fun)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)
[![Supply](https://img.shields.io/badge/NFT%20Hardcap-10%2C000-FF6B35?style=flat-square)](#)
[![Token Supply](https://img.shields.io/badge/$FINS-1B%20Supply-FFD700?style=flat-square)](#)

[Website](https://finpump.fun) · [Documentation](https://github.com/finpumpfun/finpump-docs) · [API](https://github.com/finpumpfun/finpump-api) · [Telegram](https://t.me/finpumpfun)

</div>

---

## What is Finpump?

Finpump is a **hold-to-mint pixel-fish NFT protocol** built on Solana. Instead of traditional public mints where bots and whales dominate supply, Finpump requires users to hold **$FINS** tokens for a strict 60-minute window before earning the right to open a chest and mint a compressed NFT.

Every chest roll produces one of **six species** across six rarity tiers. The collection is capped at exactly **10,000 cNFTs** minted via Metaplex Bubblegum. No mint price. No gas wars. No auto-airdrops. Just conviction and patience.

---

## Core Mechanics

```
┌────────────────────────────────────────────────────────────┐
│                  THE FINPUMP LOOP                          │
│                                                            │
│    BUY $FINS ──► HOLD 1 HOUR ──► OPEN CHEST ──► MINT cNFT │
│        │              │               │              │     │
│     ≥ 5M          Strict timer     Manual click   Random   │
│     tokens         no sells        RPC recheck    rarity   │
│                    allowed         at click-time   roll    │
└────────────────────────────────────────────────────────────┘
```

### Hold-to-Mint Gate

| Parameter | Value |
|---|---|
| Minimum hold | **5,000,000 $FINS** |
| Hold window | **60 minutes continuous** |
| Sell penalty | Full timer reset to 0:00 |
| Wallet lifetime cap | **50 chests** maximum |
| NFT hardcap | **10,000** globally |
| Mint cost to user | **$0** (protocol pays cNFT gas) |

### Rarity Tiers & Species

| Tier | Species | Count | Roll Odds | Reward |
|---|---|---|---|---|
| Common | 🐟 Goldfish | 6,000 | 60% | — |
| Uncommon | 🤡 Clownfish | 2,500 | 25% | — |
| Rare | 🐡 Pufferfish | 1,000 | 10% | — |
| Epic | 🐙 Octopus | 390 | 3.9% | — |
| Legendary | 🦈 Shark | 100 | 1% | **$100 in $FINS** |
| Mythic | 🦑 Kraken | 10 | 0.1% | **$500 in $FINS** |

### Chest Credit Scaling

| Holding Amount | Credits per 1h Hold |
|---|---|
| < 5M $FINS | 0 (below threshold) |
| 5M – 9.99M | 1 |
| 10M – 14.99M | 2 |
| 25M | 5 |
| 50M | 10 |
| 250M+ | 50 (wallet cap in 1h) |

---

## How It Works

```
   User buys ≥ 5M $FINS on PumpFun bonding curve
                      │
                      ▼
   Backend webhook tracks every $FINS transfer on-chain
   Wallet must maintain ≥ 5M for 60 continuous minutes
   Any sell transaction resets the timer to zero
                      │
                      ▼
   At T+60min, wallet earns chest credit(s)
   Credits scale linearly with balance held
                      │
                      ▼
   User visits finpump.fun/app → connects wallet
   Dashboard shows: balance, timer, chest count
                      │
                      ▼
   User clicks "Open Chest" → backend performs LIVE RPC recheck:
     • Balance still ≥ 5M?
     • Timer completed?
     • Credit available? Lifetime < 50?
                      │
                      ▼
   Roll executes → random tier (weighted) → random unused edition
   Project treasury pays mint gas (~$0.001 per cNFT)
   Compressed NFT lands in user wallet immediately
```

### Anti-Gaming Defenses

| Threat | Defense |
|---|---|
| Bot sniping at TGE | 1-hour hold gate eliminates speed advantage |
| Buy-and-flip | Sell tx detection via webhook → instant timer reset |
| Whale supply sweep | Max 50 chests per wallet, no exceptions |
| Cached-balance exploit | Real-time RPC query at every /open-chest click |
| Tier exhaustion gaming | Roll cascades down if tier pool is empty |
| Sybil via new wallets | Each wallet requires 5M hold + 1h time cost |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FINPUMP SYSTEM MAP                        │
│                                                             │
│  ┌──────────────┐    webhook     ┌──────────────────────┐  │
│  │ Solana RPC   │ ─────────────► │ Backend Listener     │  │
│  │ (mainnet)    │                │ (Node.js + Express)  │  │
│  └──────────────┘                │  ├─ Balance tracker   │  │
│         │                        │  ├─ Session manager   │  │
│         │ on-chain               │  ├─ Chest creditor    │  │
│         │ state                  │  └─ cNFT minter       │  │
│         │                        └──────────┬───────────┘  │
│         │                                   │              │
│         │                        ┌──────────▼───────────┐  │
│         │                        │ PostgreSQL           │  │
│         │                        │  ├─ wallet_balances   │  │
│         │                        │  ├─ holding_sessions  │  │
│         │                        │  ├─ chest_eligibility │  │
│         │                        │  └─ chests_opened     │  │
│         │                        └──────────────────────┘  │
│         │                                                  │
│  ┌──────▼───────────────────────────────────────────────┐  │
│  │ Frontend (Next.js 15 on Vercel)                      │  │
│  │  ├─ finpump.fun (landing + dashboard)                │  │
│  │  ├─ Wallet adapter (Phantom / Solflare)              │  │
│  │  ├─ Telegram Mini App at /tg                         │  │
│  │  └─ Live feed via WebSocket                          │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌────────────────────┐     ┌──────────────────────────┐   │
│  │ Pinata IPFS        │     │ Telegram Bot (grammY)    │   │
│  │ 10K cNFT images    │     │ @finpumpfun_bot          │   │
│  └────────────────────┘     │ Mythic/Lgd broadcast     │   │
│                              └──────────────────────────┘   │
│                                                             │
│  ON-CHAIN COMPONENTS                                        │
│  ├─ $FINS SPL token (deployed via PumpFun)                  │
│  ├─ Merkle tree (depth 14, 16K capacity)                    │
│  ├─ Collection NFT (parent metadata)                        │
│  ├─ Treasury wallet (mint authority)                        │
│  └─ Buyback wallet (SOL → $FINS market swap)                │
└─────────────────────────────────────────────────────────────┘
```

### Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Chain | Solana mainnet | Token + cNFT settlement |
| Token | SPL (via PumpFun) | $FINS fair launch |
| NFT | Metaplex Bubblegum | Compressed NFT minting |
| Backend | Node.js + Express | Webhook listener, mint pipeline |
| Database | PostgreSQL | Session tracking, chest state |
| Frontend | Next.js 15 | Dashboard, chest UI, collection |
| Hosting | Vercel | Frontend deployment |
| Storage | Pinata IPFS | 10K NFT image hosting |
| Bot | grammY (Telegram) | Alerts, Mini App entry |
| RPC | Helius / Triton | Webhook subscriptions + live queries |

---

## Token Utility ($FINS)

| Feature | Without $FINS | With $FINS |
|---|---|---|
| Mint access | ❌ None | ✅ Chest opens via holding |
| NFT cost | Secondary floor + royalty | Free (protocol pays gas) |
| Legendary reward | ❌ | $100 in $FINS |
| Mythic reward | ❌ | $500 in $FINS |
| Buyback exposure | ❌ | Every reward = SOL → $FINS swap |

### Token Flywheel

```
Buy $FINS ──► Hold 1h ──► Open chest ──► cNFT minted
    │                                        │
    │                                   Roll Legendary?
    │                                   Roll Mythic?
    │                                        │
    ▼                                        ▼
PumpFun 2% fee ──► 60% Reward Pool    Reward triggered
                         │             $100 / $500 $FINS
                         ▼                   │
                  Treasury swaps              ▼
                  SOL → $FINS          Holder keeps NFT +
                  (market buy)         gets $FINS bonus
                         │                   │
                         ▼                   ▼
                  $FINS price ↑        Mythic reveal goes viral
                  (organic demand)     → more buyers → more chests
```

---

## Tokenomics

| Parameter | Value |
|---|---|
| Total supply | **1,000,000,000** (1B) |
| Decimals | 6 |
| Standard | Solana SPL |
| Launch | PumpFun fair launch (bonding curve) |
| Team allocation | **0%** |
| Pre-sale | **0%** |
| VC / private | **0%** |
| Graduation | ~85 SOL → auto-migrate to Raydium (locked LP) |

### Revenue Allocation

| Source | Pool | Share |
|---|---|---|
| PumpFun creator fee (2%) | Reward Pool | 60% |
| | Operations | 20% |
| | Team | 20% |
| Secondary royalty (5%) | Reward Pool top-up | 60% |
| | Treasury | 40% |

---

## Roadmap

| Phase | Timeline | Milestones |
|---|---|---|
| **Phase 1 — MVP** | Week 1–2 | 100+ NFT variants, backend listener, Postgres schema, /open-chest API, frontend dashboard, Merkle tree, IPFS upload, internal test |
| **Phase 2 — Launch** | Week 3 | Token deploy on PumpFun, listener live, chest opens enabled, broadcast bot, DexScreener update, ME/Tensor submission |
| **Phase 3 — Growth** | Month 2–3 | Telegram Mini App, leaderboard, weekly buyback dashboard, Twitter auto-tweet on Mythic, first Sealed Vault event |
| **Phase 4 — Post-Mint** | Month 4–6+ | Trade-up game (burn 5x → roll next tier), Aquarium feature, Breeding V2, Season 2 collection, cross-collection staking |

---

## Reference Links

| Resource | URL |
|---|---|
| Website | [finpump.fun](https://finpump.fun) |
| Twitter / X | [@finpumpfun](https://twitter.com/finpumpfun) |
| Telegram Channel | [t.me/finpumpfun](https://t.me/finpumpfun) |
| Telegram Bot | [@finpumpfun_bot](https://t.me/finpumpfun_bot) |
| Mini App | [finpump.fun/tg](https://finpump.fun/tg) |
| GitHub | [github.com/finpumpfun](https://github.com/finpumpfun) |
| Medium | [@finpumpfun](https://medium.com/@finpumpfun) |
| Documentation | [finpump-docs](https://github.com/finpumpfun/finpump-docs) |
| API Reference | [finpump-api](https://github.com/finpumpfun/finpump-api) |

---

<div align="center">

<sub>$FINS is a memecoin launched via PumpFun fair-launch protocol. It is not a security and confers no ownership in any underlying enterprise. NFTs are collectible digital art with no guaranteed floor price. Roadmap items are intentions, not commitments. Do not buy with money you cannot afford to lose. NFA. DYOR.</sub>

</div>
