// Global state
const USDT_TOKEN_BSC = {
    name: 'Tether USDt',
    symbol: 'USDT',
    address: '0x55d398326f99059fF775485246999027B3197955',
    chainId: 56,
    decimals: 18,
    logoURI: 'https://s2.coinmarketcap.com/static/img/coins/64x64/825.png'
};

let provider = null;
let signer = null;
let userAddress = null;
const fromToken = USDT_TOKEN_BSC;
let slippageTolerance = "Auto";
let bestRoute = null;
let swapDetails = null;

// Contract addresses and ABIs
const DIAM = "0x1FA0f5ed24a1a2b43741E88F8FEc19633e67082B";
const V2_FACTORY = "0xca143ce32fe78f1f7019d7d551a6402fc5350c73";
const V2_ROUTER = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
const V3_FACTORY = "0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865";
const V3_ROUTER = "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4";
const V3_QUOTER = "0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997";
const FEE_TIERS = [100, 500, 2500, 10000];

const INTERMEDIATE_TOKENS = [
    "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
    "0x55d398326f99059fF775485246999027B3197955",
    "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
    "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56",
    "0x1FA0f5ed24a1a2b43741E88F8FEc19633e67082B"
];

const STABLE_ADDRESSES = [
    "0x55d398326f99059fF775485246999027B3197955",
    "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
    "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56"
].map(addr => addr.toLowerCase());

// ABIs
const ERC20_ABI = [
    "function approve(address spender, uint256 value) external returns (bool)",
    "function allowance(address owner, address spender) external view returns (uint256)",
    "function decimals() external view returns (uint8)",
    "function balanceOf(address account) external view returns (uint256)",
    "function symbol() external view returns (string)",
    "function name() external view returns (string)"
];

const V2_FACTORY_ABI = [
    "function getPair(address tokenA, address tokenB) external view returns (address)"
];

const V2_PAIR_ABI = [
    "function getReserves() external view returns (uint112,uint112,uint32)"
];

const V2_ROUTER_ABI = [
    "function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts)",
    "function swapExactTokensForTokens(uint amountIn,uint amountOutMin,address[] calldata path,address to,uint deadline) external returns (uint[] memory amounts)"
];

const V3_FACTORY_ABI = [
    "function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address)"
];

const V3_POOL_ABI = [
    "function liquidity() external view returns (uint128)",
    "function token0() external view returns (address)",
    "function token1() external view returns (address)",
    "function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)"
];

const QUOTER_V3_ABI = [
    "function quoteExactInput(bytes path, uint256 amountIn) external view returns (uint256 amountOut)"
];

const SMART_ROUTER_ABI = [
    {
        "name": "pull",
        "type": "function",
        "inputs": [
            { "name": "token", "type": "address" },
            { "name": "value", "type": "uint256" }
        ],
        "outputs": [],
        "stateMutability": "payable"
    },
    {
        "name": "swapExactTokensForTokens",
        "type": "function",
        "inputs": [
            { "name": "amountIn", "type": "uint256" },
            { "name": "amountOutMin", "type": "uint256" },
            { "name": "path", "type": "address[]" },
            { "name": "to", "type": "address" }
        ],
        "outputs": [{ "name": "amountOut", "type": "uint256" }],
        "stateMutability": "payable"
    },
    {
        "name": "exactInput",
        "type": "function",
        "inputs": [{
            "components": [
                { "name": "path", "type": "bytes" },
                { "name": "recipient", "type": "address" },
                { "name": "amountIn", "type": "uint256" },
                { "name": "amountOutMinimum", "type": "uint256" }
            ],
            "name": "params",
            "type": "tuple"
        }],
        "outputs": [{ "name": "amountOut", "type": "uint256" }],
        "stateMutability": "payable"
    },
    {
        "name": "multicall",
        "type": "function",
        "inputs": [
            { "name": "data", "type": "bytes[]" }
        ],
        "outputs": [{ "name": "results", "type": "bytes[]" }],
        "stateMutability": "payable"
    }
];

// Utility functions
function formatBalance(balance) {
    const num = Number(balance);
    if (num === 0) return "0";
    if (num < 0.0001) return "< 0.0001";
    return num.toFixed(4);
}

