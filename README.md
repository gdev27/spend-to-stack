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

   Use an emulator image with a Mobile Wallet Adapter wallet (the Solana Mobile fake wallet, or another MWA wallet sideloaded with `adb install`). Devnet is the default network. The wallet needs a little devnet SOL for the network fee. That fee is practice money.

5. On the **Stack** tab:

   - The first screen says what a round-up is: spend €14.40, keep the €0.60 that rounds it to €15. **Log a spend** opens an amount keypad. **Load a sample week** fills seven days so the pace card has something to say.
   - The big number is spare change in the home currency (EUR until you change it in Settings). Under it, one sentence says what that buys at the CoinGecko price, and the screen says **Data provided by CoinGecko**. If the price is missing, the euros stay and the sentence says the price is unavailable. The number does not switch from euros to tokens.
   - Choose **SOL**, **USDC**, or **BONK**. Each card says why. Changing it recomputes the preview and does not rewrite past rows.
   - Tap **Stack**. The sheet says how many round-ups, what they buy, that one Solana transaction will record them, and that the bank is not charged. Confirm, then approve the wallet. Activity shows **Stacked** and a link to the explorer. The record is submitted. It is not only signed.
   - A buy is absent on devnet. On mainnet, after you save an RPC under Settings → Network, a wallet that holds USDC can **Review buy**. The sheet says the swap spends USDC already in the wallet, sized to the waiting round-up and capped by the balance. An empty USDC balance leaves the buy off.

`npm test` checks the round-up math without a device. `npm run check-secrets` checks that no API key is committed.

## APK release

Download the installable build: [app-release.apk](https://github.com/gdev27/spend-to-stack/releases/download/v0.1.0/app-release.apk) (v0.1.0). It includes arm64-v8a and x86_64, calls `https://spend-to-stack-proxy.vercel.app` for prices, and contains no CoinGecko key. Sideload it on a phone or an x86_64 emulator, then connect a Mobile Wallet Adapter wallet. It is signed with the debug keystore.

The release binary bakes in `EXPO_PUBLIC_API_BASE` only. Point that at the public HTTPS proxy before the build. Do not put `COINGECKO_API_KEY` or `JUPITER_API_KEY` in any `EXPO_PUBLIC_` variable.

```bash
npm run check-secrets
npm run android:build
cd android
./gradlew assembleRelease
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`. Install it with `adb install -r` that path. A release build needs a signing config; the debug client (`npm run android`) is enough for the emulator judge path. EAS Build is the other release route once `eas.json` is configured.

Do not commit the APK or a keystore.

## How Solana Mobile is used

The app is a native Expo Android build from the official Mobile Wallet Adapter template. Connect and sign through Mobile Wallet Adapter. Stacking submits memo transactions with `signAndSendTransactions`. A Seeker name and the Seeker Genesis Token show on the home screen when the connected wallet has them. Share a payment text into the app to log the amount. A local notification reminds you while round-ups are waiting. The ledger stays on the device. No CoinGecko key is in the APK.

The release APK is built with `EXPO_PUBLIC_API_BASE=https://spend-to-stack-proxy.vercel.app`. `GET /health` on that host reports CoinGecko up. The debug client (`npm run android`) is the emulator path with Fake Wallet.

## dApp Store

On-device ledger, no API key in the binary, the app icon, and the four screenshots in `docs/`. Template wallet tools stay off the tab bar.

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

Stacking puts every waiting round-up into one version-0 transaction as Memo Program instructions, then submits it with `signAndSendTransactions`. If the notes do not fit in a 1232-byte packet, they split into as few transactions as fit, still in one wallet prompt. Devnet and testnet RPCs are built in. Mainnet stays off until an RPC URL is saved in Settings → Network. The home screen never calls this a memo. Settings says each stack writes a public note so the round-up can be proved later.

The optional swap calls Jupiter `GET /swap/v2/order` through `GET /quote`, the wallet signs that transaction, and `POST /quote` forwards the signed transaction to Jupiter `POST /swap/v2/execute`. `JUPITER_API_KEY` stays on the proxy. The swap is offered only when the selected cluster is mainnet, the target is not already USDC, and `getTokenAccountsByOwner` shows a USDC balance (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`).

## Screenshots

The recording is https://youtu.be/zqh4xPJgkEE (76 seconds, unlisted, anyone with the link). The frames are:

- `docs/01-spare-change.png` — the hero, the round-up rule, and the asset cards
- `docs/02-log-spend.png` — the keypad and the live “€14.40 keeps €0.60” line
- `docs/03-sample-week.png` — pace for the loaded week
- `docs/04-stack.png` — the confirmation sheet before the wallet opens

## Scripts

```bash
npm test
npm run proxy
npm run check-secrets
npm run android
```
