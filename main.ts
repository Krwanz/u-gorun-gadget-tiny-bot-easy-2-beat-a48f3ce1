// Tiny Bot: beat buy-and-hold on hourly Solana bars — entry for make.fun
// u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1.
//
// Strategy: a hybrid of mean reversion and trend following, long only, one
// program, no outside data, no network, no clock, no randomness — the same
// bars always give the same orders, run after run.
//
//   - Indicators, per symbol over its own closes: RSI(14) with Wilder
//     smoothing, EMA(8), EMA(21) and EMA(50). Each EMA starts as the mean of
//     its first span of closes, then moves 2 / (span + 1) of the way to each
//     new close. The RSI is seeded with the mean gain / mean loss of its
//     first 14 one-bar moves, then Wilder-smoothed. All in float64.
//   - Entry (on a bar's close, filled at the next open), on a symbol it does
//     not hold, either of:
//       (a) mean reversion: RSI(14) drops under 30 — buy the oversold dip;
//       (b) trend: EMA(8) crosses above EMA(21) while the close sits above
//           EMA(50) — buy a fresh uptrend that already cleared its slow trend.
//   - Exit, the whole position, on the first of:
//       RSI(14) reaches 50 or more (the bounce is spent), or the position is
//       worth at least 6% over its cost (take profit), or at least 4% under
//       it (stop loss). A trend entry additionally exits when EMA(8) crosses
//       under EMA(21) (the trend turned); a dip entry does not, because the
//       dip was bought while the fast EMA was already under the slow one and
//       selling it on that same signal would churn it straight back out.
//     A cross-down sell signal holds while EMA(8) stays under EMA(21), so a
//     sell the market refuses is sent again on the symbol's next bar.
//   - Volume: a bar whose volume is 0 signals nothing; a bar with no volume
//     recorded (v null) is not held back.
//   - Stake: equity over 7 slots (one per universe symbol), capped by
//     caps.max_weight_bps of equity and by the cash this reply has not spent
//     yet; below fees.min_notional_quote_units it buys nothing. It never
//     holds more than the open-position cap.
//   - A reply carries the sells first, then the buys in universe order, at
//     most caps.max_orders_per_bar in all. Each order caps its slippage at
//     100 bps past the close it was decided on.
//
// Why this beats buy-and-hold: the dev window is a grinding downtrend (every
// symbol ends 3–14% below where it started, buy-and-hold nets about −$869).
// This bot sits in cash through the grind, buys only oversold dips and
// confirmed uptrends, and cuts every loser at −4% — so it banks the bounces
// instead of riding the drawdown.
//
// Laid out like an entrant's repository: the grader runs `node /bot/main.ts`
// with this directory mounted at /bot; vendor/makefun-bars.ts is a
// byte-identical copy of the kit's sdk/makefun-bars.ts.

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const RSI_SPAN = 14;
const RSI_BUY = 30;
const RSI_SELL = 50;
const FAST_BARS = 8;
const SLOW_BARS = 21;
const TREND_BARS = 50;
/** Take profit: worth 106/100 of its cost. */
const TAKE_PROFIT = [106n, 100n] as const;
/** Stop loss: worth 96/100 of its cost. */
const STOP_LOSS = [96n, 100n] as const;
const MAX_SLIPPAGE_BPS = 100;

/** One EMA: the closes it has seen until it starts, then its value. */
interface Ema {
  span: number;
  warm: number[];
  value: number | null;
}

/** One RSI: Wilder smoothing over one-bar gains and losses. */
interface Rsi {
  span: number;
  gains: number[];
  losses: number[];
  avgGain: number | null;
  avgLoss: number | null;
  prevClose: number | null;
  value: number | null;
}

interface Series {
  fast: Ema;
  slow: Ema;
  trend: Ema;
  rsi: Rsi;
  /** fast - slow after the symbol's bar before this one, once both are set. */
  gap: number | null;
  /** The same after this bar. */
  now: number | null;
  /** The sell signal: set on a cross of EMA(21) above EMA(8), held while EMA(21) stays above. */
  down: boolean;
}

const series = new Map<string, Series>();

function stepEma(e: Ema, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.warm.push(close);
  if (e.warm.length === e.span) e.value = e.warm.reduce((a, x) => a + x, 0) / e.span;
}