function formatQuoteOutput(quote) {
    if (!quote) return "0.0";
    const num = Number(quote);
    if (num === 0) return "0.0";
    
    if (num >= 1000000) {
        return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
    } else if (num >= 1000) {
        return num.toLocaleString('en-US', { maximumFractionDigits: 4 });
    } else {
        return num.toFixed(6);
    }
}

function showError(message) {
    const errorEl = document.getElementById('errorMessage');
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
    setTimeout(() => errorEl.classList.add('hidden'), 5000);
}

function showStatus(message, type = 'info') {
    const statusEl = document.getElementById('statusMessage');
    statusEl.textContent = message;
    statusEl.className = `status-message ${type}`;
    statusEl.classList.remove('hidden');
}

function hideStatus() {
    document.getElementById('statusMessage').classList.add('hidden');
}

function calculateAutoSlippage() {
    return 0.5; // USDT to DIAM - standard auto slippage
}

function getCurrentSlippage() {
    if (slippageTolerance === "Auto") {
        return calculateAutoSlippage();
    }
    return Number(slippageTolerance);
}

// Web3 connection functions
async function connectWallet() {
    try {
        if (typeof window.ethereum === 'undefined') {
            throw new Error('MetaMask is not installed');
        }

        await window.ethereum.request({ method: 'eth_requestAccounts' });
        
        provider = new ethers.BrowserProvider(window.ethereum);
        signer = await provider.getSigner();
        userAddress = await signer.getAddress();

        // Switch to BSC if needed
        try {
            await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: '0x38' }], // BSC Mainnet
            });
        } catch (switchError) {
            if (switchError.code === 4902) {
                await window.ethereum.request({
                    method: 'wallet_addEthereumChain',
                    params: [{
                        chainId: '0x38',
                        chainName: 'Binance Smart Chain',
                        nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
                        rpcUrls: ['https://bsc-dataseed1.binance.org/'],
                        blockExplorerUrls: ['https://bscscan.com/']
                    }]
                });
            }
        }

        updateWalletUI();
        try { await loadBalances(); } catch {}
        showStatus('Wallet connected successfully!', 'success');
    } catch (error) {
        console.error('Connection failed:', error);
        showError(error.message || 'Failed to connect wallet');
    }
}

function disconnectWallet() {
    provider = null;
    signer = null;
    userAddress = null;
    updateWalletUI();
    document.getElementById('fromBalance').textContent = 'Balance: 0.0000';
    document.getElementById('toBalance').textContent = 'Balance: 0.0000 DIAM';
    document.getElementById('amountIn').value = '';
    document.getElementById('quoteOut').value = '0.0';
    hideStatus();
}

function updateWalletUI() {
    const addressEl = document.getElementById('walletAddress');
    const disconnectBtn = document.getElementById('disconnectBtn');
    const actionBtn = document.getElementById('actionBtn');

    if (userAddress) {
        addressEl.textContent = `${userAddress.slice(0, 6)}...${userAddress.slice(-4)}`;
        disconnectBtn.classList.remove('hidden');
        updateActionButton();
    } else {
        addressEl.textContent = '';
        disconnectBtn.classList.add('hidden');
        actionBtn.textContent = 'Connect Wallet';
        actionBtn.className = 'btn-connect';
        actionBtn.onclick = connectWallet;
    }
}

function updateActionButton() {
    const actionBtn = document.getElementById('actionBtn');
    const amountIn = document.getElementById('amountIn').value;

    if (!userAddress) {
        actionBtn.textContent = 'Connect Wallet';
        actionBtn.className = 'btn-connect';
        actionBtn.onclick = connectWallet;
    } else if (!amountIn || Number(amountIn) <= 0) {
        actionBtn.textContent = 'Enter an amount';
        actionBtn.className = 'btn-disabled';
        actionBtn.onclick = null;
    } else {
        actionBtn.textContent = 'Smart Router Swap';
        actionBtn.className = 'btn-swap';
        actionBtn.onclick = executeSwap;
    }
}

