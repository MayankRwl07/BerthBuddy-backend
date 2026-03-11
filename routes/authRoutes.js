const express     = require("express");
const router      = express.Router();
const verifyToken = require("../middleware/authMiddleware");
const { validate, registerSchema, loginSchema } = require("../middleware/validation");
const { registerUser, loginUser, getMe } = require("../controllers/authController");

// POST /api/auth/register
router.post("/register", validate(registerSchema), registerUser);

// POST /api/auth/login
router.post("/login", validate(loginSchema), loginUser);

// GET /api/auth/me  (protected)
router.get("/me", verifyToken, getMe);

module.exports = router;
