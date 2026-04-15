sed -i '/app.use("\/api\/trump-predictor", trumpPredictor);/d' devio-x402-server/index.js
sed -i '/const healthRoutes/a import trumpPredictor from "./routes/trump-predictor.js";' devio-x402-server/index.js
sed -i '/app.use(healthRoutes)/a app.use("/api/trump-predictor", trumpPredictor);' devio-x402-server/index.js
