const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  message:   { type: String, required: true },
  type:      { type: String, enum: ["match", "accepted", "rejected", "completed", "cancelled", "info"], default: "info" },
  swapId:    { type: mongoose.Schema.Types.ObjectId, ref: "SwapRequest", default: null },
  read:      { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [50, "Name cannot exceed 50 characters"]
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"]
    },
    phone: {
      type: String,
      trim: true
    },
    swapCount: {
      type: Number,
      default: 0
    },
    rating: {
      type: Number,
      default: 5.0,
      min: 1,
      max: 5
    },
    notifications: [notificationSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
