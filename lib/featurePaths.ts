// Which pages and APIs each feature flag switches off (client-safe; read by middleware and the shell).
export const FEATURE_PATHS: Record<string, string[]> = {
  chart: ["/chart"], charts: ["/charts", "/api/chart/multi"], screener: ["/screener", "/api/screener"], script: ["/script", "/api/scripts", "/api/backtest"],
  paper: ["/paper", "/api/paper"], trade: ["/trade", "/api/trade"], assistant: ["/assistant", "/api/ai"], portfolio: ["/portfolio", "/api/portfolios"],
  alerts: ["/alerts", "/api/alerts"], market: ["/market", "/api/tse"], funds: ["/funds"], options: ["/options", "/api/options"], codal: ["/codal", "/api/codal"],
  tools: ["/tools", "/api/tools"], ideas: ["/ideas", "/api/ideas"], marketScripts: ["/market-scripts", "/api/listings"], learn: ["/learn", "/api/articles"],
  developers: ["/developers", "/api/keys", "/api/v1"], support: ["/support", "/api/support"],
};
export const pathOff = (path: string, off: string[]) => off.some((p) => path === p || path.startsWith(p + "/"));
