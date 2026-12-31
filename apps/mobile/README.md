# GreekDash for iPhone and Android

The phone app, built with [Expo](https://docs.expo.dev) and published by Make It A Thing. It talks to the same site
and database as greekdash.com.

## Where things live

- `src/app` is one file per screen (Expo Router).
- `src/components` and `src/lib` are the app's own pieces.
- `packages/shared` is used by both the site and the app: brand colors, corner sizes, labels, dates, dues rules, form
  checks and the typed list of server calls. Change a rule there once and both change.
- The server side is `src/app/api/mobile` (sign in, account, phones) plus the site's existing chapter routes.

The app should look like the site. Before making a new kind of button, field, card, tab or badge here, copy the one in
`src/components/ui` and reuse its words.

Only the sign-in token, the last chapter opened and the phone's notification ID are saved on the phone, in its locked
storage. Signing out erases them. Don't add saved copies of chapter data.

## Run it

You need Node 22.13 or newer and pnpm 9. One install at the top of the repository covers the site and the app.

```bash
pnpm install
cd apps/mobile
EXPO_PUBLIC_API_URL=http://YOUR-COMPUTER-IP:3000 pnpm start   # leave it out to use the live site
```

Use a private copy of the site when testing. The live site has real chapters in it.

Before a pull request: `pnpm typecheck && pnpm bundle`.

## Release it

Needs, once, in the company's name: an Expo account, the Apple Developer Program and Google Play Console.

Run these inside `apps/mobile`.

1. Merge and publish the site first. The app needs its new routes and the `PushDevice` table.
2. `npx eas-cli@latest init` links the app to the Expo account and adds `extra.eas.projectId` to `app.json`. Commit
   it. The notifications switch stays hidden until that ID is there.
3. For Android notifications, add a Firebase project's `google-services.json` and its service account key to Expo
   ([steps](https://docs.expo.dev/push-notifications/fcm-credentials/)). Expo sets up Apple's side during the build.
4. `npx eas-cli@latest build --profile preview --platform all` makes test copies for your own phones.
5. `npx eas-cli@latest build --profile production --platform all`, then `npx eas-cli@latest submit`.

`com.letsmakeitathing.greekdash` in `app.json` is the app's permanent ID. It can change until the first upload to a
store, and never after.

The stores also ask for a privacy policy (`/privacy`), a page about deleting an account (`/delete-account`), and a
sign-in that reviewers can use. Give them a made-up chapter, never a real one.
