// The farm plan: what a reader actually does with a protocol before or after a launch.
//
// Every plan is derived from the protocol's own record: its category picks the access step, the
// qualifying activity, the exit and the risk tags; its chains pick the place (named once, in the
// first step); its TVL the capital; its age the hold. No plan names a points program, a URL or a
// reward the snapshot does not carry.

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

/** The chain spread said once, in the first step, never repeated. */
function spreadNote(p: SnapshotProtocol): string {
  return p.chains.length > 1 ? `, one of the ${p.chains.length} chains this protocol spans` : '';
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

/** What a category asks of a farmer: the access step, the repeat, the exit and four risks. */
interface Profile {
  access: string;
  qualify: string;
  exit: string;
  risks: string[];
}

/** The category's profile, with the protocol's name and the capital already in its sentences. */
function profileFor(p: SnapshotProtocol, capital: number): Profile {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const has = (...words: string[]): boolean => words.some((w) => c.includes(w));
  if (has('rwa', 'payment', 'card', 'reserve')) {
    return {
      access: `Complete ${name}'s access steps first (KYC, an eligible jurisdiction, a whitelisted wallet), then subscribe $${capital} of the yield asset; the minimum ticket is usually the first blocker`,
      qualify: 'hold the receipt and complete one redemption as well as one subscription, so both sides of the issuer\'s queue are on record',
      exit: 'read the redemption window before you commit: the exit settles on the issuer\'s schedule, not the market\'s',
      risks: ['issuer and custody risk', 'redemption lock-up', 'depeg of the yield asset', 'transfer restrictions'],
    };
  }
  if (has('dex', 'liquidity', 'farm', 'yield', 'leveraged')) {
    return {
      access: `pick ${name}'s deepest pool, set a price range around the current price, and provide $${capital} of liquidity`,
      qualify: 'rebalance or trade in the same pool once a week, so the position keeps earning fees and shows activity',
      exit: 'unwind into one asset when you leave: impermanent loss is only realized when you withdraw',
      risks: ['smart contract risk in the pool', 'impermanent loss', 'MEV and slippage', 'reward-token emissions'],
    };
  }
  if (has('cdp', 'lend', 'collateral', 'credit', 'stable')) {
    return {
      access: `deposit $${capital} of collateral into ${name} and mint at most 40% of its value, well under the liquidation ratio`,
      qualify: 'repay part of the mint once a week and re-mint only after, keeping the collateral ratio safely above the minimum',
      exit: 'if the collateral depegs or the ratio nears its limit, repay before you withdraw',
      risks: ['collateral depeg', 'liquidation risk', 'stablecoin depeg', 'oracle mispricing'],
    };
  }
  if (has('curator', 'allocator', 'launchpad', 'governance')) {
    return {
      access: `compare two or three ${name} vaults on fees, underlying markets and the last report, then deposit $${capital} into the one whose risk you can name`,
      qualify: 'read each vault\'s report once a week and stay only while its fees and its underlying markets are clear',
      exit: 'a vault\'s exit can depend on the underlying markets\' liquidity, so read the terms before you deposit',
      risks: ['curator strategy risk', 'underlying market risk', 'withdrawal liquidity', 'fee drag'],
    };
  }
  if (has('staking', 'restak')) {
    return {
      access: `stake $${capital} of the chain's staking asset through ${name} and keep the receipt token`,
      qualify: 'delegate to a second validator if one is offered, and restake only what you are ready to lock',
      exit: 'unstaking takes the chain\'s queue, days not minutes: plan the exit before you need it',
      risks: ['slashing risk', 'unstaking queue', 'validator concentration', 'receipt-token depeg'],
    };
  }
  if (has('bridge')) {
    return {
      access: `use ${name} to move $${capital} across, then deploy the bridged funds in its app`,
      qualify: 'move one small amount back across the same route once a week, so the bridge sees both directions',
      exit: 'a bridge exit depends on its liquidity: never bridge more than the route can return at once',
      risks: ['bridge contract risk', 'bridged-asset depeg', 'route liquidity', 'source-chain finality'],
    };
  }
  if (has('derivative', 'option', 'basis', 'perpetual', 'synthetic')) {
    return {
      access: `deposit $${capital} of margin with ${name} and open one small, hedged position`,
      qualify: 'open and close one hedge a week, keeping the margin well above the maintenance level',
      exit: 'close the position before withdrawing margin: a liquidation takes both the position and the margin',
      risks: ['liquidation risk', 'oracle risk', 'funding cost', 'smart contract risk'],
    };
  }
  if (has('prediction')) {
    return {
      access: `fund $${capital} on ${name} and take one position in a market you can read and resolve`,
      qualify: 'enter one market that resolves inside your hold window, and claim its resolution',
      exit: 'a resolved market pays the outcome, not the price you paid: size each position small',
      risks: ['market resolution risk', 'illiquid exit', 'oracle risk', 'smart contract risk'],
    };
  }
  if (has('insurance')) {
    return {
      access: `buy $${capital} of cover from ${name} and keep the policy`,
      qualify: 'review the policy terms once a week and renew only while the covered risk is real',
      exit: 'a claim needs evidence and time: keep every transaction you may need to prove',
      risks: ['claim payout risk', 'underwriting capital risk', 'policy terms', 'smart contract risk'],
    };
  }
  if (has('chain')) {
    return {
      access: `bridge $${capital} over, use ${name}'s own app, and keep the activity on that one chain`,
      qualify: 'do one swap, one bridge and one governance read each week on the chain itself',
      exit: 'a chain exit needs a working bridge: keep a route home in mind before you lock funds',
      risks: ['validator and chain risk', 'bridge risk', 'tokenless-chain incentives', 'liquidity thinness'],
    };
  }
  return {
    access: `deposit $${capital} of a stable asset into ${name} and keep the position open`,
    qualify: 'make one qualifying action a week: a deposit, a swap, a vote or a borrow',
    exit: 'read the protocol\'s own terms for its withdrawal window before you need the money',
    risks: ['smart contract risk', 'depeg risk', 'withdrawal window', 'reward uncertainty'],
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
  return profileFor(p, 0).risks;
}

/**
 * One protocol's farm plan: six steps, the chain named once, the category's own access step,
 * qualifying activity and exit, and every cost, time and risk stated.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null, implied = 0): FarmPlan {
  const chain = chainLine(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdFor(age);
  const profile = profileFor(p, capital);
  const gas = capital >= 150 ? 8 : 4;
  const r = profile.risks;
  const steps = [
    fit(`Chain: ${chain}${spreadNote(p)}. Open a wallet that holds only farming funds, keep its seed offline, and never reuse it for claims or airdrop hunting. Cost: under $3 of gas for the first transaction. Time: 5 minutes. Risk: sybil screening of reused wallets.`),
    fit(`Access and position: ${profile.access}. Cost: $${capital} of capital plus about $${gas} of gas. Time: 15 minutes to set up, longer if access approval is manual. Risk: ${r[0]}.`),
    fit(`Repeat: ${profile.qualify}. Cost: about $2 of gas a week. Time: 10 minutes a week. Risk: ${r[1]}.`),
    fit(`Hold at least ${hold} days so the activity spans more than one snapshot. Exit: ${profile.exit}. Cost: $${capital} stays in the position. Time: ${hold} days. Risk: ${r[2]}.`),
    fit(`Before claiming, open ${p.name}'s own rewards page and claim only from the link it publishes; never pay a fee to claim. Cost: gas only, no claim fee. Time: 10 minutes. Risk: phishing claims and fake reward sites.`),
    fit(`Record the wallet, the dates, every transaction and the implied value ${implied > 0 ? `($${Math.round(implied).toLocaleString('en-US')})` : ''} in a farm log, so the position can be repeated or closed. Cost: nothing but the log. Time: 5 minutes. Risk: none beyond losing track of the position.`),
  ];
  return { steps, effort: effortFor(p, capital, hold), capital_usd: capital, hold_days: hold, risks: r };
}
