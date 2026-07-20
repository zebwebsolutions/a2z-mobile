# A2Z Mobile

Expo/React Native point-of-sale and inventory application for A2Z. The app includes authentication, barcode scanning, sales and checkout, orders, products, and repair tracking.

## Requirements

- Node.js 20 or newer
- npm
- Android Studio or Xcode for native development
- An A2Z API instance and user account

## Setup

```bash
npm install
cp .env.example .env.local
npm start
```

`EXPO_PUBLIC_API_URL` must include the API path, for example `https://example.com/api`. When it is omitted, the production API URL is used.

## Quality checks

```bash
npm run check
```

This runs strict TypeScript checking followed by ESLint. Run it before creating a pull request.

## Builds

```bash
eas build --profile preview --platform android
eas build --profile production --platform android
eas build --profile production --platform ios
```

Preview Android builds produce installable APKs. Production Android builds use the default app-bundle format for store submission.

## Main routes

- `/auth/login` – authentication
- `/(tabs)/sales` – barcode sales and cart
- `/(tabs)/products` – product search and inventory
- `/(tabs)/orders` – order history and receipts
- `/(tabs)/repairs` – repair jobs

Authentication tokens are stored with Expo SecureStore. Do not log credentials, API responses containing tokens, or customer data.