// Balance loading functions
async function loadBalances() {
    if (!provider || !userAddress) return;

    try {
        document.getElementById('refreshBalance').style.opacity = '0.5';
        
        const fromTokenContract = new ethers.Contract(fromToken.address, ERC20_ABI, provider);
        const diamTokenContract = new ethers.Contract(DIAM, ERC20_ABI, provider);

        const [fromDecimals, fromBalance, diamBalance] = await Promise.all([
            fromTokenContract.decimals(),
            fromTokenContract.balanceOf(userAddress),
            diamTokenContract.balanceOf(userAddress)
        ]);

        const formattedFromBalance = ethers.formatUnits(fromBalance, fromDecimals);
        const formattedDiamBalance = ethers.formatUnits(diamBalance, 18);

        document.getElementById('fromBalance').textContent = `Balance: ${formatBalance(formattedFromBalance)} ${fromToken.symbol}`;
        document.getElementById('toBalance').textContent = `Balance: ${formatBalance(formattedDiamBalance)} DIAM`;

        // Show MAX button if balance > 0
        const maxBtn = document.getElementById('maxBtn');
        if (Number(formattedFromBalance) > 0) {
            maxBtn.classList.remove('hidden');
        } else {
            maxBtn.classList.add('hidden');
        }

        fromToken.balance = formattedFromBalance;
        fromToken.decimals = Number(fromDecimals);

    } catch (error) {
        console.error('Failed to load balances:', error);
        showError('Failed to load balances');
    } finally {
        document.getElementById('refreshBalance').style.opacity = '1';
    }
}

// Route finding functions
async function findDirectPool(tokenA, tokenB) {
    if (!provider) return { exists: false };

    try {
        const v3Factory = new ethers.Contract(V3_FACTORY, V3_FACTORY_ABI, provider);
        const v2Factory = new ethers.Contract(V2_FACTORY, V2_FACTORY_ABI, provider);

        // Check V3 pools first
        for (const fee of FEE_TIERS) {
            try {
                const poolAddr = await v3Factory.getPool(tokenA, tokenB, fee);
                if (poolAddr !== ethers.ZeroAddress) {
                    const pool = new ethers.Contract(poolAddr, V3_POOL_ABI, provider);
                    const liquidity = await pool.liquidity();
                    if (liquidity > 0n) {
                        return { exists: true, pool: poolAddr, version: "v3", fee };
                    }
                }
            } catch (e) {
                continue;
            }
        }

        // Check V2 pool
        try {
            const pair = await v2Factory.getPair(tokenA, tokenB);
            if (pair !== ethers.ZeroAddress) {
                const pairContract = new ethers.Contract(pair, V2_PAIR_ABI, provider);
                const reserves = await pairContract.getReserves();
                if (reserves[0] > 0n && reserves[1] > 0n) {
                    return { exists: true, pool: pair, version: "v2" };
                }
            }
        } catch (e) {
            // Continue to return false
        }

        return { exists: false };
    } catch (error) {
        console.error('Error finding pool:', error);
        return { exists: false };
    }
}

async function getHopQuote(tokenIn, tokenOut, amountIn, version, fee = null) {
    if (!provider) return 0n;

    try {
        if (version === "v3" && fee) {
            const quoter = new ethers.Contract(V3_QUOTER, QUOTER_V3_ABI, provider);
            const path = encodeV3Path([tokenIn, tokenOut], [fee]);
            return await quoter.quoteExactInput(path, amountIn);
        } else if (version === "v2") {
            const router = new ethers.Contract(V2_ROUTER, V2_ROUTER_ABI, provider);
            const amounts = await router.getAmountsOut(amountIn, [tokenIn, tokenOut]);
            return amounts[1];
        }
        return 0n;
    } catch (error) {
        console.error('Quote failed:', error);
        return 0n;
    }
}

function encodeV3Path(tokens, fees) {
    if (tokens.length !== fees.length + 1) {
        throw new Error("Invalid tokens/fees length");
    }
    
    let path = tokens[0];
    for (let i = 0; i < fees.length; i++) {
        path += fees[i].toString(16).padStart(6, '0') + tokens[i + 1].slice(2);
    }
    return path;
}

