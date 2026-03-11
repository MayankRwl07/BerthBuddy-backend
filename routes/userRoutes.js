const express     = require("express");
const router      = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const {
  getProfile,
  updateProfile,
  getNotifications,
  markAllNotificationsRead,
  clearNotifications
} = require("../controllers/userController");

// GET  /api/users/profile
router.get("/profile", verifyToken, getProfile);

// PUT  /api/users/profile
router.put("/profile", verifyToken, updateProfile);

// GET  /api/users/notifications
router.get("/notifications", verifyToken, getNotifications);

// PUT  /api/users/notifications/read-all
router.put("/notifications/read-all", verifyToken, markAllNotificationsRead);

// DELETE /api/users/notifications
router.delete("/notifications", verifyToken, clearNotifications);

module.exports = router;
