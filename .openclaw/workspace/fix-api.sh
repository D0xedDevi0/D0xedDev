sed -i '/const healthRoutes/a const trumpPredictor = require("./routes/trump-predictor");' devio-x402-server/index.js
sed -i '/app.use(healthRoutes)/a app.use("/api/trump-predictor", trumpPredictor);' devio-x402-server/index.js
