import jwt from "jsonwebtoken";
import User from "../models/User.js";

// Verify user authentication
// Accepts the login cookie (new sign-in) or a Bearer header (older code)
export const protect = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        const token =
            req.cookies?.nearshop_token ||
            (authHeader && authHeader.startsWith("Bearer ")
                ? authHeader.split(" ")[1]
                : null);

        if (!token) {
            return res.status(401).json({ success: false, message: "Please login to access this resource" });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id);

        if (!user) {
            return res.status(401).json({ success: false, message: "User account not found" });
        }
        if (!user.isActive) {
            return res.status(403).json({ success: false, message: "Your account is inactive" });
        }

        req.user = user;
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: "Invalid or expired authentication token" });
    }
};

// Restrict access based on user role
export const authorize = (...roles) => (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
    }
    next();
};
