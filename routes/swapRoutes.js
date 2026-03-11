const express     = require("express");
const router      = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { validate, createSwapSchema } = require("../middleware/validation");
const {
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
} = require("../controllers/swapController");

// ── Public ────────────────────────────────────────────────────────────────────
// GET /api/swaps/stats
router.get("/stats", getStats);

// ── Protected ─────────────────────────────────────────────────────────────────

// Cycle detection: GET /api/swaps/cycles/:trainNumber/:date
router.get("/cycles/:trainNumber/:date", verifyToken, getSwapCycles);

// Create swap request (auto-matches on creation)
// POST /api/swaps
router.post("/", verifyToken, validate(createSwapSchema), createSwapRequest);

// Get all my swap requests
// GET /api/swaps/my?status=pending&page=1&limit=10
router.get("/my", verifyToken, getMySwapRequests);

// ⚠️  IMPORTANT: /my and /stats must be defined BEFORE /:id to avoid route conflicts

// Get single swap by ID
// GET /api/swaps/:id
router.get("/:id", verifyToken, getSwapById);

// Find direct match for a swap
// GET /api/swaps/match/:id  (original API — preserved)
router.get("/match/:id", verifyToken, findMatch);

// Get ranked suggestions for a swap
// GET /api/swaps/suggestions/:id  (original API — preserved)
router.get("/suggestions/:id", verifyToken, getSwapSuggestions);

// ── Swap Confirmation Flow ────────────────────────────────────────────────────
// POST /api/swaps/:id/accept
router.post("/:id/accept", verifyToken, acceptSwap);

// POST /api/swaps/:id/reject
router.post("/:id/reject", verifyToken, rejectSwap);

// DELETE /api/swaps/:id  (cancel)
router.delete("/:id", verifyToken, cancelSwap);

module.exports = router;
