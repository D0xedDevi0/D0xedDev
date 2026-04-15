sed -i 's/import { useWallet } from "..\/components\/WalletProvider";/import { useWallet } from "..\/components\/WalletProvider";\n\n/' /data/app/trump-predictor/page.tsx
sed -i 's/const { isConnected } = useWallet();/const { } = useWallet();/' /data/app/trump-predictor/page.tsx