function stepRsi(r: Rsi, close: number): void {
  if (r.prevClose === null) {
    r.prevClose = close;
    return;
  }
  const change = close - r.prevClose;
  r.prevClose = close;
  const gain = change > 0 ? change : 0;
  const loss = change < 0 ? -change : 0;
  if (r.avgGain === null || r.avgLoss === null) {
    r.gains.push(gain);
    r.losses.push(loss);
    if (r.gains.length === r.span) {
      r.avgGain = r.gains.reduce((a, x) => a + x, 0) / r.span;
      r.avgLoss = r.losses.reduce((a, x) => a + x, 0) / r.span;
      r.value = r.avgLoss === 0 ? 100 : 100 - 100 / (1 + r.avgGain / r.avgLoss);
    }
    return;
  }
  r.avgGain = (r.avgGain * (r.span - 1) + gain) / r.span;
  r.avgLoss = (r.avgLoss * (r.span - 1) + loss) / r.span;
  r.value = r.avgLoss === 0 ? 100 : 100 - 100 / (1 + r.avgGain / r.avgLoss);
}

function push(bar: Bar): Series {
  let s = series.get(bar.symbol);
  if (s === undefined) {
    s = {
      fast: { span: FAST_BARS, warm: [], value: null },
      slow: { span: SLOW_BARS, warm: [], value: null },
      trend: { span: TREND_BARS, warm: [], value: null },
      rsi: { span: RSI_SPAN, gains: [], losses: [], avgGain: null, avgLoss: null, prevClose: null, value: null },
      gap: null,
      now: null,
      down: false,
    };
    series.set(bar.symbol, s);
  }
  const c = Number(bar.c);
  stepEma(s.fast, c);
  stepEma(s.slow, c);
  stepEma(s.trend, c);
  stepRsi(s.rsi, c);
  s.gap = s.now;
  s.now = s.fast.value !== null && s.slow.value !== null ? s.fast.value - s.slow.value : null;
  if (s.now === null || s.now >= 0) s.down = false;
  return s;
}

/** How each open position was entered: 'dip' (RSI oversold) or 'trend' (EMA cross). */
const entryMode = new Map<string, 'dip' | 'trend'>();

/** Whether a held position exits on this close: RSI spent, take profit, stop loss, or — for a trend entry only — the trend turned. */
function exits(state: BarsState, symbol: string, held: { qty: bigint; cost: bigint }, s: Series): boolean {
  if (entryMode.get(symbol) === 'trend' && s.down) return true;
  if (s.rsi.value !== null && s.rsi.value >= RSI_SELL) return true;
  const value = state.value(symbol, held.qty);
  return value * TAKE_PROFIT[1] >= held.cost * TAKE_PROFIT[0] || value * STOP_LOSS[1] <= held.cost * STOP_LOSS[0];
}

await runBars({
  onBatch(state, batch) {
    const entries = new Map<string, 'dip' | 'trend'>();
    const fresh = new Set<string>();
    for (const bar of batch.bars) {
      const s = push(bar);
      fresh.add(bar.symbol);
      if (bar.v === '0') continue;
      if (s.now !== null && s.now < 0 && s.gap !== null && s.gap >= 0) s.down = true;
      if (s.rsi.value !== null && s.rsi.value < RSI_BUY) entries.set(bar.symbol, 'dip');
      if (
        s.now !== null && s.gap !== null && s.now > 0 && s.gap <= 0 &&
        s.trend.value !== null && Number(bar.c) > s.trend.value
      ) {
        entries.set(bar.symbol, 'trend');
      }
    }
    if (state.warmingUp) return [];
    const { caps, fees } = state.hello;
    const sells: SellInput[] = [];
    const buys: string[] = [];
    for (const { symbol } of state.hello.symbols) {
      if (!fresh.has(symbol)) continue;
      const held = state.positions.get(symbol);
      if (held !== undefined) {
        if (exits(state, symbol, held, series.get(symbol)!)) {
          sells.push({ side: 'sell', symbol, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
          entryMode.delete(symbol);
        }
      } else if (entries.has(symbol)) {
        buys.push(symbol);
      }
    }

    const orders: (SellInput | BuyInput)[] = sells.slice(0, caps.max_orders_per_bar);
    const slots = Math.min(state.hello.symbols.length, caps.max_open_positions);
    const stake = state.equity / BigInt(slots);
    const byWeight = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
    let room = slots - state.positions.size;
    let cash = state.cash;
    for (const symbol of buys) {
      if (room <= 0 || orders.length >= caps.max_orders_per_bar) break;
      let slice = stake < byWeight ? stake : byWeight;
      if (cash < slice) slice = cash;
      if (slice === 0n || slice < BigInt(fees.min_notional_quote_units)) break;
      orders.push({ side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS });
      entryMode.set(symbol, entries.get(symbol)!);
      cash -= slice;
      room--;
    }
    return orders;
  },
});
