import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootEnv = join(__dirname, "..", ".env");
const proxyEnv = join(__dirname, ".env");
for (const p of [rootEnv, proxyEnv]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT ?? 8787);
const CG_KEY = process.env.COINGECKO_API_KEY;
const CG = "https://pro-api.coingecko.com/api/v3";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function cg(path) {
  if (!CG_KEY) throw new Error("COINGECKO_API_KEY not set on proxy");
  const res = await fetch(`${CG}${path}`, {
    headers: { accept: "application/json", "x-cg-pro-api-key": CG_KEY },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`CoinGecko ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  try {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, hasKey: Boolean(CG_KEY) }));
      return;
    }
    if (url.pathname === "/price") {
      const ids = url.searchParams.get("ids") ?? "solana,bitcoin";
      const vs = url.searchParams.get("vs_currencies") ?? "usd,eur,gbp";
      const data = await cg(`/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=${encodeURIComponent(vs)}`);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ data, attribution: "Data provided by CoinGecko" }));
      return;
    }
    if (url.pathname === "/token-price") {
      const mint = url.searchParams.get("mint");
      if (!mint) throw new Error("mint required");
      const data = await cg(`/onchain/networks/solana/tokens/${mint}`);
      const attrs = data?.data?.attributes ?? {};
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          mint,
          priceUsd: attrs.price_usd != null ? Number(attrs.price_usd) : null,
          symbol: attrs.symbol ?? null,
          name: attrs.name ?? null,
          attribution: "Data provided by CoinGecko",
        }),
      );
      return;
    }
    if (url.pathname === "/quote") {
      const inputMint = url.searchParams.get("inputMint");
      const outputMint = url.searchParams.get("outputMint");
      const amount = url.searchParams.get("amount");
      const taker = url.searchParams.get("taker");
      if (!inputMint || !outputMint || !amount) throw new Error("inputMint, outputMint, amount required");
      const jurl = new URL("https://api.jup.ag/swap/v2/order");
      jurl.searchParams.set("inputMint", inputMint);
      jurl.searchParams.set("outputMint", outputMint);
      jurl.searchParams.set("amount", amount);
      if (taker) jurl.searchParams.set("taker", taker);
      const headers = { accept: "application/json" };
      if (process.env.JUPITER_API_KEY) headers["x-api-key"] = process.env.JUPITER_API_KEY;
      const jres = await fetch(jurl, { headers });
      const text = await jres.text();
      res.writeHead(jres.status, { "content-type": "application/json" });
      res.end(text);
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (e) {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: e instanceof Error ? e.message : "error" }));
  }
});

server.listen(PORT, () => {
  console.log(`Spend-to-Stack proxy on http://localhost:${PORT}`);
});
