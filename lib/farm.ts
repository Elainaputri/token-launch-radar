// The farm plan: what a reader actually does with a protocol before or after a launch.
//
// Every plan is derived from the protocol's own record: its category picks the action, the
// qualifying activity, the exit and the risk tags; its chains pick the place; its TVL the
// capital; its age the hold. No plan names a points program, a URL or a reward the snapshot
// does not carry.

import type { SnapshotProtocol } from './model.ts';

/** One protocol's plan: the steps, the effort, and the figures the detail view shows. */
export interface FarmPlan {
  steps: string[];
  effort: number;
  capital_usd: number;
  hold_days: number;
  risks: string[];
}

/** A step must be 20 to 600 characters for the gate; this keeps it there whatever the name. */
function fit(text: string): string {
  let s = text.replace(/\s+/g, ' ').trim();
  if (s.length > 600) s = `${s.slice(0, 597)}...`;
  if (s.length < 20) s = `${s} Keep the position open and re-check it.`;
  return s;
}

/** The chain a position is opened on: the first the record names. */
function chainLine(p: SnapshotProtocol): string {
  return p.chains.length === 0 ? 'its main chain' : p.chains[0]!;
}

/** The chain spread said once, in the first step, not repeated in every one. */
function spreadNote(p: SnapshotProtocol): string {
  return p.chains.length > 1 ? ` (one of ${p.chains.length} chains this protocol spans)` : '';
}

/** Capital one position needs, from the protocol's own TVL: deeper markets take less to matter. */
function capitalFor(tvl: number): number {
  if (tvl >= 5_000_000_000) return 250;
  if (tvl >= 1_000_000_000) return 150;
  if (tvl >= 100_000_000) return 100;
  if (tvl >= 10_000_000) return 50;
  return 25;
}

/** How long to hold: a young protocol needs longer to be counted in more than one snapshot. */
function holdFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  if (age < 730) return 35;
  return 30;
}

/** What a category actually asks of a farmer: the action, the repeat, the exit and the risks. */
interface Profile {
  kind: string;
  action: string;
  qualify: string;
  exit: string;
  risks: string[];
  extra: string | null;
}

/** The category's profile, with the capital and chain already in its sentences. */
function profileFor(p: SnapshotProtocol, capital: number, chain: string): Profile {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const has = (...words: string[]): boolean => words.some((w) => c.includes(w));
  if (has('lend', 'cdp', 'collateral', 'credit')) {
    return {
      kind: 'lending',
      action: `Supply $${capital} of a stable asset to ${name} on ${chain}, borrow a fifth of it, and repay the borrow before you withdraw`,
      qualify: 'supply, borrow and repay in the same market, so the position shows both sides of its book',
      exit: 'withdrawals can queue while the market is fully used: leave idle collateral and repay first',
      risks: ['smart contract risk in the lending market', 'collateral depeg', 'withdrawal liquidity', 'oracle mispricing'],
      extra: null,
    };
  }
  if (has('dex', 'yield', 'farm', 'liquidity', 'leveraged')) {
    return {
      kind: 'liquidity',
      action: `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the LP receipt`,
      qualify: 'rebalance or trade in the same pool once a week, so the position keeps earning fees and activity',
      exit: 'unwind into one asset before you exit: impermanent loss is realized only when you withdraw',
      risks: ['smart contract risk in the pool', 'impermanent loss', 'MEV and slippage', 'reward-token emissions'],
      extra: p.chains.length >= 3 ? `Add a small position on a second chain, ${p.chains[1]}, and compare its fees with ${chain}'s before adding more` : null,
    };
  }
  if (has('rwa', 'stable', 'payment', 'card')) {
    return {
      kind: 'real-assets',
      action: `Mint or deposit $${capital} of ${name}'s yield asset on ${chain} and hold the receipt`,
      qualify: 'complete one subscription and one redemption, so both sides of the issuer\'s queue are on record',
      exit: 'redemptions settle on the issuer\'s schedule, not the market\'s: read the queue before you commit',
      risks: ['issuer and custody risk', 'redemption lock-up', 'depeg of the yield asset', 'transfer restrictions'],
      extra: null,
    };
  }
  if (has('staking', 'restak')) {
    return {
      kind: 'staking',
      action: `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token`,
      qualify: 'delegate to a second validator if one is offered, and restake only what you are ready to lock',
      exit: 'unstaking takes the chain\'s queue (days, not minutes): plan the exit before you need it',
      risks: ['slashing risk', 'unstaking queue', 'validator concentration', 'receipt-token depeg'],
      extra: null,
    };
  }
  if (has('bridge')) {
    return {
      kind: 'bridge',
      action: `Use ${name} to bridge $${capital} to ${chain}, then deploy the bridged funds in its app`,
      qualify: 'move one small amount back across the same route, so the bridge sees both directions',
      exit: 'a bridge exit depends on its liquidity: never bridge more than the route can return at once',
      risks: ['bridge contract risk', 'bridged-asset depeg', 'route liquidity', 'source-chain finality'],
      extra: null,
    };
  }
  if (has('derivative', 'option', 'basis', 'perpetual', 'synthetic')) {
    return {
      kind: 'derivatives',
      action: `Deposit $${capital} of margin with ${name} on ${chain} and open one small, hedged position`,
      qualify: 'open and close one hedge a week, keeping the margin well above the maintenance level',
      exit: 'close the position before you withdraw margin: a liquidation takes both the position and the margin',
      risks: ['liquidation risk', 'oracle risk', 'funding cost', 'smart contract risk'],
      extra: null,
    };
  }
  if (has('prediction')) {
    return {
      kind: 'prediction',
      action: `Fund $${capital} on ${name} and take one position in a market you can read and resolve`,
      qualify: 'enter one market that resolves in your hold window, and claim its resolution',
      exit: 'a resolved market pays the outcome, not the price you paid: size each position small',
      risks: ['market resolution risk', 'illiquid exit', 'oracle risk', 'smart contract risk'],
      extra: null,
    };
  }
  if (has('curator', 'allocator', 'launchpad', 'governance')) {
    return {
      kind: 'curation',
      action: `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares`,
      qualify: 'check the vault\'s last performance report each week and stay only while its fees are clear',
      exit: 'vault withdrawals can depend on the underlying markets\' liquidity: read the terms before you deposit',
      risks: ['curator strategy risk', 'underlying protocol risk', 'withdrawal liquidity', 'fee drag'],
      extra: null,
    };
  }
  if (has('insurance')) {
    return {
      kind: 'insurance',
      action: `Buy $${capital} of cover from ${name} on ${chain} and keep the policy`,
      qualify: 'review the policy\'s terms once a week and renew only while the covered risk is real',
      exit: 'a claim needs evidence and time: keep every transaction you may need to prove',
      risks: ['claim payout risk', 'underwriting capital risk', 'policy terms', 'smart contract risk'],
      extra: null,
    };
  }
  if (has('chain')) {
    return {
      kind: 'chain',
      action: `Bridge $${capital} to ${chain}, use ${name}'s own app, and keep the activity on that one chain`,
      qualify: 'do one swap, one bridge and one governance read each week on the chain itself',
      exit: 'a chain exit needs a working bridge: keep a route home in mind before you lock funds',
      risks: ['validator and chain risk', 'bridge risk', 'tokenless-chain incentives', 'liquidity thinness'],
      extra: null,
    };
  }
  return {
    kind: 'general',
    action: `Deposit $${capital} of a stable asset into ${name} on ${chain} and keep the position open`,
    qualify: 'make one qualifying action a week: a deposit, a swap, a vote or a borrow',
    exit: 'read the protocol\'s own terms for its withdrawal window before you need the money',
    risks: ['smart contract risk', 'depeg risk', 'withdrawal window', 'reward uncertainty'],
    extra: null,
  };
}

