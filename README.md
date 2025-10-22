# MetaSwap - Smart Account Token Swapping Platform

## 📋 Table of Contents
- [MetaSwap Overview](#metaswap-overview)
- [Envio Indexer Integration](#envio-indexer-integration)

---

## 🚀 MetaSwap Overview

MetaSwap is a cutting-edge DeFi platform that enables seamless token swapping using Smart Accounts (ERC-4337). Built with Next.js, wagmi, and RainbowKit, it provides a user-friendly interface for executing gas-efficient transactions.

### ✨ Key Features
- **Smart Account Integration**: Execute transactions through ERC-4337 Smart Accounts
- **Multi-Chain Support**: Deployed on Sepolia Testnet and Monad Testnet
- **Token Swapping**: Swap between native tokens (ETH/MON) and mUSD (MonadUSD)
- **Real-time Tracking**: Monitor all swap activities via Envio indexer
- **User-friendly UI**: Clean, modern interface with consistent design

### 🛠️ Tech Stack
- **Frontend**: Next.js 14, React, TypeScript
- **Styling**: Tailwind CSS
- **Blockchain**: wagmi, RainbowKit, viem
- **Smart Accounts**: MetaMask Smart Account, Alchemy AA SDK
- **Indexing**: Envio Protocol

### 📱 Pages
- **Smart Account**: Initialize, deploy, and fund Smart Accounts
- **Swap**: Execute token swaps between ETH/MON and mUSD
- **Envio Dashboard**: Real-time tracking of all swap activities

---

## 📊 Envio Indexer Integration

MetaSwap integrates with Envio Protocol to provide real-time indexing and querying of swap events. All swap transactions are automatically indexed and can be queried through GraphQL.

### 🔗 Endpoint
```
https://indexer.dev.hyperindex.xyz/9cb1975/v1/graphql
```

### 📝 Available Events
- `SwapHub_SwapETHForToken`: ETH → mUSD swaps
- `SwapHub_SwapTokenForETH`: mUSD → ETH swaps

### 💻 GraphQL Query Example

```graphql
query {
  SwapHub_SwapETHForToken(limit: 5, order_by: { timestamp: desc }) {
    user
    ethIn
    tokenOut
    timestamp
  }
  SwapHub_SwapTokenForETH(limit: 5, order_by: { timestamp: desc }) {
    user
    tokenIn
    ethOut
    timestamp
  }
}
```

### 📈 Sample Response

```json
{
  "data": {
    "SwapHub_SwapETHForToken": [
      {
        "user": "0xc796fb3F2298159Dc272E42a1D8A98Fdd3992268",
        "ethIn": "10000000000000000",
        "tokenOut": "10000000000000000000",
        "timestamp": "1761021068"
      },
      {
        "user": "0xc796fb3F2298159Dc272E42a1D8A98Fdd3992268",
        "ethIn": "10000000000000000",
        "tokenOut": "10000000000000000000",
        "timestamp": "1761020750"
      }
    ],
    "SwapHub_SwapTokenForETH": [
      {
        "user": "0xc796fb3F2298159Dc272E42a1D8A98Fdd3992268",
        "tokenIn": "1000000000000000000",
        "ethOut": "1000000000000000",
        "timestamp": "1761019909"
      }
    ]
  }
}
```

### 🔍 Field Descriptions
- **user**: Smart Account address that performed the swap
- **ethIn/tokenIn**: Input amount (in wei for ETH, in token units for mUSD)
- **ethOut/tokenOut**: Output amount (in wei for ETH, in token units for mUSD)
- **timestamp**: Unix timestamp of the transaction

### 📊 Real-time Dashboard
The Envio Dashboard in MetaSwap automatically queries this endpoint every 30 seconds to display the latest swap activities in a user-friendly format.

---

## 🚀 Getting Started

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment**
   ```bash
   # Add your bundler URLs
   NEXT_PUBLIC_SEPOLIA_BUNDLER_URL=your_sepolia_bundler_url
   NEXT_PUBLIC_MONAD_BUNDLER_URL=your_monad_bundler_url
   ```

3. **Run Development Server**
   ```bash
   npm run dev
   ```

4. **Access the Application**
   - Open [http://localhost:3000](http://localhost:3000)
   - Connect your MetaMask wallet
   - Select Sepolia or Monad testnet
   - Start swapping!

---

## 📚 Smart Contracts

- **TestToken (MonadUSD)**: ERC-20 token with faucet functionality
- **MetaSwap**: Core swapping contract for ETH/MON ↔ mUSD
- **SwapHub**: Event recording contract for Envio indexing

---

## 🌐 Supported Networks

- **Sepolia Testnet** (Chain ID: 11155111)
- **Monad Testnet** (Chain ID: 10143)

---

## 📞 Support

For questions or issues, please refer to the documentation or contact the development team.