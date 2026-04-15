sed -i '/trumpPredictor is not defined/,+10d' devio-x402-server/index.js || true
sed -i 's/import trumpPredictor from "\.\/routes\/trump-predictor.js";/import trumpPredictor from ".\/routes\/trump-predictor.js";/' devio-x402-server/index.js
