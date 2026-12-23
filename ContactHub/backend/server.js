import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
dotenv.config();
import contactRoutes from './src/routes/contactRoutes.js';
import dbConnect from './src/config/db.js';
import errorHandler from './src/middleware/errorMiddleware.js';

// Connect to MongoDB
await dbConnect();

// Create Express app
const app = express();
app.use(express.json());
app.use(cors());

// Use contact routes
app.use('/api/contacts', contactRoutes);

// Use error middleware
app.use(errorHandler);

app.listen(process.env.PORT, () => {
  console.log(`Server is running on port ${process.env.PORT}`);
});
