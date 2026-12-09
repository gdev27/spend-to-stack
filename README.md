# Spend-to-Stack

**Long Tail · Seeker Mobile Apps** — permissionless bank round-ups on Solana Mobile.

Scaffolded from the official Solana Mobile template:

`npx solana-mobile@latest create --template gh:solana-mobile/templates/mobile/expo-kit-wallet`

(Copied from `templates/mobile/expo-kit-wallet`.)

## Architecture

- **Android app (Expo / React Native)** — on-device ledger + MWA signing. **No CoinGecko API key in the APK.**
- **`proxy/server.mjs`** — holds `COINGECKO_API_KEY`, exposes `/price`, `/token-price`, `/quote`.

## Quick start

```bash
cp .env.example .env
# set COINGECKO_API_KEY
npm install
node proxy/server.mjs
# other terminal:
npm run android
```

Emulator → host proxy: `EXPO_PUBLIC_API_BASE=http://10.0.2.2:8787`

### Round-up math tests

```bash
npx tsx src/features/roundup/roundup.test.ts
# or
node --experimental-strip-types src/features/roundup/roundup.test.ts
```

### Secrets

```bash
node scripts/check-secrets.mjs
```

## Judge path (emulator, Fake Wallet)

1. Launch app → **Simulate Spend Notification** → ledger shows €0.60 spare from €14.40.
2. Connect via Mobile Wallet Adapter (Fake Wallet).
3. Refresh CoinGecko conversion (proxy).
4. **Sign batch record (MWA memo)** — completes connect + sign without funded USDC.
5. Optional: funded mainnet USDC → Jupiter quote returns `transaction` → Sign swap.

## How CoinGecko API is used

All via proxy (key never in APK):

| Proxy route | Upstream |
| --- | --- |
| `/price` | `/simple/price` multi-fiat |
| `/token-price` | `/onchain/networks/solana/tokens/{mint}` |
| `/quote` | Jupiter `swap/v2/order` (not CoinGecko; kept on proxy for one base URL) |

Attribution: **Data provided by CoinGecko**.

## How Solana is used

- Mobile Wallet Adapter / Seeker Connect from official template
- Memo Program batch record
- Jupiter USDC → target asset swap when funded

## APK release

```bash
npm run android:build
cd android && ./gradlew assembleRelease
# upload APK to GitHub Releases (do not commit the APK)
```

Or EAS Build when configured.

## Demo script (< 3 min)

Simulate spend → ledger update → connect wallet → CoinGecko convert → sign memo.
