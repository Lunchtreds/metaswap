"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { useState, useEffect, useRef } from "react";
import { formatAddress, getExplorerUrl } from "@/lib/utils";
import { ABIs, getTestTokenAddress } from "@/abi/contracts";
import { createWalletClient, custom, encodeFunctionData } from "viem";
import { sepolia } from "wagmi/chains";
import { monadTestnet } from "@/config/wagmi";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Header() {
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const pathname = usePathname();
  const [isWalletDropdownOpen, setIsWalletDropdownOpen] = useState(false);
  const [isNetworkDropdownOpen, setIsNetworkDropdownOpen] = useState(false);
  const [isFauceting, setIsFauceting] = useState(false);
  const [faucetTxHash, setFaucetTxHash] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const networkDropdownRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  const displayAddress = address;
  const rawChainId = chainId;
  // Only use supported chains (10143: Monad, 11155111: Sepolia)
  const displayChainId = rawChainId === 10143 || rawChainId === 11155111 ? rawChainId : null;

  const networks = [
    { id: 10143, name: 'Monad Testnet', icon: '/monad.svg' },
    { id: 11155111, name: 'Sepolia', icon: '/eth.svg' },
  ];

  const currentNetwork = networks.find(n => n.id === displayChainId) || networks[0];

  // Đóng dropdown khi click bên ngoài
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsWalletDropdownOpen(false);
      }
      if (networkDropdownRef.current && !networkDropdownRef.current.contains(event.target as Node)) {
        setIsNetworkDropdownOpen(false);
      }
    };

    if (isWalletDropdownOpen || isNetworkDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isWalletDropdownOpen, isNetworkDropdownOpen]);

  // Close alert when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (faucetTxHash && alertRef.current) {
        const target = event.target as HTMLElement;
        if (!alertRef.current.contains(target)) {
          setFaucetTxHash("");
        }
      }
    };

    if (faucetTxHash) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [faucetTxHash]);

  const handleSwitchChain = async (targetChainId: number) => {
    setIsNetworkDropdownOpen(false);
    try {
      // Dùng window.ethereum cho MetaMask Extension
      if (window.ethereum) {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: `0x${targetChainId.toString(16)}` }],
        });
      }
    } catch (error: unknown) {
      // Nếu chain chưa có trong wallet (error 4902), tự động add
      const err = error as { code?: number };
      if (err?.code === 4902) {
        const chainConfigs: Record<number, {
          chainId: string;
          chainName: string;
          nativeCurrency: { name: string; symbol: string; decimals: number };
          rpcUrls: string[];
          blockExplorerUrls: string[];
        }> = {
          10143: {
            chainId: '0x279f',
            chainName: 'Monad Testnet',
            nativeCurrency: { name: 'Monad', symbol: 'MON', decimals: 18 },
            rpcUrls: ['https://testnet-rpc.monad.xyz'],
            blockExplorerUrls: ['https://testnet.monadexplorer.com']
          },
          11155111: {
            chainId: '0xaa36a7',
            chainName: 'Sepolia Testnet',
            nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://ethereum-sepolia.publicnode.com'],
            blockExplorerUrls: ['https://sepolia.etherscan.io']
          }
        };
        
        try {
          await window.ethereum?.request({
            method: 'wallet_addEthereumChain',
            params: [chainConfigs[targetChainId]],
          });
        } catch (addError) {
          console.error('Failed to add chain:', addError);
        }
      }
    }
  };

  const copyAddress = () => {
    if (displayAddress) {
      navigator.clipboard.writeText(displayAddress);
      // Có thể thêm toast notification ở đây
    }
  };

  // Faucet function
  const handleFaucet = async () => {
    if (!isConnected || !displayChainId) {
      alert("Please connect wallet and select a supported network!");
      return;
    }

    setIsFauceting(true);
    try {
      const testTokenAddress = getTestTokenAddress(displayChainId);
      if (!testTokenAddress) {
        throw new Error("TestToken not deployed on this network");
      }

      const provider = window.ethereum;
      if (!provider) {
        throw new Error("MetaMask not found");
      }

      const chain = displayChainId === 11155111 ? sepolia : monadTestnet;
      const walletClient = createWalletClient({
        account: address as `0x${string}`,
        chain,
        transport: custom(provider),
      });

      // Encode faucet function call
      const faucetData = encodeFunctionData({
        abi: ABIs.TestToken,
        functionName: "faucet",
        args: [],
      });

      // Send transaction
      const hash = await walletClient.sendTransaction({
        to: testTokenAddress as `0x${string}`,
        data: faucetData,
        value: BigInt(0),
      });

      setFaucetTxHash(hash);
      } catch (error: unknown) {
      console.error("Faucet error:", error);
      alert(`Faucet failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsFauceting(false);
    }
  };

  return (
    <header className="w-full bg-primary-background border-b border-gray-700 shadow-xl">
      <div className="max-w-[90%] mx-auto py-5 px-8 flex items-center">
        {/* Logo */}
        <Link href="/" className="flex items-center hover:opacity-80 transition-opacity">
          <span className="text-black font-bold text-[32px] tracking-tight leading-none">
            MetaSwap
          </span>
        </Link>

        {/* Navigation */}
        <nav className="flex gap-4 ml-8">
          <Link 
            href="/"
            className={`h-10 text-[16px] transition-all duration-200 font-semibold px-4 flex items-center justify-center rounded-xl focus:outline-none shadow-md border ${
              pathname === '/' 
                ? 'text-white bg-button-primary border-button-primary/20' 
                : 'text-gray-800 bg-white/90 border-gray-300 hover:bg-white hover:border-gray-400'
            }`}
          >
            Smart Account
          </Link>
          <Link 
            href="/swap"
            className={`h-10 text-[16px] transition-all duration-200 font-semibold px-4 flex items-center justify-center rounded-xl focus:outline-none shadow-md border ${
              pathname === '/swap' 
                ? 'text-white bg-button-primary border-button-primary/20' 
                : 'text-gray-800 bg-white/90 border-gray-300 hover:bg-white hover:border-gray-400'
            }`}
          >
            Swap
          </Link>
          <Link 
            href="/envio"
            className={`h-10 text-[16px] transition-all duration-200 font-semibold px-4 flex items-center justify-center rounded-xl focus:outline-none shadow-md border ${
              pathname === '/envio' 
                ? 'text-white bg-button-primary border-button-primary/20' 
                : 'text-gray-800 bg-white/90 border-gray-300 hover:bg-white hover:border-gray-400'
            }`}
          >
            Envio Dashboard
          </Link>
        </nav>

        {/* Right Section */}
        <div className="ml-auto flex items-center gap-4">
          {isConnected && (
            <div className="relative" ref={networkDropdownRef}>
              <button
                onClick={() => setIsNetworkDropdownOpen(!isNetworkDropdownOpen)}
                className="h-10 w-[185px] px-[10px] text-[16px] bg-white/90 backdrop-blur-sm border border-gray-300 rounded-xl text-gray-800 hover:bg-white hover:border-gray-400 transition-all duration-200 shadow-md flex items-center gap-2"
              >
                <Image 
                  src={currentNetwork.icon} 
                  alt={currentNetwork.name} 
                  width={20} 
                  height={20}
                  className="w-5 h-5"
                />
                <span>{currentNetwork.name}</span>
                <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isNetworkDropdownOpen && (
                <div className="absolute right-0 mt-2 w-full bg-white/95 backdrop-blur-md rounded-xl shadow-2xl border border-gray-300 overflow-hidden z-50">
                  {networks.map((network) => (
                    <button
                      key={network.id}
                      onClick={() => handleSwitchChain(network.id)}
                      className={`w-full h-10 px-4 text-[16px] flex items-center gap-3 hover:bg-gray-100 transition-colors ${
                        network.id === displayChainId ? 'bg-gray-100' : ''
                      }`}
                    >
                      <Image 
                        src={network.icon} 
                        alt={network.name} 
                        width={20} 
                        height={20}
                        className="w-5 h-5"
                      />
                      <span className="text-gray-800">{network.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          
          <button
            onClick={handleFaucet}
            disabled={isFauceting}
            className={`h-10 text-[16px] transition-all duration-200 font-semibold px-4 flex items-center justify-center rounded-xl focus:outline-none shadow-md border ${
              isFauceting
                ? 'bg-button-inactive text-gray-800 cursor-not-allowed'
                : 'text-white bg-button-primary border-button-primary/20 hover:opacity-90'
            }`}
          >
            {isFauceting ? "Minting..." : "Faucet"}
          </button>
          
          {!isConnected ? (
            <button
              onClick={() => connect({ connector: connectors[0] })}
              className="h-10 px-6 text-[16px] bg-button-primary text-white font-semibold rounded-xl hover:opacity-90 transition-all duration-200 shadow-md flex items-center justify-center border border-button-primary/20"
            >
              Connect Wallet
            </button>
          ) : displayAddress ? (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setIsWalletDropdownOpen(!isWalletDropdownOpen)}
                className="h-10 px-4 text-[16px] bg-button-primary text-white rounded-xl hover:opacity-90 transition-all duration-200 shadow-md flex items-center justify-center border border-button-primary/20"
              >
                <span className="font-mono text-sm font-bold">{formatAddress(displayAddress)}</span>
              </button>
              
              {isWalletDropdownOpen && (
                <div className="absolute right-0 mt-2 w-[180px] bg-white/95 backdrop-blur-md rounded-xl shadow-2xl border border-gray-300 overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[16px] text-gray-800 font-mono">{formatAddress(displayAddress)}</span>
                      <button
                        onClick={copyAddress}
                        className="p-1 hover:bg-gray-200 rounded transition-colors duration-200"
                        title="Copy"
                      >
                        <svg className="w-4 h-4 text-gray-500 hover:text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="px-1.5 py-1.5">
                    <button
                      onClick={() => {
                        disconnect();
                        setIsWalletDropdownOpen(false);
                      }}
                      className="w-full h-8 px-4 text-[16px] bg-red-500/90 hover:bg-red-600 text-white font-semibold rounded-xl transition-all duration-200 flex items-center justify-center border border-red-500/20"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => disconnect()}
              className="h-10 px-6 text-[16px] bg-red-500 text-white font-semibold rounded-xl hover:bg-red-600 transition-all duration-200 shadow-md flex items-center justify-center border border-red-500/20"
            >
              Disconnect
            </button>
          )}
        </div>
      </div>
      
      {/* Faucet Success Alert */}
      {faucetTxHash && (
        <div ref={alertRef} className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50 w-96">
          <div className="p-3 bg-green-900/20 border border-green-500 rounded text-center">
            <p className="text-[16px] text-black">Faucet successful!</p>
            <a
              href={`${getExplorerUrl(displayChainId)}/tx/${faucetTxHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-gray-600 hover:text-gray-700 underline mt-2 inline-block"
            >
              View Transaction →
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
