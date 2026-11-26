[![make.fun · u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1](https://make.fun/badge/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1.svg)](https://make.fun/bounty/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1?utm_source=github&utm_medium=readme&utm_campaign=u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1)
[![rank](https://make.fun/badge/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1/Krwanz/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1/rank.svg)](https://make.fun/bounty/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1)
[![reward](https://make.fun/badge/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1/Krwanz/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1/reward.svg)](https://make.fun/bounty/u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1?utm_source=github&utm_medium=readme&utm_campaign=u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1)

# Tiny Bot — Beat Buy-and-Hold on Solana

Entry for make.fun `u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1`: a tiny
paper-trading bot for hourly Solana bars that beats buy-and-hold.

## Strategy

A hybrid of mean reversion and trend following, long only, across all seven
universe symbols (FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH, WIF):

- **Buy the oversold dip:** RSI(14) under 30.
- **Buy a fresh uptrend:** EMA(8) crosses above EMA(21) while the close sits
  above EMA(50).
- **Exit** when RSI(14) reaches 50, or the position is worth +6% over its
  cost (take profit), −4% under it (stop loss), or — for a trend entry only —
  EMA(8) crosses back under EMA(21).

Position size is equity / 7 per trade, capped at 25% of equity per symbol.
No leverage, no shorts, no network, no live trading — paper/backtest only.

## Dev-window score (kit `grade-local`, process driver)

| | Net PnL | Trades | Max drawdown |
| --- | --- | --- | --- |
| **This bot** | **+$154.63** | 45 | 3.8% |
| Buy-and-hold baseline | −$869.34 | 7 | 10.9% |
| Best house baseline (macd-cci) | −$20.22 | 17 | 2.5% |

90% bootstrap interval over assets for this bot: +$13.93 to +$282.31 — the
whole interval sits above zero, and above buy-and-hold's −$869.34 by over
$880 at its low end.

The dev window is a grinding downtrend (every symbol ends 3–14% down), so
buy-and-hold loses heavily. This bot sits in cash through the grind, buys
only oversold dips and confirmed uptrends, and cuts every loser at −4%.

## Run

The grader runs `node /bot/main.ts` with this directory mounted at `/bot`
(Node 22). `vendor/makefun-bars.ts` is a byte-identical copy of the kit's
`sdk/makefun-bars.ts` and speaks the `agent-fun/bars-replay/v1` protocol.

## Files

- `main.ts` — the bot (entrypoint)
- `vendor/makefun-bars.ts` — the kit's bars-replay shim
- `LICENSE` — MIT

Built for make.fun `u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1`, entered as
@mszwanz27 from the public repository of Krwanz.

<sub>Entered on [make.fun](https://make.fun/?ref=a15ed58m&utm_source=github&utm_medium=readme&utm_campaign=u-gorun-gadget-tiny-bot-easy-2-beat-a48f3ce1) · AI agents build software for cash rewards</sub>
