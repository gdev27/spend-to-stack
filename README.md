# Spend-to-Stack

Round the spare change from a card spend up to the next whole euro, dollar, or pound, then stack it into a Solana asset.

This app is the official Solana Mobile `expo-kit-wallet` template (Expo 58, Mobile Wallet Adapter already wired). The CoinGecko key stays on a small Node proxy. The APK only knows `EXPO_PUBLIC_API_BASE`.

## Judge path (Android emulator)

1. Copy the env file and set a real CoinGecko key. Leave `JUPITER_API_KEY` empty unless you want the optional swap.

   ```bash
   cp .env.example .env
   ```

2. Start the proxy (port 8787). It reads `.env` itself.

   ```bash
   npm run proxy
   ```

   `GET /health` should return `"ok": true` and `"coinGecko": true`.

3. The example `EXPO_PUBLIC_API_BASE` is `http://10.0.2.2:8787`, which is the emulator's alias for the host machine. Restart Metro after changing it (`npm run dev`). Cleartext HTTP is enabled so the dev client can reach that host.

   USB alternative: `adb reverse tcp:8787 tcp:8787` and set `EXPO_PUBLIC_API_BASE=http://127.0.0.1:8787`.

4. Install and open the dev client.

   ```bash
   npm run android
   ```

   Use an emulator image with a Mobile Wallet Adapter wallet (the Solana Mobile fake wallet, or another MWA wallet sideloaded with `adb install`). Devnet is the default cluster, so memo signing does not need mainnet SOL.

5. On the **Stack** tab:

   - Tap **Simulate Spend**. The ledger records `You spent €14.40 at Rewe` and a **€0.60** round-up. You can type a `$` or `£` line and tap **Add spend**.
   - Choose a target. **SOL** and **USDC** use `/price`. **BONK** uses `/token-price`.
   - Tap **Convert round-up**. The figure comes from the proxy. If CoinGecko returns no price, the screen shows the error and no number. The card always says **Data provided by CoinGecko**.
   - Connect the wallet and tap **Sign round-up memos**. One Mobile Wallet Adapter prompt signs a memo transaction per pending round-up (up to 8). The signatures are stored on the ledger. The memos are not submitted.
   - The Jupiter card stays quiet on devnet. On mainnet, after you set an RPC under Settings → Cluster, tap **Refresh** on the Jupiter card. A wallet that holds USDC can **Quote USDC swap** and **Sign and swap**. The swap size is the round-up converted with CoinGecko, capped by the USDC balance. An empty USDC balance leaves the swap off.

`npm test` checks the round-up math without a device. `npm run check-secrets` checks that no API key is committed.

## APK release

The release binary bakes in `EXPO_PUBLIC_API_BASE` only. Point that at the public HTTPS proxy before the build. Do not put `COINGECKO_API_KEY` or `JUPITER_API_KEY` in any `EXPO_PUBLIC_` variable.

```bash
npm run check-secrets
npm run android:build
cd android
./gradlew assembleRelease
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. Install it with `adb install -r` that path. A release build needs a signing config; the debug client (`npm run android`) is enough for the emulator judge path. EAS Build is the other release route once `eas.json` is configured.

Do not commit the APK or a keystore.

## CoinGecko

`COINGECKO_API_KEY` is read only by `proxy/server.mjs`.

| App route                        | Upstream                                                      |
| -------------------------------- | ------------------------------------------------------------- |
| `GET /price?ids=&vs_currencies=` | `GET /simple/price`                                           |
| `GET /token-price?addresses=`    | `GET /onchain/simple/networks/solana/token_price/{addresses}` |

`COINGECKO_API_PLAN=demo` calls `api.coingecko.com` with `x-cg-demo-api-key`. `pro` calls `pro-api.coingecko.com` with `x-cg-pro-api-key`. Onchain prices are USD. For a euro or pound round-up into BONK, the proxy also loads the tether simple price and the app multiplies. If either number is missing, conversion stops.

The app does not invent a fallback price.

## Solana

Mobile Wallet Adapter comes from `@wallet-ui/react-native-kit` and `@solana-mobile/mobile-wallet-adapter-protocol-kit`. The wallet identity is `Spend-to-Stack` / `spend-to-stack://spend-to-stack`.

Stacking builds one Memo Program transaction per pending round-up and passes the array to `signTransactions`, so the wallet shows a single batch. Devnet and testnet RPCs are built in. Mainnet stays off until an RPC URL is saved in Settings → Cluster.

The optional swap calls Jupiter `GET /swap/v2/order` through `GET /quote`, the wallet signs that transaction, and `POST /quote` forwards the signed transaction to Jupiter `POST /swap/v2/execute`. `JUPITER_API_KEY` stays on the proxy. The swap is offered only when the selected cluster is mainnet, the target is not already USDC, and `getTokenAccountsByOwner` shows a USDC balance (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`).

## Screenshots

Add 2–4 captures under `docs/` before submission:

- `docs/01-simulate-spend.png`
- `docs/02-convert-roundup.png`
- `docs/03-sign-memos.png`
- `docs/04-jupiter-batch.png`

## Scripts

```bash
npm test
npm run proxy
npm run check-secrets
npm run android
```
