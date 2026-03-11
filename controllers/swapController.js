const SwapRequest  = require("../models/swapRequest");
const User         = require("../models/User");
const { findDirectMatch, getRankedSuggestions, findSwapCycles } = require("../utils/matchingAlgorithm");
const { sendNotification } = require("../utils/notifications");

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/swaps
// Creates a swap request + auto-attempts matching
// ─────────────────────────────────────────────────────────────────────────────
const createSwapRequest = async (req, res, next) => {
  try {
    const swap = await SwapRequest.create({ ...req.body, userId: req.user._id });

    // Auto-match immediately after creation
    const match = await findDirectMatch(swap);

    if (match) {
      const now = new Date();
      await SwapRequest.findByIdAndUpdate(swap._id, { status: "matched", matchedWith: match._id, matchedAt: now });
      await SwapRequest.findByIdAndUpdate(match._id, { status: "matched", matchedWith: swap._id, matchedAt: now });

      // Notify both users
      await sendNotification(
        req.user._id,
        `🎉 Match found! Your seat (${swap.seatType}) can be swapped on Train ${swap.trainNumber}. Please accept to confirm.`,
        "match", swap._id
      );
      await sendNotification(
        match.userId._id || match.userId,
        `🎉 Match found! Your seat (${match.seatType}) can be swapped on Train ${match.trainNumber}. Please accept to confirm.`,
        "match", match._id
      );

      return res.status(201).json({
        success:    true,
        message:    "✅ Swap request created and an instant match was found!",
        matchFound: true,
        swap:       { ...swap.toObject(), status: "matched", matchedWith: match._id },
        match: {
          _id:             match._id,
          seatType:        match.seatType,
          desiredSeatType: match.desiredSeatType,
          coach:           match.coach,
          seatNumber:      match.seatNumber,
          user:            match.userId
        }
      });
    }

    res.status(201).json({
      success:    true,
      message:    "Swap request created. We'll notify you when a match is found.",
      matchFound: false,
      swap
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/my?status=pending&page=1&limit=10
// ─────────────────────────────────────────────────────────────────────────────
const getMySwapRequests = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const filter = { userId: req.user._id };
    if (status) filter.status = status;

    const [swaps, total] = await Promise.all([
      SwapRequest.find(filter)
        .populate({
          path:     "matchedWith",
          populate: { path: "userId", select: "name email phone rating" }
        })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(Number(limit)),
      SwapRequest.countDocuments(filter)
    ]);

    res.json({
      success:     true,
      total,
      page:        Number(page),
      pages:       Math.ceil(total / limit),
      count:       swaps.length,
      swaps
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/:id
// ─────────────────────────────────────────────────────────────────────────────
const getSwapById = async (req, res, next) => {
  try {
    const swap = await SwapRequest.findById(req.params.id)
      .populate("userId", "name email phone rating")
      .populate({
        path:     "matchedWith",
        populate: { path: "userId", select: "name email phone rating" }
      });

    if (!swap) {
      return res.status(404).json({ success: false, message: "Swap request not found" });
    }
    if (swap.userId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    res.json({ success: true, swap });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/match/:id  — find best direct match (original API preserved)
// ─────────────────────────────────────────────────────────────────────────────
const findMatch = async (req, res, next) => {
  try {
    const request = await SwapRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: "Swap request not found" });
    }
    if (request.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    const match = await findDirectMatch(request);
    if (!match) {
      return res.json({ success: true, message: "No direct match found yet. Check suggestions.", match: null });
    }

    const now = new Date();
    await SwapRequest.findByIdAndUpdate(request._id, { status: "matched", matchedWith: match._id, matchedAt: now });
    await SwapRequest.findByIdAndUpdate(match._id,   { status: "matched", matchedWith: request._id, matchedAt: now });

    await sendNotification(request.userId, `Match found for your seat on Train ${request.trainNumber}!`, "match", request._id);
    await sendNotification(match.userId,   `Match found for your seat on Train ${match.trainNumber}!`, "match", match._id);

    res.json({ success: true, message: "Match found! Both requests are now matched.", request, match });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/suggestions/:id  — ranked suggestions (original API preserved)
// ─────────────────────────────────────────────────────────────────────────────
const getSwapSuggestions = async (req, res, next) => {
  try {
    const request = await SwapRequest.findById(req.params.id);
    if (!request) {
      return res.status(404).json({ success: false, message: "Swap request not found" });
    }
    if (request.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    const suggestions = await getRankedSuggestions(request);

    res.json({ success: true, count: suggestions.length, suggestions });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/swaps/:id/accept
// Status flow: matched → accepted (by one) → completed (when both accept)
// ─────────────────────────────────────────────────────────────────────────────
const acceptSwap = async (req, res, next) => {
  try {
    const swap = await SwapRequest.findById(req.params.id);

    if (!swap) {
      return res.status(404).json({ success: false, message: "Swap not found" });
    }
    if (swap.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    if (swap.status !== "matched") {
      return res.status(400).json({ success: false, message: `Cannot accept a swap with status: ${swap.status}` });
    }

    await SwapRequest.findByIdAndUpdate(swap._id, { status: "accepted", acceptedAt: new Date() });

    // Check if other party already accepted
    const other = swap.matchedWith ? await SwapRequest.findById(swap.matchedWith) : null;

    if (other && other.status === "accepted") {
      // Both accepted → COMPLETE
      const now = new Date();
      await SwapRequest.updateMany(
        { _id: { $in: [swap._id, other._id] } },
        { status: "completed", completedAt: now }
      );

      // Increment swap count for both users
      await User.findByIdAndUpdate(swap.userId,  { $inc: { swapCount: 1 } });
      await User.findByIdAndUpdate(other.userId, { $inc: { swapCount: 1 } });

      await sendNotification(swap.userId,  "✅ Swap completed! Enjoy your journey! 🚆", "completed", swap._id);
      await sendNotification(other.userId, "✅ Swap completed! Enjoy your journey! 🚆", "completed", other._id);

      return res.json({
        success: true,
        message: "🎉 Swap is now COMPLETED! Both passengers accepted.",
        status:  "completed"
      });
    }

    // Notify the other party that this side has accepted
    if (other) {
      await sendNotification(
        other.userId,
        `The other passenger accepted the swap on Train ${swap.trainNumber}. Please accept to complete it!`,
        "accepted", other._id
      );
    }

    res.json({
      success: true,
      message: "✅ You accepted the swap. Waiting for the other passenger to accept.",
      status:  "accepted"
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/swaps/:id/reject
// Resets both parties back to "pending" — re-enters the matching pool
// ─────────────────────────────────────────────────────────────────────────────
const rejectSwap = async (req, res, next) => {
  try {
    const swap = await SwapRequest.findById(req.params.id);

    if (!swap) {
      return res.status(404).json({ success: false, message: "Swap not found" });
    }
    if (swap.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    if (!["matched", "accepted"].includes(swap.status)) {
      return res.status(400).json({ success: false, message: `Cannot reject a swap with status: ${swap.status}` });
    }

    const matchedWithId = swap.matchedWith;

    // Reset this swap to pending
    await SwapRequest.findByIdAndUpdate(swap._id, {
      status:      "pending",
      matchedWith: null,
      matchedAt:   null,
      acceptedAt:  null
    });

    // Reset the other swap to pending too
    if (matchedWithId) {
      const other = await SwapRequest.findById(matchedWithId);
      await SwapRequest.findByIdAndUpdate(matchedWithId, {
        status:      "pending",
        matchedWith: null,
        matchedAt:   null,
        acceptedAt:  null
      });

      if (other) {
        await sendNotification(
          other.userId,
          `The swap match on Train ${swap.trainNumber} was declined. Your request is back in the pool.`,
          "rejected", matchedWithId
        );
      }
    }

    res.json({
      success: true,
      message: "Swap rejected. Both requests are back to pending and will look for new matches.",
      status:  "pending"
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/swaps/:id   — cancel a swap request
// ─────────────────────────────────────────────────────────────────────────────
const cancelSwap = async (req, res, next) => {
  try {
    const swap = await SwapRequest.findById(req.params.id);

    if (!swap) {
      return res.status(404).json({ success: false, message: "Swap not found" });
    }
    if (swap.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    if (["completed", "cancelled"].includes(swap.status)) {
      return res.status(400).json({ success: false, message: "Cannot cancel a completed or already cancelled swap" });
    }

    // If matched, free the other party
    if (swap.matchedWith) {
      await SwapRequest.findByIdAndUpdate(swap.matchedWith, {
        status:      "pending",
        matchedWith: null,
        matchedAt:   null,
        acceptedAt:  null
      });

      const other = await SwapRequest.findById(swap.matchedWith);
      if (other) {
        await sendNotification(
          other.userId,
          `The swap match on Train ${swap.trainNumber} was cancelled by the other passenger. Your request is back in the pool.`,
          "cancelled", swap.matchedWith
        );
      }
    }

    await SwapRequest.findByIdAndUpdate(swap._id, { status: "cancelled" });

    res.json({ success: true, message: "Swap request cancelled successfully." });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/cycles/:trainNumber/:date
// Detect multi-user swap cycles (A→B→C→A)
// ─────────────────────────────────────────────────────────────────────────────
const getSwapCycles = async (req, res, next) => {
  try {
    const { trainNumber, date } = req.params;
    const journeyDate = new Date(date);

    if (isNaN(journeyDate)) {
      return res.status(400).json({ success: false, message: "Invalid date format. Use YYYY-MM-DD" });
    }

    const cycles = await findSwapCycles(trainNumber, journeyDate);

    res.json({
      success: true,
      count:   cycles.length,
      cycles:  cycles.map(c => ({
        length:       c.length,
        score:        c.score,
        participants: c.cycle.map(r => ({
          _id:             r._id,
          seatType:        r.seatType,
          desiredSeatType: r.desiredSeatType,
          coach:           r.coach,
          seatNumber:      r.seatNumber,
          user:            r.userId
        }))
      }))
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/swaps/stats  — platform-wide statistics
// ─────────────────────────────────────────────────────────────────────────────
const getStats = async (req, res, next) => {
  try {
    const [statusBreakdown, totalUsers, totalSwaps, completedSwaps] = await Promise.all([
      SwapRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      User.countDocuments(),
      SwapRequest.countDocuments(),
      SwapRequest.countDocuments({ status: "completed" })
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalSwaps,
        completedSwaps,
        successRate:     totalSwaps ? ((completedSwaps / totalSwaps) * 100).toFixed(1) + "%" : "0%",
        statusBreakdown
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSwapRequest,
  getMySwapRequests,
  getSwapById,
  findMatch,
  getSwapSuggestions,
  acceptSwap,
  rejectSwap,
  cancelSwap,
  getSwapCycles,
  getStats
};
