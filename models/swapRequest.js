const mongoose = require("mongoose");

const swapRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    // ── Journey Info ──────────────────────────────────────────────────────────
    pnr: {
      type: String,
      trim: true,
      match: [/^\d{10}$/, "PNR must be exactly 10 digits"]
    },
    trainNumber: {
      type: String,
      required: [true, "Train number is required"],
      trim: true
    },
    trainName: {
      type: String,
      trim: true
    },
    journeyDate: {
      type: Date,
      required: [true, "Journey date is required"]
    },
    fromStation: {
      type: String,
      trim: true,
      uppercase: true
    },
    toStation: {
      type: String,
      trim: true,
      uppercase: true
    },

    // ── Seat Info ─────────────────────────────────────────────────────────────
    coach: {
      type: String,
      required: [true, "Coach is required"],
      trim: true,
      uppercase: true
    },
    seatNumber: {
      type: String,
      required: [true, "Seat number is required"],
      trim: true
    },
    seatType: {
      type: String,
      required: [true, "Seat type is required"],
      enum: ["lower", "middle", "upper", "side_lower", "side_upper"]
    },
    desiredSeatType: {
      type: String,
      required: [true, "Desired seat type is required"],
      enum: ["lower", "middle", "upper", "side_lower", "side_upper"]
    },
    ticketStatus: {
      type: String,
      enum: ["confirmed", "rac", "waiting"],
      default: "confirmed"
    },

    // ── Swap Status Flow: pending → matched → accepted → completed ────────────
    status: {
      type: String,
      enum: ["pending", "matched", "accepted", "rejected", "completed", "cancelled", "expired"],
      default: "pending"
    },

    // Who this request is matched with
    matchedWith: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SwapRequest",
      default: null
    },

    // For multi-user cycle swaps (A→B→C→A)
    isCycleSwap: {
      type: Boolean,
      default: false
    },
    cycleSwapIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "SwapRequest"
    }],

    // Timestamps for status changes
    matchedAt:   { type: Date },
    acceptedAt:  { type: Date },
    completedAt: { type: Date },

    // Auto-expire pending requests after 7 days
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    },

    notes: {
      type: String,
      maxlength: [200, "Notes cannot exceed 200 characters"],
      trim: true
    }
  },
  { timestamps: true }
);

// ── Indexes for fast matching queries ─────────────────────────────────────────
swapRequestSchema.index({ trainNumber: 1, seatType: 1, desiredSeatType: 1, status: 1 });
swapRequestSchema.index({ trainNumber: 1, coach: 1, status: 1 });
swapRequestSchema.index({ userId: 1, status: 1 });
swapRequestSchema.index({ journeyDate: 1, status: 1 });
swapRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

module.exports = mongoose.model("SwapRequest", swapRequestSchema);
