# TSE sample data

Real responses recorded on 2026-12-19 (market closed; last trading day 1405/09/26) from tsetmc.com and search.codal.ir through a server in Iran, trimmed to the 120 most-traded stocks and their options.
Used by tests and by `TSE_SAMPLE=1` in development (the Mac cannot reach tsetmc). Never served in production.

Files:
- `marketwatch.json`, `clienttype-*.json`: stocks and options (120 most traded and their options), individual/institutional split
- `marketwatch-funds-bonds.json`: funds (NAV) and bonds, first order-book level only
- `indices.json`, `index-overall.json`: all indices; overall index intraday
- `shareholders-…`, `instrument-…`, `daily-…`: فولاد (46348559193224090)
- `codal-foolad.json`: فولاد's own Codal letters (no subsidiaries)
- `codal-fs-{income,balance,cashflow}.json`: the `datasource` literal of فولاد's 6-month statement (ن-۱۰, 1405/06/31), cells reduced to the fields the parser reads
- `codal-monthly-0..4.json`: the same for its last five monthly activity reports (ن-۳۰), sales table only