async function findBestRoute(tokenIn, tokenOut, amountIn) {
    if (!provider) return null;

    try {
        const routes = [];

        // Direct route
        const directPool = await findDirectPool(tokenIn, tokenOut);
        if (directPool.exists) {
            routes.push({
                path: [tokenIn, tokenOut],
                hops: [{ from: tokenIn, to: tokenOut, ...directPool }]
            });
        }

        // 2-hop routes through intermediate tokens
        for (const intermediate of INTERMEDIATE_TOKENS.slice(0, 3)) { // Limit for performance
            if (intermediate === tokenIn || intermediate === tokenOut) continue;

            const hop1 = await findDirectPool(tokenIn, intermediate);
            if (!hop1.exists) continue;

            const hop2 = await findDirectPool(intermediate, tokenOut);
            if (!hop2.exists) continue;

            routes.push({
                path: [tokenIn, intermediate, tokenOut],
                hops: [
                    { from: tokenIn, to: intermediate, ...hop1 },
                    { from: intermediate, to: tokenOut, ...hop2 }
                ]
            });
        }

        if (routes.length === 0) return null;
        if (routes.length === 1) return routes[0];

        // Compare routes by output
        let bestRoute = null;
        let bestOutput = 0n;

        for (const route of routes) {
            try {
                let currentAmount = amountIn;
                let routeOutput = 0n;

                for (const hop of route.hops) {
                    const quote = await getHopQuote(hop.from, hop.to, currentAmount, hop.version, hop.fee);
                    if (quote === 0n) {
                        routeOutput = 0n;
                        break;
                    }
                    currentAmount = quote;
                }

                routeOutput = currentAmount;

                if (routeOutput > bestOutput) {
                    bestOutput = routeOutput;
                    bestRoute = route;
                }
            } catch (error) {
                continue;
            }
        }

        return bestRoute;
    } catch (error) {
        console.error('Error finding best route:', error);
        return null;
    }
}

// Quote and swap functions
async function getQuote() {
    const amountIn = document.getElementById('amountIn').value;
    const quoteEl = document.getElementById('quoteOut');

    if (!amountIn || Number(amountIn) <= 0 || !provider) {
        quoteEl.value = '0.0';
        document.getElementById('swapDetails').classList.add('hidden');
        bestRoute = null;
        swapDetails = null;
        return;
    }

    try {
        quoteEl.value = 'Finding route...';
        
        const amtIn = ethers.parseUnits(amountIn, fromToken.decimals);
        const route = await findBestRoute(fromToken.address, DIAM, amtIn);

        if (!route) {
            quoteEl.value = 'No route found';
            showError('No route found for this token pair');
            return;
        }

        bestRoute = route;

        // Get final quote
        let currentAmount = amtIn;
        for (const hop of route.hops) {
            const quote = await getHopQuote(hop.from, hop.to, currentAmount, hop.version, hop.fee);
            if (quote === 0n) {
                quoteEl.value = 'Quote failed';
                showError('Failed to get quote');
                return;
            }
            currentAmount = quote;
        }

        const finalOutput = ethers.formatUnits(currentAmount, 18);
        quoteEl.value = `≈ ${formatQuoteOutput(finalOutput)}`;

        // Update swap details
        updateSwapDetails(Number(amountIn), Number(finalOutput), route);

    } catch (error) {
        console.error('Quote error:', error);
        quoteEl.value = 'Quote failed';
        showError('Failed to get quote');
    }
}

