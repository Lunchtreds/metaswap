"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useAccount } from "wagmi";
import { createMetaMaskSmartAccount, deploySmartAccount } from "@/config/smartAccount";
import { getChainName, getExplorerUrl } from "@/lib/utils";
import { getTestTokenAddress } from "@/abi/contracts";
import { createPublicClient, createWalletClient, http, custom, parseEther, formatEther } from "viem";
import { monadTestnet } from "@/config/wagmi";
import { sepolia } from "wagmi/chains";
import { TestTokenABI } from "@/abi/TestTokenABI";
import Image from "next/image";

export function SmartAccountInfo() {
  const { chainId, address, isConnected } = useAccount();
  
  // Only use supported chains (10143: Monad, 11155111: Sepolia)
  const supportedChainId = chainId === 10143 || chainId === 11155111 ? chainId : null;
  
  const [smartAccountAddress, setSmartAccountAddress] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isDeployed, setIsDeployed] = useState(false);
  const [deployTxHash, setDeployTxHash] = useState("");
  const [currentChainId, setCurrentChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Deposit states
  const [selectedToken, setSelectedToken] = useState<string>("native");
  const [depositAmount, setDepositAmount] = useState("");
  const [isDepositing, setIsDepositing] = useState(false);
  const [depositTxHash, setDepositTxHash] = useState("");
  const [isTokenDropdownOpen, setIsTokenDropdownOpen] = useState(false);
  const depositAlertRef = useRef<HTMLDivElement>(null);
  
  // EOA Balance state
  const [eoaBalance, setEoaBalance] = useState("0");

  // Available tokens based on network
  const availableTokens = [
    {
      id: "native",
      name: supportedChainId === 10143 ? "MON" : supportedChainId === 11155111 ? "ETH" : "Select Network",
      symbol: supportedChainId === 10143 ? "MON" : supportedChainId === 11155111 ? "ETH" : "N/A",
      icon: supportedChainId === 10143 ? "/monad.svg" : supportedChainId === 11155111 ? "/eth.svg" : "/eth.svg"
    },
    {
      id: "mUSD",
      name: "MonadUSD",
      symbol: "mUSD",
      icon: "/usdc.svg"
    }
  ];

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isTokenDropdownOpen) {
        const target = event.target as HTMLElement;
        if (!target.closest('.token-dropdown')) {
          setIsTokenDropdownOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isTokenDropdownOpen]);

  // Close deposit alert when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (depositTxHash && depositAlertRef.current) {
        const target = event.target as HTMLElement;
        if (!depositAlertRef.current.contains(target)) {
          setDepositTxHash("");
        }
      }
    };

    if (depositTxHash) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [depositTxHash]);

  // Load EOA balance based on selected token
  const loadEoaBalance = useCallback(async () => {
    if (!address || !supportedChainId) return;

    try {
      const provider = window.ethereum;
      if (!provider) return;

      const chain = supportedChainId === 11155111 ? sepolia : monadTestnet;
      const publicClient = createPublicClient({
        chain,
        transport: http(),
      });

      if (selectedToken === "native") {
        // Load native token balance (ETH/MON)
        const balance = await publicClient.getBalance({
          address: address as `0x${string}`,
        });
        setEoaBalance(formatEther(balance));
      } else if (selectedToken === "mUSD") {
        // Load mUSD token balance
        const testTokenAddress = getTestTokenAddress(supportedChainId);
        if (!testTokenAddress) {
          setEoaBalance("0");
          return;
        }

        const balance = await publicClient.readContract({
          address: testTokenAddress as `0x${string}`,
          abi: TestTokenABI.abi,
          functionName: "balanceOf",
          args: [address as `0x${string}`],
        });

        setEoaBalance(formatEther(balance as bigint));
      }
    } catch (error) {
      console.error("Error loading EOA balance:", error);
    }
  }, [address, supportedChainId, selectedToken]);

  // Load EOA balance when component mounts or address changes
  useEffect(() => {
    loadEoaBalance();
  }, [loadEoaBalance]);

  // Reload balance when selectedToken changes
  useEffect(() => {
    if (selectedToken) {
      loadEoaBalance();
    }
  }, [selectedToken, loadEoaBalance]);

  const handleInit = useCallback(async () => {
    if (!supportedChainId) {
      setError("Please connect wallet and select a network!");
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const { smartAccount, publicClient } = await createMetaMaskSmartAccount(supportedChainId);
      const sa = await smartAccount.getAddress();
      
      const code = await publicClient.getCode({ address: sa });
      const deployed = code && code !== "0x";
      setIsDeployed(deployed || false);
      
      setSmartAccountAddress(sa);
      setCurrentChainId(supportedChainId);
      
    } catch (err: unknown) {
      const error = err as Error;
      const errorMsg = error.message || String(err);
      setError(errorMsg);
      console.error("Init error:", err);
    } finally {
      setIsCreating(false);
    }
  }, [supportedChainId]);


  const handleDeploy = async () => {
    if (!smartAccountAddress) {
      setError("Please initialize Smart Account first!");
      return;
    }

    if (!supportedChainId) {
      setError("Chain ID not found!");
      return;
    }

    setIsDeploying(true);
    setError(null);

    try {
      const result = await deploySmartAccount(supportedChainId);
      
      if (result.alreadyDeployed) {
        setIsDeployed(true);
      } else {
        setIsDeployed(true);
        setDeployTxHash(result.txHash || "");
      }
    } catch (err: unknown) {
      const error = err as Error;
      const errorMsg = error.message || String(err);
      setError(errorMsg);
      console.error("Deploy error:", err);
    } finally {
      setIsDeploying(false);
    }
  };

  const handleDeposit = async () => {
    if (!smartAccountAddress) {
      setError("Please initialize Smart Account first!");
      return;
    }

    if (!depositAmount || parseFloat(depositAmount) <= 0) {
      setError("Please enter a valid amount");
      return;
    }

    if (!supportedChainId) {
      setError("Chain ID not found!");
      return;
    }

    setIsDepositing(true);
    setError(null);
    setDepositTxHash("");

    try {
      const provider = window.ethereum;
      if (!provider) throw new Error("Wallet not found");

      const chain = supportedChainId === 11155111 ? sepolia : monadTestnet;
      const walletAddress = address as `0x${string}`;

      const walletClient = createWalletClient({
        account: walletAddress,
        chain,
        transport: custom(provider),
      });

      const publicClient = createPublicClient({
        chain,
        transport: http(),
      });

      let hash: string;

      if (selectedToken === "native") {
        // Deposit native token (MON/ETH)
        hash = await walletClient.sendTransaction({
          to: smartAccountAddress as `0x${string}`,
          value: parseEther(depositAmount),
        });
      } else {
        // Deposit ERC20 token (mUSD)
        const testTokenAddress = getTestTokenAddress(supportedChainId);
        if (!testTokenAddress) {
          throw new Error("TestToken not deployed on this network");
        }
          
        hash = await walletClient.writeContract({
          address: testTokenAddress as `0x${string}`,
          abi: TestTokenABI.abi,
          functionName: "transfer",
          args: [smartAccountAddress as `0x${string}`, parseEther(depositAmount)],
        });
      }

      setDepositTxHash(hash);

      // Wait for transaction
      await publicClient.waitForTransactionReceipt({
        hash: hash as `0x${string}`,
        timeout: 60_000,
      });

      setDepositAmount("");
      
    } catch (err: unknown) {
      const error = err as Error;
      const errorMsg = error.message || String(err);
      setError(`Deposit failed: ${errorMsg}`);
      console.error("Deposit error:", err);
    } finally {
      setIsDepositing(false);
    }
  };


  // Auto-initialize Smart Account when component mounts or chainId changes
  useEffect(() => {
    if (isConnected && supportedChainId) {
      // Reset state when chainId changes
      setSmartAccountAddress("");
      setIsDeployed(false);
      setDeployTxHash("");
      setDepositTxHash("");
      setError(null);
      
      // Re-initialize with new chainId
      handleInit();
    }
  }, [isConnected, supportedChainId, handleInit]);

  if (!isConnected) {
    return null;
  }

  return (
    <div className="p-7 rounded-xl border border-gray-700 bg-secondary-background">
      <h3 className="text-[18px] font-bold mb-4 text-gray-800">
        Fund Your Smart Account
      </h3>
      
      
      {!smartAccountAddress ? (
        <div>
          <p className="text-gray-800 mb-4">
            <strong>Step 1:</strong> Initialize Smart Account (counterfactual address)
          </p>
          {!supportedChainId && (
            <div className="mb-3 p-3 bg-yellow-900/20 border border-yellow-500 rounded">
              <p className="text-[16px] text-yellow-400">⚠️ Please select a network first</p>
            </div>
          )}
          <button
            onClick={handleInit}
            disabled={isCreating || !supportedChainId}
            className={`h-10 px-4 text-[16px] font-semibold flex items-center justify-center rounded-xl transition-colors ${
              isCreating || !supportedChainId
                ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                : 'bg-button-primary text-white hover:opacity-90'
            }`}
          >
            {isCreating ? "Creating..." : "Initialize Smart Account"}
          </button>
          {error && (
            <div className="mt-3 p-3 bg-red-900/20 border border-red-500 rounded">
              <p className="text-[16px] text-red-500 font-semibold">Error:</p>
              <p className="text-[16px] text-red-400 mt-1">{error}</p>
            </div>
          )}
        </div>
      ) : (
        <div>
          {/* Address Row */}
          <div className="mb-3">
            <div className="flex items-center justify-between">
              <span className="text-gray-800 text-[16px]">Address:</span>
              <div className="flex items-center gap-2">
                <span className="text-gray-800 text-[16px] font-mono">{smartAccountAddress}</span>
                {isDeployed ? (
                  <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">Deployed</span>
                ) : (
                  <span className="px-2 py-1 text-xs bg-yellow-100 text-yellow-800 rounded-full">Counterfactual</span>
                )}
              </div>
            </div>
          </div>
          

          {!isDeployed && (
            <div className="space-y-3 mb-4">
              <p className="text-gray-800 text-[16px]">
                <strong>Step 2:</strong> Deploy Smart Account to {getChainName(currentChainId)}
              </p>
              <button
                onClick={handleDeploy}
                disabled={isDeploying}
                className={`w-full h-10 px-4 text-[16px] font-semibold flex items-center justify-center rounded-xl transition-colors ${
                  isDeploying
                    ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                    : 'bg-button-primary text-white hover:opacity-90'
                }`}
              >
                {isDeploying ? "Deploying..." : "Deploy Smart Account"}
              </button>
              <p className="text-xs text-gray-800 opacity-60">
                💡 Deployed via standard transaction. EOA wallet pays gas.
              </p>
            </div>
          )}

          {isDeployed && deployTxHash && (
            <div className="mb-4">
              <a
                href={`${getExplorerUrl(currentChainId)}/tx/${deployTxHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:text-blue-300 underline text-[16px]"
              >
                View Transaction →
              </a>
            </div>
          )}

          {/* Deposit to Smart Account */}
          <div className="mt-6 pt-6 border-t border-gray-700">
            
            {/* Row: Token, Amount and Deposit */}
            <div className="grid grid-cols-3 gap-3 mb-3">
               {/* Token Selector */}
               <div className="relative token-dropdown">
                 <div className="flex justify-between items-center mb-2">
                   <label className="text-sm text-gray-400">Token</label>
                   <span className="text-xs text-gray-500 font-bold">
                     {parseFloat(eoaBalance).toFixed(2)}
                   </span>
                 </div>
                 <button
                   onClick={() => setIsTokenDropdownOpen(!isTokenDropdownOpen)}
                   className="w-full h-10 px-3 bg-button-inactive border border-gray-300 rounded-xl text-gray-800 text-[16px] font-semibold flex items-center justify-between hover:bg-gray-100 transition-colors shadow-md"
                 >
                   <div className="flex items-center gap-2">
                     <Image
                       src={availableTokens.find(t => t.id === selectedToken)?.icon || "/eth.svg"}
                       alt={availableTokens.find(t => t.id === selectedToken)?.symbol || "Token"}
                       width={20}
                       height={20}
                       className="w-5 h-5"
                     />
                     <span>{availableTokens.find(t => t.id === selectedToken)?.symbol || "Select Token"}</span>
                   </div>
                   <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                     <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                   </svg>
                 </button>
                 
                 {/* Token Dropdown */}
                 {isTokenDropdownOpen && (
                   <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-300 rounded-xl shadow-lg z-50">
                     {availableTokens.map((token) => (
                       <button
                         key={token.id}
                         onClick={() => {
                           setSelectedToken(token.id);
                           setIsTokenDropdownOpen(false);
                         }}
                         className={`w-full h-10 px-3 text-left text-[16px] font-semibold flex items-center hover:bg-gray-100 transition-colors ${
                           selectedToken === token.id ? 'bg-gray-100' : ''
                         }`}
                       >
                         <div className="flex items-center gap-2">
                           <Image
                             src={token.icon}
                             alt={token.symbol}
                             width={20}
                             height={20}
                             className="w-5 h-5"
                           />
                           <span className="text-gray-800">{token.symbol}</span>
                         </div>
                       </button>
                     ))}
                   </div>
                 )}
               </div>
              {/* Amount Input */}
              <div>
                <label className="block text-sm text-gray-400 mb-2">Amount</label>
                <input
                  type="text"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="0.0"
                  className="w-full h-10 px-3 bg-button-inactive border border-gray-300 rounded-xl text-gray-800 placeholder-gray-400 text-[16px] font-semibold focus:outline-none focus:border-gray-400 shadow-md"
                />
              </div>

              {/* Deposit Button */}
              <div className="flex items-end">
                <button
                  onClick={handleDeposit}
                  disabled={isDepositing || !depositAmount}
                  className={`w-full h-10 px-4 text-[16px] font-semibold flex items-center justify-center rounded-xl transition-colors ${
                    isDepositing || !depositAmount
                      ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                      : 'bg-button-primary text-white hover:opacity-90'
                  }`}
                >
                  {isDepositing ? "Depositing..." : "Deposit"}
                </button>
              </div>
            </div>

            {/* Transaction Hash */}
            {depositTxHash && (
              <div ref={depositAlertRef} className="p-3 bg-green-900/20 border border-green-500 rounded text-center">
                <p className="text-[16px] text-black">Deposit successful!</p>
                <a
                  href={`${getExplorerUrl(currentChainId)}/tx/${depositTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-gray-600 hover:text-gray-700 underline mt-2 inline-block"
                >
                  View Transaction →
                </a>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-3 p-3 bg-red-900/20 border border-red-500 rounded">
              <p className="text-[16px] text-red-500 font-semibold">Error:</p>
              <p className="text-[16px] text-red-400 mt-1">{error}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

