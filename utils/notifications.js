const User = require("../models/User");

/**
 * Push an in-app notification to a user's notifications array
 * @param {ObjectId} userId
 * @param {string}   message
 * @param {string}   type  - match | accepted | rejected | completed | cancelled | info
 * @param {ObjectId} swapId
 */
const sendNotification = async (userId, message, type = "info", swapId = null) => {
  try {
    await User.findByIdAndUpdate(userId, {
      $push: {
        notifications: {
          $each:     [{ message, type, swapId, read: false, createdAt: new Date() }],
          $position: 0,    // newest first
          $slice:    50    // keep only last 50 notifications
        }
      }
    });
  } catch (err) {
    // Notifications are non-critical — log but don't throw
    console.error("Notification push failed:", err.message);
  }
};

module.exports = { sendNotification };
