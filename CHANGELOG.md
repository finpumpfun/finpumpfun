# Changelog

All notable changes to Finpump Core will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Initial project scaffold and documentation
- Backend listener architecture for $FINS token transfer tracking
- PostgreSQL schema: `wallet_balances`, `holding_sessions`, `chest_eligibility`, `chests_opened`
- REST API endpoints: `/api/wallet/:address`, `/api/global-stats`, `/api/recent-rolls`, `/api/leaderboard`
- Authenticated endpoint: `POST /api/open-chest` with wallet signature verification
- Webhook handler: `POST /webhook/rpc-events` for processing $FINS transfer events
- Chest eligibility engine with 60-minute strict hold validation
- Rarity roll system (60/25/10/3.9/1/0.1 weighted distribution across 6 tiers)
- Tier pool exhaustion fallback cascade logic
- Wallet lifetime cap enforcement (50 chests max)
- Real-time RPC balance recheck at chest open time
- Metaplex Bubblegum cNFT minting pipeline
- Treasury-funded mint gas abstraction
- GitHub Actions CI/CD workflow

### Security
- Sell-tx detection via webhook with immediate timer reset
- Anti-sybil barriers (5M token minimum × 1h hold per wallet)
- No cached-balance trust: live RPC query on every `/open-chest` call
- Webhook shared secret validation on `/webhook/rpc-events`
