"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useAccount } from "wagmi";
import Image from "next/image";
import { createMetaMaskSmartAccount } from "@/config/smartAccount";
import { ABIs, getTestTokenAddress, getMetaSwapAddress, getSwapHubAddress } from "@/abi/contracts";
import { getExplorerUrl } from "@/lib/utils";
import { parseEther, formatEther, formatUnits, encodeFunctionData, createPublicClient, http } from "viem";
import { monadTestnet } from "@/config/wagmi";
import { sepolia } from "wagmi/chains";

export function SwapComponent() {
  const { chainId, isConnected } = useAccount();
  
  // Only use supported chains (10143: Monad, 11155111: Sepolia)
  const supportedChainId = chainId === 10143 || chainId === 11155111 ? chainId : null;
  
  // Smart Account states
  const [smartAccountAddress, setSmartAccountAddress] = useState("");
  const [isInitializing, setIsInitializing] = useState(false);
  
  // Swap states
  const [swapDirection, setSwapDirection] = useState<"nativeToToken" | "tokenToNative">("nativeToToken");
  const [swapAmount, setSwapAmount] = useState("");
  const [isSwapping, setIsSwapping] = useState(false);
  const [swapTxHash, setSwapTxHash] = useState("");
  const [quote, setQuote] = useState("0");
  const [error, setError] = useState<string | null>(null);
  
  // Balance states
  const [nativeBalance, setNativeBalance] = useState("0");
  const [tokenBalance, setTokenBalance] = useState("0");

  // Modal states
  const swapAlertRef = useRef<HTMLDivElement>(null);

  // Get contract addresses
  const testTokenAddress = supportedChainId ? getTestTokenAddress(supportedChainId) : null;
  const metaSwapAddress = supportedChainId ? getMetaSwapAddress(supportedChainId) : null;
  const swapHubAddress = supportedChainId ? getSwapHubAddress(supportedChainId) : null;

  // Initialize Smart Account
  const handleInitSmartAccount = useCallback(async () => {
    if (!supportedChainId) {
      setError("Please connect wallet and select a network!");
      return;
    }

    setIsInitializing(true);
    setError(null);

    try {
      const { smartAccount } = await createMetaMaskSmartAccount(supportedChainId);
      const saAddress = await smartAccount.getAddress();
      setSmartAccountAddress(saAddress);
    } catch (err: unknown) {
      const error = err as Error;
      setError(error.message || String(err));
      console.error("Init error:", err);
    } finally {
      setIsInitializing(false);
    }
  }, [supportedChainId]);

  // Load balances
  const loadBalances = useCallback(async () => {
    if (!smartAccountAddress || !supportedChainId || !testTokenAddress) return;

    try {
      const chain = supportedChainId === 11155111 ? sepolia : monadTestnet;
      const publicClient = createPublicClient({
        chain,
        transport: http(),
      });

      // Get native balance
      const nativeBal = await publicClient.getBalance({
        address: smartAccountAddress as `0x${string}`,
      });
      setNativeBalance(formatEther(nativeBal));

      // Get token balance
      const tokenBal = await publicClient.readContract({
        address: testTokenAddress as `0x${string}`,
        abi: ABIs.TestToken,
        functionName: "balanceOf",
        args: [smartAccountAddress as `0x${string}`],
      });
      
      setTokenBalance(formatUnits(tokenBal as bigint, 18));

    } catch (err: unknown) {
      console.error("Error loading balances:", err);
    }
  }, [smartAccountAddress, supportedChainId, testTokenAddress]);

  // Close alert when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (swapTxHash && swapAlertRef.current) {
        const target = event.target as HTMLElement;
        if (!swapAlertRef.current.contains(target)) {
          setSwapTxHash("");
        }
      }
    };

    if (swapTxHash) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [swapTxHash]);

  // Calculate quote
  const calculateQuote = useCallback(async () => {
    if (!swapAmount || !metaSwapAddress || !supportedChainId || parseFloat(swapAmount) <= 0) {
      setQuote("0");
      return;
    }

    try {
      const chain = supportedChainId === 11155111 ? sepolia : monadTestnet;
      const publicClient = createPublicClient({
        chain,
        transport: http(),
      });

      if (swapDirection === "nativeToToken") {
        // Get quote for ETH/MON → mUSD
        const result = await publicClient.readContract({
          address: metaSwapAddress as `0x${string}`,
          abi: ABIs.MetaSwap,
          functionName: "getQuoteETHToToken",
          args: [parseEther(swapAmount)],
        });
        setQuote(formatUnits(result as bigint, 18));
      } else {
        // Get quote for mUSD → ETH/MON
        const result = await publicClient.readContract({
          address: metaSwapAddress as `0x${string}`,
          abi: ABIs.MetaSwap,
          functionName: "getQuoteTokenToETH",
          args: [parseEther(swapAmount)],
        });
        setQuote(formatEther(result as bigint));
      }
    } catch (err: unknown) {
      console.error("Error calculating quote:", err);
      setQuote("0");
    }
  }, [swapAmount, metaSwapAddress, supportedChainId, swapDirection]);

  // Perform swap via Smart Account
  const handleSwap = async () => {
    if (!smartAccountAddress || !swapAmount || !metaSwapAddress || !supportedChainId || !testTokenAddress) {
      setError("Missing required data for swap");
      return;
    }

    if (parseFloat(swapAmount) <= 0) {
      setError("Please enter a valid amount");
      return;
    }

    // Check balance before swap
    const inputAmount = parseFloat(swapAmount);
    if (swapDirection === "nativeToToken") {
      // ETH → mUSD: check native balance
      if (inputAmount > parseFloat(nativeBalance)) {
        setError("Insufficient ETH balance");
        return;
      }
    } else {
      // mUSD → ETH: check token balance
      if (inputAmount > parseFloat(tokenBalance)) {
        setError("Insufficient mUSD balance");
        return;
      }
    }

    setIsSwapping(true);
    setError(null);
    setSwapTxHash("");

    try {
      // Create smart account and bundler client
      const { smartAccount, bundlerClient, publicClient } = await createMetaMaskSmartAccount(supportedChainId);
      
      let calls;

      if (swapDirection === "nativeToToken") {
        // Swap native token → mUSD via Smart Account
        // Encode swapETHToToken function call
        const swapData = encodeFunctionData({
          abi: ABIs.MetaSwap,
          functionName: "swapETHToToken",
          args: [], // swapETHToToken() has no parameters
        });
        
        calls = [
          {
            to: metaSwapAddress as `0x${string}`,
            data: swapData,
            value: parseEther(swapAmount),
          },
        ];
        
        // Add SwapHub record call if available
        if (swapHubAddress) {
          const recordSwapData = encodeFunctionData({
            abi: ABIs.SwapHub,
            functionName: "recordSwapETHForToken",
            args: [parseEther(swapAmount), parseEther(quote)], // ethIn, tokenOut
          });
          calls.push({
            to: swapHubAddress as `0x${string}`,
            data: recordSwapData,
            value: BigInt(0),
          });
        }
        
      } else {
        // Swap mUSD → native token via Smart Account (batch approve + swap)
        
        // Step 1: Approve MetaSwap to spend tokens
        const approveMetaSwap = encodeFunctionData({
          abi: ABIs.TestToken,
          functionName: "approve",
          args: [metaSwapAddress as `0x${string}`, parseEther(swapAmount)],
        });
        
        // Step 2: Swap tokens for native
        const swapTokens = encodeFunctionData({
          abi: ABIs.MetaSwap,
          functionName: "swapTokenToETH",
          args: [parseEther(swapAmount)],
        });
        
        calls = [
          {
            to: testTokenAddress as `0x${string}`,
            data: approveMetaSwap,  // approve MetaSwap to spend
            value: BigInt(0),
          },
          {
            to: metaSwapAddress as `0x${string}`,
            data: swapTokens,  // swap tokens for native
            value: BigInt(0),
          },
        ];
        
        // Add SwapHub record call if available
        if (swapHubAddress) {
          const recordSwapData = encodeFunctionData({
            abi: ABIs.SwapHub,
            functionName: "recordSwapTokenForETH",
            args: [parseEther(swapAmount), parseEther(quote)], // tokenIn, ethOut
          });
          calls.push({
            to: swapHubAddress as `0x${string}`,
            data: recordSwapData,
            value: BigInt(0),
          });
        }
        
      }
      
      // Check SA balance first
      const saAddress = await smartAccount.getAddress();
      
      if (swapDirection === "nativeToToken") {
        const saBalance = await publicClient.getBalance({ address: saAddress });
        
        if (saBalance === BigInt(0)) {
          const nativeSymbol = supportedChainId === 10143 ? "MON" : "ETH";
          throw new Error(
            `⚠️ Smart Account has insufficient ${nativeSymbol} funds!\n\n` +
            `Smart Account address: ${saAddress}\n\n` +
            `Please deposit ${nativeSymbol} to this Smart Account first.`
          );
        }
      } else {
        // Check ERC20 balance
        const tokenBalance = await publicClient.readContract({
          address: testTokenAddress as `0x${string}`,
          abi: ABIs.TestToken,
          functionName: "balanceOf",
          args: [saAddress],
        }) as bigint;
        
        if (tokenBalance === BigInt(0)) {
          throw new Error(
            `⚠️ Smart Account has insufficient mUSD balance!\n\n` +
            `Smart Account address: ${saAddress}\n\n` +
            `Please deposit mUSD to this Smart Account first.`
          );
        }
      }
      
      // Prepare user operation (get auto estimate)
      const userOp = await bundlerClient.prepareUserOperation({
        account: smartAccount,
        calls,
      });
      
      // Override với minimum gas limits (fallback nếu estimate quá thấp)
      // Pimlico estimate thấp cho Monad → cộng buffer 30%
      const callGasLimit = userOp.callGasLimit 
        ? userOp.callGasLimit + (userOp.callGasLimit * BigInt(30) / BigInt(100))
        : BigInt(400000);
      const verificationGasLimit = userOp.verificationGasLimit
        ? userOp.verificationGasLimit + (userOp.verificationGasLimit * BigInt(30) / BigInt(100))
        : BigInt(1000000);
      const preVerificationGas = userOp.preVerificationGas
        ? userOp.preVerificationGas + (userOp.preVerificationGas * BigInt(30) / BigInt(100))
        : BigInt(800000);
      
      // Update userOp với gas limits đã adjust
      userOp.callGasLimit = callGasLimit;
      userOp.verificationGasLimit = verificationGasLimit;
      userOp.preVerificationGas = preVerificationGas;
      
      // Sign user operation
      const signature = await smartAccount.signUserOperation(userOp);
      
      // Update userOp with signature
      userOp.signature = signature;
      
      // Send signed user operation via bundler (ERC-4337)
      const hash = await bundlerClient.sendUserOperation(userOp);
      setSwapTxHash(hash); // Show hash ngay lập tức
      
      // Wait for receipt với timeout dài hơn
      try {
        const receipt = await bundlerClient.waitForUserOperationReceipt({
          hash,
          timeout: 120_000, // 2 phút timeout
        });
        
        // Update với actual transaction hash
        setSwapTxHash(receipt.receipt.transactionHash);
        
      } catch {
        // Keep the userOp hash displayed
      }

      // Reload balances
      await loadBalances();
      setSwapAmount("");
      setQuote("0");
      
    } catch (err: unknown) {
      const error = err as Error;
      setError(`Swap failed: ${error.message}`);
      console.error("Swap error:", err);
    } finally {
      setIsSwapping(false);
    }
  };

  // Auto-initialize Smart Account when component mounts or chainId changes
  useEffect(() => {
    if (isConnected && supportedChainId && !smartAccountAddress) {
      handleInitSmartAccount();
    }
  }, [isConnected, supportedChainId, smartAccountAddress, handleInitSmartAccount]);

  // Load balances when smart account is ready
  useEffect(() => {
    if (smartAccountAddress) {
      loadBalances();
    }
  }, [smartAccountAddress, loadBalances]);

  // Calculate quote when amount or direction changes
  useEffect(() => {
    calculateQuote();
  }, [calculateQuote]);

  if (!isConnected) {
    return null;
  }

  if (!supportedChainId) {
    return (
      <div className="p-7 rounded-xl border border-gray-700 bg-secondary-background">
        <div className="p-3 bg-yellow-900/20 border border-yellow-500 rounded">
          <p className="text-[16px] text-yellow-400">⚠️ Please select Sepolia or Monad network</p>
        </div>
      </div>
    );
  }

  const nativeTokenSymbol = supportedChainId === 10143 ? "MON" : "ETH";

  return (
    <div className="p-7 rounded-xl border border-gray-700 bg-secondary-background">
      {!smartAccountAddress ? (
        <div>
          <p className="text-white mb-4">
            Initialize Smart Account to start swapping
          </p>
          <button
            onClick={handleInitSmartAccount}
            disabled={isInitializing}
            className={`h-10 px-4 text-[16px] font-semibold flex items-center justify-center rounded-xl transition-colors ${
              isInitializing
                ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                : 'bg-button-primary text-white hover:opacity-90'
            }`}
          >
            {isInitializing ? "Initializing..." : "Initialize Smart Account"}
          </button>
        </div>
      ) : (
        <div className="space-y-4">

          {/* Swap Form */}
          <div className="space-y-4">
            {/* Sell Section */}
            <div className="p-4 bg-white/90 border border-gray-300 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-600 font-medium">Sell</span>
              </div>
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  value={swapAmount}
                  onChange={(e) => {
                    setSwapAmount(e.target.value);
                    // Check balance when typing based on swap direction
                    const inputAmount = parseFloat(e.target.value);
                    if (swapDirection === "nativeToToken") {
                      // ETH → mUSD: check native balance
                      if (inputAmount > parseFloat(nativeBalance)) {
                        setError("Insufficient ETH balance");
                      } else {
                        setError(null);
                      }
                    } else {
                      // mUSD → ETH: check token balance
                      if (inputAmount > parseFloat(tokenBalance)) {
                        setError("Insufficient mUSD balance");
                      } else {
                        setError(null);
                      }
                    }
                  }}
                  placeholder="0"
                  className="text-2xl font-semibold bg-transparent border-none outline-none text-gray-800 placeholder-gray-400"
                />
                <button className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center">
                    {swapDirection === "nativeToToken" ? (
                      <Image 
                        src={supportedChainId === 11155111 ? "/eth.svg" : "/monad.svg"} 
                        alt={nativeTokenSymbol}
                        width={24}
                        height={24}
                        className="w-6 h-6"
                      />
                    ) : (
                      <Image 
                        src="/usdc.svg" 
                        alt="mUSD"
                        width={24}
                        height={24}
                        className="w-6 h-6"
                      />
                    )}
                  </div>
                  <span className="font-medium text-gray-800">
                    {swapDirection === "nativeToToken" ? nativeTokenSymbol : "mUSD"}
                  </span>
                </button>
              </div>
              <div className="mt-2 text-sm text-gray-500">
                Balance: {swapDirection === "nativeToToken" ? nativeBalance : tokenBalance} <span 
                  className="text-purple-600 font-medium cursor-pointer hover:text-purple-700"
                  onClick={() => setSwapAmount(swapDirection === "nativeToToken" ? nativeBalance : tokenBalance)}
                >Max</span>
              </div>
            </div>

            {/* Swap Direction Toggle */}
            <div className="flex justify-center">
              <button
                onClick={() => {
                  console.log("Toggle button clicked, current direction:", swapDirection);
                  const newDirection = swapDirection === "nativeToToken" ? "tokenToNative" : "nativeToToken";
                  console.log("New direction:", newDirection);
                  setSwapDirection(newDirection);
                  setSwapAmount("");
                  setQuote("0");
                  setError(null);
                }}
                className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center hover:bg-gray-300 transition-colors"
              >
                <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                </svg>
              </button>
            </div>

            {/* Buy Section */}
            <div className="p-4 bg-white/90 border border-gray-300 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-600 font-medium">Buy</span>
              </div>
              <div className="flex items-center justify-between">
                <input
                  type="text"
                  value={quote}
                  readOnly
                  placeholder="0"
                  className="text-2xl font-semibold bg-transparent border-none outline-none text-gray-800 placeholder-gray-400"
                />
                <button className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center">
                    {swapDirection === "nativeToToken" ? (
                      <Image 
                        src="/usdc.svg" 
                        alt="mUSD"
                        width={24}
                        height={24}
                        className="w-6 h-6"
                      />
                    ) : (
                      <Image 
                        src={supportedChainId === 11155111 ? "/eth.svg" : "/monad.svg"} 
                        alt={nativeTokenSymbol}
                        width={24}
                        height={24}
                        className="w-6 h-6"
                      />
                    )}
                  </div>
                  <span className="font-medium text-gray-800">
                    {swapDirection === "nativeToToken" ? "mUSD" : nativeTokenSymbol}
                  </span>
                </button>
              </div>
              <div className="mt-2 text-sm text-gray-500">
                Balance: {swapDirection === "nativeToToken" ? tokenBalance : nativeBalance}
              </div>
            </div>
          </div>

          {/* Swap Button */}
          <button
            onClick={handleSwap}
            disabled={isSwapping || !swapAmount || parseFloat(swapAmount) <= 0}
            className={`w-full h-10 px-4 text-[16px] font-semibold flex items-center justify-center rounded-xl transition-colors ${
              isSwapping || !swapAmount || parseFloat(swapAmount) <= 0
                ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                : 'bg-button-primary text-white hover:opacity-90'
            }`}
          >
            {isSwapping ? "Swapping..." : "Swap"}
          </button>

          {/* Transaction Hash */}
          {swapTxHash && (
            <div ref={swapAlertRef} className="p-3 bg-green-900/20 border border-green-500 rounded text-center">
              <p className="text-[16px] text-black">Swap successful via Smart Account!</p>
              <a
                href={`${getExplorerUrl(supportedChainId)}/tx/${swapTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-gray-600 hover:text-gray-700 underline mt-2 inline-block"
              >
                View Transaction →
              </a>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-900/20 border border-red-500 rounded">
              <p className="text-[16px] text-red-500 font-semibold">Error:</p>
              <p className="text-[16px] text-red-400 mt-1">{error}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
