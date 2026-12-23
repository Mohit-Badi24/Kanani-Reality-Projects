import express from "express";
import dotenv from "dotenv";
dotenv.config();
import connectDB from "./config/db.js";
import productRoutes from "./routes/productRoutes.js";
import loggerMiddleware from "./middleware/loggerMiddleware.js";
import notFoundMiddleware from "./middleware/notFoundMiddleware.js";
import errorMiddleware from "./middleware/errorMiddleware.js";

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.json());
app.use(loggerMiddleware);
//Connect to MongoDB
await connectDB();


// Define routes for products
app.use("/api/products", productRoutes);

// Not found middleware
app.use(notFoundMiddleware);

app.use(errorMiddleware);

app.use("/", loggerMiddleware, (req, res) => {
    res.send("Welcome to the Product API");
});

app.use((req, res, next) => {
    res.status(404).json({ message: "Route not found" });
});

app.listen(PORT, () => {
    console.log("Server is running on port " + PORT);
});

