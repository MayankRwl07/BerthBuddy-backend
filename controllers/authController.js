const bcrypt   = require("bcrypt");
const jwt      = require("jsonwebtoken");
const User     = require("../models/User");

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────────────────────
const registerUser = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, password: hashedPassword, phone });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: "Registration successful! Welcome to RailSaathi 🚆",
      token,
      user: {
        id:        user._id,
        name:      user.name,
        email:     user.email,
        phone:     user.phone,
        swapCount: user.swapCount,
        rating:    user.rating,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────
const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id:        user._id,
        name:      user.name,
        email:     user.email,
        phone:     user.phone,
        swapCount: user.swapCount,
        rating:    user.rating
      }
    });
  } catch (error) {
    next(error);
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/auth/me   (protected)
// ─────────────────────────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  const unreadCount = req.user.notifications?.filter(n => !n.read).length || 0;
  res.json({
    success: true,
    user: {
      id:              req.user._id,
      name:            req.user.name,
      email:           req.user.email,
      phone:           req.user.phone,
      swapCount:       req.user.swapCount,
      rating:          req.user.rating,
      unreadNotifCount: unreadCount,
      createdAt:       req.user.createdAt
    }
  });
};

module.exports = { registerUser, loginUser, getMe };