/** Effort 1 to 5: 1 is one deposit and a check, 5 a multi-chain position held for months. */
export function effortFor(p: SnapshotProtocol, capital: number, hold: number): number {
  let e = 1;
  if (capital >= 100) e += 1;
  if (hold >= 45) e += 1;
  if (p.chains.length >= 3) e += 1;
  if (['RWA', 'Lending', 'Restaking', 'Bridge', 'Canonical Bridge', 'Derivatives', 'Prediction Market', 'Stablecoin Wrapper'].includes(p.category ?? '')) e += 1;
  return Math.min(5, Math.max(1, e));
}

/** The risk tags a plan carries, category first and the shared ones last. */
export function risksFor(p: SnapshotProtocol): string[] {
  return profileFor(p, 0, 'its main chain').risks;
}

/**
 * One protocol's farm plan. Its category picks the action, the qualifying activity, the exit
 * and the risks; its chains the place; its TVL the capital; its age the hold.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null, implied = 0): FarmPlan {
  const chain = chainLine(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdFor(age);
  const profile = profileFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  const r = profile.risks;
  const steps = [
    fit(`Chain: ${chain}${spreadNote(p)}. Open a wallet that holds only farming funds, keep its seed offline, and never reuse it for claims or airdrop hunting. Cost: under $3 of gas for the first transaction. Time: 5 minutes. Risk: sybil screening of reused wallets.`),
    fit(`Chain: ${chain}. ${profile.action}. Cost: $${capital} of capital plus about $${gas} of gas. Time: 15 minutes to set up. Risk: ${r[0]}.`),
    fit(`Chain: ${chain}. Repeat: ${profile.qualify}. Cost: about $2 of gas a week. Time: 10 minutes a week. Risk: ${r[1]}.`),
  ];
  if (profile.extra !== null) {
    steps.push(fit(`Chain: ${chain}. Diversify: ${profile.extra}. Cost: about $5 of gas and a second position. Time: 20 minutes. Risk: ${r[3] ?? r[0]}.`));
  }
  steps.push(
    fit(`Chain: ${chain}. Hold at least ${hold} days so the activity spans more than one snapshot. Exit note: ${profile.exit}. Cost: $${capital} stays in the position. Time: ${hold} days. Risk: ${r[2]}.`),
    fit(`Chain: ${chain}. Before claiming, open ${p.name}'s own rewards page and claim only from the link it publishes; never pay a fee to claim. Cost: gas only, no claim fee. Time: 10 minutes. Risk: phishing claims and fake reward sites.`),
    fit(`Record the wallet, the dates, every transaction and the implied value ${implied > 0 ? `($${Math.round(implied).toLocaleString('en-US')})` : ''} in a farm log, so the position can be repeated or closed. Cost: nothing but the log. Time: 5 minutes. Risk: none beyond losing track of the position.`),
  );
  return { steps, effort: effortFor(p, capital, hold), capital_usd: capital, hold_days: hold, risks: r };
}
