import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import connectedDB from './config/db.js';
import cookieParser from "cookie-parser";
import userRoutes from './routes/userRouter.js';
import uploadRoutes from './routes/uploadRouter.js';     // check this file name exists
import path from "node:path";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;

// middleware
app.use(express.json());
app.use(cors({
    origin: ["http://localhost:5173", "http://localhost:8081"],
    credentials: true
}));
app.use(cookieParser());

// Home route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Near-Shop Backend is running!"
    });
});

// Serve uploaded pictures (REQUIRED, so the app can show images)
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), {
    maxAge: "7d",
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  })
);

// API END POINTS
app.use("/api/auth", userRoutes);                 // NEW
app.use("/api/catalog", uploadRoutes);

// Start server after MongoDB connects
const startServer = async () => {
    try {
        await connectedDB();
        app.listen(PORT, () => {
            console.log(`Near-Shop Server running on http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();