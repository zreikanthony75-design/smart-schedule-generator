# Smart Schedule Generator

An AI-powered daily planning assistant that creates optimized schedules based on your plans.

## Features

- **AI-Powered Scheduling**: Uses OpenAI's GPT to intelligently organize your tasks
- **Smart Prioritization**: Automatically assigns priorities (high/medium/low)
- **Time Estimation**: Realistic duration estimates for each task
- **Auto-scheduled Breaks**: Includes breaks to maintain productivity
- **User Accounts**: Save your schedules and access from anywhere
- **Premium Subscriptions**: Monetize with Stripe payments ($4.99/month)
- **PWA Support**: Install on any device like a native app
- **Browser Notifications**: Get reminded before each task
- **Export Options**: PDF and calendar (.ics) exports

---

## Quick Start (Local Development)

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- An [OpenAI API Key](https://platform.openai.com/api-keys)
- (Optional) A [Stripe Account](https://stripe.com) for payments

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Copy the example environment file and fill in your values:

```bash
copy .env.example .env
```

Then edit `.env` with your keys:

```env
PORT=3000
OPENAI_API_KEY=sk-your-openai-key-here
JWT_SECRET=any-random-secret-string
STRIPE_SECRET_KEY=sk_test_your-stripe-key
STRIPE_WEBHOOK_SECRET=whsec_your-webhook-secret
```

### 3. Run the Server

```bash
npm start
```

Open http://localhost:3000 in your browser!

---

## Deployment Guide

### Option 1: Railway (Recommended - Easiest)

Railway is the easiest way to deploy with a database included.

1. **Create a Railway account**: https://railway.app
2. **Install Railway CLI**:
   ```bash
   npm install -g @railway/cli
   railway login
   ```
3. **Deploy**:
   ```bash
   railway init
   railway up
   ```
4. **Add Environment Variables** in Railway dashboard:
   - `OPENAI_API_KEY`
   - `JWT_SECRET`
   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET`

5. **Get your URL** from Railway dashboard (e.g., `yourapp.railway.app`)

**Cost**: Free tier available, then ~$5/month

---

### Option 2: Render

1. **Create account**: https://render.com
2. **New Web Service** → Connect your GitHub repo
3. **Settings**:
   - Build Command: `npm install`
   - Start Command: `npm start`
4. **Add Environment Variables** in dashboard
5. **Deploy**

**Cost**: Free tier available

---

### Option 3: Vercel

1. **Install Vercel CLI**:
   ```bash
   npm install -g vercel
   ```
2. **Deploy**:
   ```bash
   vercel
   ```
3. **Add Environment Variables** in Vercel dashboard

**Note**: Vercel works best for the frontend. For the backend with database, use Railway or Render.

---

## Setting Up Payments (Stripe)

To accept payments, you need to configure Stripe:

### 1. Create Stripe Account

Go to https://dashboard.stripe.com and create an account.

### 2. Get Your API Keys

- Go to Developers → API Keys
- Copy your **Secret Key** (starts with `sk_test_` for testing)
- Add it to your `.env` as `STRIPE_SECRET_KEY`

### 3. Set Up Webhook (Important!)

1. Go to Developers → Webhooks
2. Click "Add Endpoint"
3. URL: `https://your-domain.com/api/webhook/stripe`
4. Select events:
   - `checkout.session.completed`
   - `customer.subscription.deleted`
5. Copy the **Signing Secret** (starts with `whsec_`)
6. Add it to your `.env` as `STRIPE_WEBHOOK_SECRET`

### 4. Go Live

When ready for real payments:
1. Complete Stripe account verification
2. Switch from `sk_test_` to `sk_live_` keys
3. Update webhook endpoint for production

---

## Creating App Icons

Your PWA needs icons. Here's how to create them:

1. **Design a 512x512 icon** using:
   - [Canva](https://www.canva.com) (free)
   - [Figma](https://www.figma.com) (free)

2. **Generate all sizes** at:
   - https://www.pwabuilder.com/imageGenerator

3. **Download and place** in `public/icons/` folder

---

## Publishing to App Stores

### Google Play Store (Android)

1. **Create PWA package** using [PWABuilder](https://www.pwabuilder.com):
   - Enter your deployed URL
   - Download Android package

2. **Create Google Play Developer account** ($25 one-time fee):
   - https://play.google.com/console

3. **Upload your app**:
   - Create new app
   - Fill in store listing
   - Upload APK/AAB
   - Submit for review

### Apple App Store (iOS)

1. **Create Apple Developer account** ($99/year):
   - https://developer.apple.com

2. **Use PWABuilder** to generate iOS package

3. **Or use Capacitor** for a native wrapper:
   ```bash
   npm install @capacitor/core @capacitor/ios
   npx cap init
   npx cap add ios
   npx cap open ios
   ```

4. **Submit via Xcode** to App Store Connect

---

## Project Structure

```
smart-schedule-generator/
├── public/                 # Frontend files
│   ├── index.html         # Main HTML
│   ├── styles.css         # Styles
│   ├── app.js             # Frontend JavaScript
│   ├── manifest.json      # PWA manifest
│   ├── service-worker.js  # Offline support
│   └── icons/             # App icons
├── server.js              # Backend server
├── package.json           # Dependencies
├── .env.example           # Environment template
├── vercel.json            # Vercel config
├── railway.json           # Railway config
└── README.md              # This file
```

---

## API Endpoints

### Authentication
- `POST /api/auth/register` - Create account
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Schedules
- `POST /api/schedule/generate` - Generate a schedule
- `GET /api/schedule/history` - Get user's schedule history

### Payments
- `POST /api/payment/create-checkout` - Create Stripe checkout
- `GET /api/payment/status` - Get subscription status
- `POST /api/payment/cancel` - Cancel subscription
- `POST /api/webhook/stripe` - Stripe webhook handler

---

## Pricing Model

The app uses a freemium model:

| Plan | Price | Features |
|------|-------|----------|
| Free | $0 | 5 schedule generations |
| Premium | $4.99/mo | Unlimited generations, schedule history |

You can adjust pricing in `server.js` (look for `unit_amount: 499`).

---

## Support

If you have issues:

1. Check that all environment variables are set
2. Make sure Node.js v18+ is installed
3. Check the console for error messages
4. Verify your OpenAI API key has credits

---

## License

MIT License - Feel free to modify and use commercially!
