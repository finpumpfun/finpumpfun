/**
 * Finpump Chest Engine — PumpFun Integration & Tokenomics Calculator
 *
 * This module provides the core utility scripts for the Finpump protocol:
 *  1. PumpFun bonding curve fee estimator
 *  2. Chest credit calculator based on token holdings
 *  3. Rarity roll simulator with weighted distribution
 *  4. Reward pool projection engine
 *  5. NFT edition tracker (hardcap enforcement)
 *
 * No custom Solana program — Finpump is a PumpFun fair launch
 * with off-chain chest mechanics and Bubblegum cNFT minting.
 *
 * @module finpump-chest-engine
 */

import { Connection, PublicKey, Keypair, Transaction } from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  getAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

// ═══════════════════════════════════════════════════════════
//  CONFIGURATION
// ═══════════════════════════════════════════════════════════

export const CONFIG = {
  /** $FINS token mint address (replace with actual CA after PumpFun deploy) */
  FINS_MINT: new PublicKey("FINS_TOKEN_MINT_ADDRESS_PLACEHOLDER"),

  /** Minimum $FINS balance required for 1 chest credit */
  MIN_HOLD_AMOUNT: 5_000_000n,

  /** Hold duration in milliseconds (60 minutes) */
  HOLD_DURATION_MS: 60 * 60 * 1000,

  /** Maximum chests a single wallet can open in its lifetime */
  WALLET_LIFETIME_CAP: 50,

  /** Global hardcap — total cNFTs that will ever exist */
  GLOBAL_HARDCAP: 10_000,

  /** Chest credit scaling: maps token balance thresholds to credits per hour */
  CREDIT_TIERS: [
    { minBalance: 250_000_000n, creditsPerHour: 50 },
    { minBalance: 50_000_000n, creditsPerHour: 10 },
    { minBalance: 25_000_000n, creditsPerHour: 5 },
    { minBalance: 10_000_000n, creditsPerHour: 2 },
    { minBalance: 5_000_000n, creditsPerHour: 1 },
  ],

  /** Rarity tier definitions with species, max supply, and roll weight */
  RARITY_TIERS: [
    { tier: "common", species: "Goldfish", supply: 6000, weight: 6000 },
    { tier: "uncommon", species: "Clownfish", supply: 2500, weight: 2500 },
    { tier: "rare", species: "Pufferfish", supply: 1000, weight: 1000 },
    { tier: "epic", species: "Octopus", supply: 390, weight: 390 },
    { tier: "legendary", species: "Shark", supply: 100, weight: 100 },
    { tier: "mythic", species: "Kraken", supply: 10, weight: 10 },
  ],

  /** Reward amounts (in USD equivalent, converted to $FINS at market price) */
  REWARDS: {
    legendary: 100, // $100 in $FINS
    mythic: 500, // $500 in $FINS
  },

  /** PumpFun creator fee percentage */
  PUMPFUN_CREATOR_FEE_PCT: 0.02,

  /** Revenue split from creator fees */
  FEE_SPLIT: {
    rewardPool: 0.6,
    operations: 0.2,
    team: 0.2,
  },

  /** Secondary royalty percentage */
  SECONDARY_ROYALTY_PCT: 0.05,

  /** Royalty split */
  ROYALTY_SPLIT: {
    rewardPool: 0.6,
    treasury: 0.4,
  },
} as const;

// ═══════════════════════════════════════════════════════════
//  CHEST CREDIT CALCULATOR
// ═══════════════════════════════════════════════════════════

/**
 * Calculate how many chest credits a wallet earns per completed 1-hour hold.
 *
 * @param balanceRaw - Raw $FINS token balance (no decimals applied)
 * @returns Number of chest credits per completed hold cycle
 *
 * @example
 * ```ts
 * calculateChestCredits(12_500_000n); // → 2 (between 10M and 14.99M)
 * calculateChestCredits(3_000_000n);  // → 0 (below 5M threshold)
 * calculateChestCredits(500_000_000n); // → 50 (capped)
 * ```
 */
export function calculateChestCredits(balanceRaw: bigint): number {
  for (const tier of CONFIG.CREDIT_TIERS) {
    if (balanceRaw >= tier.minBalance) {
      return tier.creditsPerHour;
    }
  }
  return 0;
}

/**
 * Calculate maximum possible chests for a given balance, accounting for wallet cap.
 *
 * @param balanceRaw - Raw $FINS balance
 * @param alreadyOpened - Chests already opened by this wallet
 * @returns Max additional chests this wallet can earn (before cap)
 */
export function maxRemainingChests(
  balanceRaw: bigint,
  alreadyOpened: number
): number {
  const creditsPerHour = calculateChestCredits(balanceRaw);
  if (creditsPerHour === 0) return 0;

  const remaining = CONFIG.WALLET_LIFETIME_CAP - alreadyOpened;
  return Math.max(0, remaining);
}

// ═══════════════════════════════════════════════════════════
//  RARITY ROLL ENGINE
// ═══════════════════════════════════════════════════════════

