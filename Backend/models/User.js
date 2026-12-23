
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 60
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        phone: {
            type: String,
            trim: true,
            default: ""
        },

        password: {
            type: String,
            required: true,
            minlength: 8,
            select: false
        },

        role: {
            type: String,
            enum: ["customer", "seller", "admin"],
            default: "customer"
        },

        sellerStatus: {
            type: String,
            enum: ["not_applicable", "pending", "approved", "rejected"],
            default: "not_applicable"
        },

        // Seller shop details (empty for customers)
        shopName: { type: String, trim: true, default: "" },
        shopAddress: { type: String, trim: true, default: "" },
        gstNumber: { type: String, trim: true, uppercase: true, default: "" },

        isActive: {
            type: Boolean,
            default: true
        },
        emailVerified: {
            type: Boolean,
            default: false,
        },

        phoneVerified: {
            type: Boolean,
            default: false,
        },

        isVerified: {
            type: Boolean,
            default: false,
        },

        verifiedVia: {
            type: String,
            enum: ["email", "phone", null],
            default: null,
        },
    },
    {
        timestamps: true
    }
);

const User = mongoose.model("new_user", userSchema);

export default User;