function updateSwapDetails(amountIn, amountOut, route) {
    const currentSlippage = getCurrentSlippage();
    const minReceived = amountOut * (1 - currentSlippage / 100);

    // Calculate fees
    const totalFees = route.hops.reduce((sum, hop) => {
        return sum + (hop.version === "v3" ? hop.fee / 1000000 : 0.003);
    }, 0);

    const tradingFeeAmount = amountIn * totalFees;
    const priceImpact = Math.min(totalFees * 100, 5);

    // Build route description
    const resolveSymbol = (addr) => {
        const lower = addr.toLowerCase();
        if (lower === DIAM.toLowerCase()) return 'DIAM';
        if (lower === USDT_TOKEN_BSC.address.toLowerCase()) return 'USDT';
        if (lower === '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c') return 'WBNB';
        if (lower === '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d') return 'USDC';
        if (lower === '0xe9e7cea3dedca5984780bafc599bd69add087d56') return 'BUSD';
        return addr.slice(0, 6);
    };

    const routeSymbols = route.path.map(resolveSymbol);
    const routeDescription = routeSymbols.join(" → ");

    swapDetails = {
        amountIn,
        amountOut,
        minReceived,
        tradingFeeAmount,
        priceImpact,
        route: routeDescription
    };

    // Update UI
    const detailsEl = document.getElementById('swapDetails');
    const contentEl = document.getElementById('swapDetailsContent');
    
    contentEl.innerHTML = `
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span>Route</span>
            <span style="font-weight: 600;">${routeDescription}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span>Minimum received</span>
            <span style="font-weight: 600;">${minReceived.toFixed(6)} DIAM</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span>Price Impact</span>
            <span style="font-weight: 600;">${priceImpact < 0.01 ? "<0.01%" : `${priceImpact.toFixed(2)}%`}</span>
        </div>
        <div style="display: flex; justify-content: space-between;">
            <span>Trading Fee</span>
            <span style="font-weight: 600;">${tradingFeeAmount.toFixed(6)} ${fromToken.symbol}</span>
        </div>
    `;
    
    detailsEl.classList.remove('hidden');
}

async function executeSwap() {
    if (!signer || !userAddress || !bestRoute) return;

    try {
        const actionBtn = document.getElementById('actionBtn');
        const amountIn = document.getElementById('amountIn').value;
        const amtIn = ethers.parseUnits(amountIn, fromToken.decimals);

        showStatus('Checking allowance...');
        
        // Check and approve if needed
        const fromTokenContract = new ethers.Contract(fromToken.address, ERC20_ABI, signer);
        const allowance = await fromTokenContract.allowance(userAddress, V3_ROUTER);
        
        if (allowance < amtIn) {
            showStatus('Please approve token spending...');
            actionBtn.textContent = 'Approving...';
            actionBtn.disabled = true;
            
            const approveTx = await fromTokenContract.approve(V3_ROUTER, ethers.MaxUint256);
            showStatus('Approval transaction sent. Waiting for confirmation...');
            await approveTx.wait();
            showStatus('Approval confirmed!', 'success');
        }

        // Execute swap
        showStatus('Executing swap...');
        actionBtn.textContent = 'Swapping...';
        actionBtn.disabled = true;

        const smartRouter = new ethers.Contract(V3_ROUTER, SMART_ROUTER_ABI, signer);
        const currentSlippage = getCurrentSlippage();
        const slippageBps = Math.floor(currentSlippage * 100);

        let tx;
        const isAllV3 = bestRoute.hops.every(h => h.version === "v3");

        if (isAllV3 && bestRoute.hops.length === 1) {
            // Single V3 hop - use direct swap
            const hop = bestRoute.hops[0];
            const path = encodeV3Path([hop.from, hop.to], [hop.fee]);
            
            // Get minimum output with slippage
            const quote = await getHopQuote(hop.from, hop.to, amtIn, "v3", hop.fee);
            const minAmountOut = quote * BigInt(10000 - slippageBps) / 10000n;

            tx = await smartRouter.exactInput({
                path: path,
                recipient: userAddress,
                amountIn: amtIn,
                amountOutMinimum: minAmountOut
            }, { gasLimit: 300000 });
        } else {
            // Multi-hop or mixed route - use multicall
            const calls = [];

            // Pull tokens into router
            calls.push(smartRouter.interface.encodeFunctionData("pull", [
                fromToken.address,
                amtIn
            ]));

            // Build swap calls
            for (let i = 0; i < bestRoute.hops.length; i++) {
                const hop = bestRoute.hops[i];
                const isLast = i === bestRoute.hops.length - 1;
                const recipient = isLast ? userAddress : V3_ROUTER;

                if (hop.version === "v2") {
                    const path = [hop.from, hop.to];
                    calls.push(smartRouter.interface.encodeFunctionData("swapExactTokensForTokens", [
                        0, // Use router balance
                        0, // Min amount (simplified)
                        path,
                        recipient
                    ]));
                } else if (hop.version === "v3") {
                    const pathEncoded = encodeV3Path([hop.from, hop.to], [hop.fee]);
                    calls.push(smartRouter.interface.encodeFunctionData("exactInput", [{
                        path: pathEncoded,
                        recipient: recipient,
                        amountIn: 0, // Use router balance
                        amountOutMinimum: 0 // Min amount (simplified)
                    }]));
                }
            }

            tx = await smartRouter.multicall(calls, { gasLimit: 500000 });
        }

        showStatus('Transaction sent. Waiting for confirmation...');
        
        // Show transaction hash
        const txHashContainer = document.getElementById('txHashContainer');
        const txHashLink = document.getElementById('txHashLink');
        txHashLink.href = `https://bscscan.com/tx/${tx.hash}`;
        txHashLink.textContent = tx.hash;
        txHashContainer.classList.remove('hidden');

        const receipt = await tx.wait();
        showStatus('Swap completed successfully!', 'success');

        // Refresh balances and clear form
        await loadBalances();
        document.getElementById('amountIn').value = '';
        document.getElementById('quoteOut').value = '0.0';
        document.getElementById('swapDetails').classList.add('hidden');
        bestRoute = null;
        swapDetails = null;

    } catch (error) {
        console.error('Swap failed:', error);
        showError(error.shortMessage || error.message || 'Swap failed');
    } finally {
        updateActionButton();
        document.getElementById('actionBtn').disabled = false;
    }
}