interface RollResult {
  tier: string;
  species: string;
  originalTier: string;
  cascaded: boolean;
}

interface TierSupplyState {
  [tier: string]: number; // remaining supply per tier
}

/**
 * Execute a weighted rarity roll with tier exhaustion cascade.
 *
 * If the rolled tier has zero remaining supply, the roll cascades
 * downward through tiers until a tier with remaining supply is found.
 *
 * @param supplyState - Current remaining supply per tier
 * @returns The roll result including tier, species, and cascade info
 *
 * @example
 * ```ts
 * const supply = {
 *   common: 5800, uncommon: 2300, rare: 900,
 *   epic: 380, legendary: 95, mythic: 8
 * };
 * const result = rollChest(supply);
 * // { tier: 'rare', species: 'Pufferfish', originalTier: 'rare', cascaded: false }
 * ```
 */
export function rollChest(supplyState: TierSupplyState): RollResult {
  const totalWeight = CONFIG.RARITY_TIERS.reduce(
    (sum, t) => sum + t.weight,
    0
  );
  const roll = Math.random() * totalWeight;

  let cumulative = 0;
  let rolledTierIndex = 0;

  for (let i = 0; i < CONFIG.RARITY_TIERS.length; i++) {
    cumulative += CONFIG.RARITY_TIERS[i].weight;
    if (roll < cumulative) {
      rolledTierIndex = i;
      break;
    }
  }

  const originalTier = CONFIG.RARITY_TIERS[rolledTierIndex];

  // Check if rolled tier has remaining supply
  if ((supplyState[originalTier.tier] ?? 0) > 0) {
    return {
      tier: originalTier.tier,
      species: originalTier.species,
      originalTier: originalTier.tier,
      cascaded: false,
    };
  }

  // Cascade downward (toward Common) until a tier with supply is found
  for (let i = rolledTierIndex + 1; i < CONFIG.RARITY_TIERS.length; i++) {
    const fallback = CONFIG.RARITY_TIERS[i];
    if ((supplyState[fallback.tier] ?? 0) > 0) {
      return {
        tier: fallback.tier,
        species: fallback.species,
        originalTier: originalTier.tier,
        cascaded: true,
      };
    }
  }

  // Edge case: all tiers exhausted (should never happen if hardcap is enforced)
  throw new Error("All tier pools exhausted. Hardcap reached.");
}

/**
 * Simulate N chest openings to project tier distribution.
 * Useful for testing and tokenomics modeling.
 *
 * @param simulations - Number of chests to simulate
 * @returns Distribution of results across tiers
 */
export function simulateDistribution(
  simulations: number
): Record<string, number> {
  const supply: TierSupplyState = {};
  for (const tier of CONFIG.RARITY_TIERS) {
    supply[tier.tier] = tier.supply;
  }

  const results: Record<string, number> = {};
  const count = Math.min(simulations, CONFIG.GLOBAL_HARDCAP);

  for (let i = 0; i < count; i++) {
    try {
      const result = rollChest(supply);
      results[result.tier] = (results[result.tier] ?? 0) + 1;
      supply[result.tier]--;
    } catch {
      break; // Hardcap reached
    }
  }

  return results;
}

// ═══════════════════════════════════════════════════════════
//  REWARD POOL PROJECTOR
// ═══════════════════════════════════════════════════════════

interface RewardProjection {
  totalRewardCommitment: number;
  legendaryRewardTotal: number;
  mythicRewardTotal: number;
  breakEvenVolumeSOL: number;
  monthlyRoyaltyAt100SOLDaily: number;
  rewardPoolFromRoyalty: number;
}

/**
 * Project the maximum reward pool liability and breakeven volume.
 *
 * @returns Projection of reward commitments and funding requirements
 */
export function projectRewardPool(): RewardProjection {
  const legendaryCount =
    CONFIG.RARITY_TIERS.find((t) => t.tier === "legendary")?.supply ?? 0;
  const mythicCount =
    CONFIG.RARITY_TIERS.find((t) => t.tier === "mythic")?.supply ?? 0;

  const legendaryRewardTotal = legendaryCount * CONFIG.REWARDS.legendary;
  const mythicRewardTotal = mythicCount * CONFIG.REWARDS.mythic;
  const totalRewardCommitment = legendaryRewardTotal + mythicRewardTotal;

  // Break-even: how much trading volume (SOL) is needed to fund all rewards
  // via creator fee alone (2% fee, 60% to reward pool)
  const feePerSOL =
    CONFIG.PUMPFUN_CREATOR_FEE_PCT * CONFIG.FEE_SPLIT.rewardPool;
  const breakEvenVolumeSOL = totalRewardCommitment / feePerSOL;

  // Monthly royalty projection at 100 SOL/day secondary volume
  const dailyRoyalty = 100 * CONFIG.SECONDARY_ROYALTY_PCT;
  const monthlyRoyaltyAt100SOLDaily = dailyRoyalty * 30;
  const rewardPoolFromRoyalty =
    monthlyRoyaltyAt100SOLDaily * CONFIG.ROYALTY_SPLIT.rewardPool;

  return {
    totalRewardCommitment,
    legendaryRewardTotal,
    mythicRewardTotal,
    breakEvenVolumeSOL,
    monthlyRoyaltyAt100SOLDaily,
    rewardPoolFromRoyalty,
  };
}