function openSlippageModal() {
    document.getElementById('slippageModal').classList.remove('hidden');
}

function closeSlippageModal() {
    document.getElementById('slippageModal').classList.add('hidden');
}

// Event listeners
document.addEventListener('DOMContentLoaded', function() {
    // Connect wallet button
    document.getElementById('actionBtn').addEventListener('click', connectWallet);
    
    // Disconnect button
    document.getElementById('disconnectBtn').addEventListener('click', disconnectWallet);
    
    // Amount input
    document.getElementById('amountIn').addEventListener('input', function() {
        updateActionButton();
        setTimeout(getQuote, 500); // Debounce
    });
    
    // Max button
    document.getElementById('maxBtn').addEventListener('click', function() {
        if (fromToken && fromToken.balance) {
            const maxAmount = Math.max(0, Number(fromToken.balance) - 0.001);
            document.getElementById('amountIn').value = maxAmount.toString();
            updateActionButton();
            setTimeout(getQuote, 100);
        }
    });
    
    // Refresh balance button
    document.getElementById('refreshBalance').addEventListener('click', loadBalances);
    
    // Slippage setting
    document.getElementById('slippageDisplay').addEventListener('click', openSlippageModal);
    
    // Slippage presets
    document.querySelectorAll('.slippage-preset').forEach(btn => {
        btn.addEventListener('click', function() {
            // Remove active class from all buttons
            document.querySelectorAll('.slippage-preset').forEach(b => b.classList.remove('active'));
            // Add active class to clicked button
            this.classList.add('active');
            
            const value = this.dataset.value;
            slippageTolerance = value;
            
            // Show/hide custom input
            const customContainer = document.getElementById('customSlippageContainer');
            if (value === 'Auto') {
                customContainer.classList.add('hidden');
            } else {
                customContainer.classList.remove('hidden');
            }
            
            // Update display
            const display = value === 'Auto' ? `Auto ${getCurrentSlippage()}%` : `${value}%`;
            document.getElementById('slippageDisplay').value = display;
        });
    });
    
    // Custom slippage input
    document.getElementById('customSlippage').addEventListener('input', function(e) {
        const value = e.target.value;
        if (value && Number(value) > 0) {
            slippageTolerance = value;
            document.getElementById('slippageDisplay').value = `${value}%`;
        }
    });
    
    // Close modal when clicking overlay
    document.getElementById('slippageModal').addEventListener('click', function(e) {
        if (e.target === this) closeSlippageModal();
    });
});

// Check for wallet connection on page load
window.addEventListener('load', async function() {
    if (typeof window.ethereum !== 'undefined') {
        try {
            const accounts = await window.ethereum.request({ method: 'eth_accounts' });
            if (accounts.length > 0) {
                provider = new ethers.BrowserProvider(window.ethereum);
                signer = await provider.getSigner();
                userAddress = accounts[0];
                updateWalletUI();
                try { await loadBalances(); } catch {}
            }
        } catch (error) {
            console.log('No wallet connection found');
        }
    }
});