// ═══════════════════════════════════════════════════════════
//  ON-CHAIN BALANCE CHECKER
// ═══════════════════════════════════════════════════════════

/**
 * Query the live on-chain $FINS balance for a given wallet.
 * Used for real-time verification at /open-chest click time.
 *
 * @param connection - Solana RPC connection
 * @param walletAddress - Wallet public key string
 * @returns Raw token balance as bigint, or 0n if no account exists
 */
export async function getLiveBalance(
  connection: Connection,
  walletAddress: string
): Promise<bigint> {
  try {
    const wallet = new PublicKey(walletAddress);
    const ata = await getAssociatedTokenAddress(
      CONFIG.FINS_MINT,
      wallet,
      false,
      TOKEN_PROGRAM_ID
    );

    const account = await getAccount(connection, ata);
    return account.amount;
  } catch {
    // Account doesn't exist or has zero balance
    return 0n;
  }
}

/**
 * Validate that a wallet meets all eligibility requirements for chest opening.
 *
 * @param connection - Solana RPC connection
 * @param walletAddress - Wallet to validate
 * @param unopenedChests - Current unopened chest count from DB
 * @param lifetimeOpened - Total chests ever opened from DB
 * @param globalMinted - Total cNFTs minted globally
 * @returns Object with `eligible` boolean and `reason` if ineligible
 */
export async function validateEligibility(
  connection: Connection,
  walletAddress: string,
  unopenedChests: number,
  lifetimeOpened: number,
  globalMinted: number
): Promise<{ eligible: boolean; reason?: string }> {
  // Check global hardcap
  if (globalMinted >= CONFIG.GLOBAL_HARDCAP) {
    return { eligible: false, reason: "Global hardcap reached (10,000 cNFTs)" };
  }

  // Check wallet lifetime cap
  if (lifetimeOpened >= CONFIG.WALLET_LIFETIME_CAP) {
    return {
      eligible: false,
      reason: "Wallet lifetime cap reached (50 chests)",
    };
  }

  // Check unopened chests available
  if (unopenedChests <= 0) {
    return { eligible: false, reason: "No unopened chests available" };
  }

  // CRITICAL: Live on-chain balance check (never trust cached data)
  const liveBalance = await getLiveBalance(connection, walletAddress);
  if (liveBalance < CONFIG.MIN_HOLD_AMOUNT) {
    return {
      eligible: false,
      reason: `Balance ${liveBalance.toString()} below minimum ${CONFIG.MIN_HOLD_AMOUNT.toString()} $FINS`,
    };
  }

  return { eligible: true };
}

// ═══════════════════════════════════════════════════════════
//  MAIN — CLI MODE
// ═══════════════════════════════════════════════════════════

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("═══ Finpump Chest Engine — Tokenomics Report ═══\n");

  // Chest credit examples
  const testBalances = [
    3_000_000n,
    5_000_000n,
    12_500_000n,
    25_000_000n,
    50_000_000n,
    250_000_000n,
    500_000_000n,
  ];

  console.log("Chest Credits by Balance:");
  console.log("─".repeat(40));
  for (const bal of testBalances) {
    const credits = calculateChestCredits(bal);
    console.log(`  ${bal.toLocaleString().padStart(15)} $FINS → ${credits} chests/hour`);
  }

  // Reward projection
  console.log("\nReward Pool Projection:");
  console.log("─".repeat(40));
  const projection = projectRewardPool();
  console.log(`  Legendary reward total:   $${projection.legendaryRewardTotal.toLocaleString()}`);
  console.log(`  Mythic reward total:      $${projection.mythicRewardTotal.toLocaleString()}`);
  console.log(`  Max reward commitment:    $${projection.totalRewardCommitment.toLocaleString()}`);
  console.log(`  Break-even volume (SOL):  ${projection.breakEvenVolumeSOL.toLocaleString()} SOL`);
  console.log(`  Monthly royalty @100 SOL/day: ${projection.monthlyRoyaltyAt100SOLDaily} SOL`);
  console.log(`  Reward pool from royalty:     ${projection.rewardPoolFromRoyalty} SOL/month`);

  // Simulate 10K rolls
  console.log("\nSimulated 10,000 Chest Distribution:");
  console.log("─".repeat(40));
  const dist = simulateDistribution(10_000);
  for (const [tier, count] of Object.entries(dist)) {
    const expected =
      CONFIG.RARITY_TIERS.find((t) => t.tier === tier)?.supply ?? 0;
    console.log(`  ${tier.padEnd(12)} ${String(count).padStart(6)} rolled (expected: ${expected})`);
  }
}
