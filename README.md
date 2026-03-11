# 🚆 RailSaathi — Train Seat Swap Platform

A production-ready backend system that helps Indian train passengers find compatible seat swap partners, built with Node.js, Express.js, MongoDB, and JWT authentication.

---

## 📁 Project Structure

```
railsaathi/
├── server.js                        # Entry point
├── .env                             # Environment variables
├── config/
│   └── db.js                        # MongoDB connection
├── models/
│   ├── User.js                      # User schema (with notifications)
│   └── swapRequest.js               # SwapRequest schema (full state machine)
├── controllers/
│   ├── authController.js            # Register / Login / Me
│   ├── userController.js            # Profile + Notifications
│   └── swapController.js            # All swap logic
├── routes/
│   ├── authRoutes.js
│   ├── userRoutes.js
│   └── swapRoutes.js
├── middleware/
│   ├── authMiddleware.js            # JWT verify
│   └── validation.js                # Joi input validation
└── utils/
    ├── matchingAlgorithm.js         # Core matching + cycle detection
    └── notifications.js             # In-app notification helper
```

---

## ⚙️ Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env file (copy from .env.example)
cp .env.example .env

# 3. Run in development
npm run dev

# 4. Run in production
npm start
```

**Environment Variables (.env)**
```
MONGO_URI=your_mongodb_atlas_uri
JWT_SECRET=your_secret_key
PORT=5000
NODE_ENV=development
```

---

## 🔄 Swap Status Flow

```
CREATE → pending
              │
         [match found]
              │
           matched  ←─── reject ───→ pending (back in pool)
              │
         [user accepts]
              │
           accepted
              │
      [other user accepts]
              │
           completed ✅
              │
         [or cancel anytime]
              │
           cancelled
```

---

## 📡 API Reference

### 🔐 Auth

| Method | Endpoint              | Auth | Description          |
|--------|-----------------------|------|----------------------|
| POST   | /api/auth/register    | ❌   | Register new user    |
| POST   | /api/auth/login       | ❌   | Login, get JWT token |
| GET    | /api/auth/me          | ✅   | Get current user     |

### 👤 Users

| Method | Endpoint                            | Auth | Description                 |
|--------|-------------------------------------|------|-----------------------------|
| GET    | /api/users/profile                  | ✅   | Get profile                 |
| PUT    | /api/users/profile                  | ✅   | Update name/phone           |
| GET    | /api/users/notifications            | ✅   | Get all notifications       |
| PUT    | /api/users/notifications/read-all   | ✅   | Mark all as read            |
| DELETE | /api/users/notifications            | ✅   | Clear all notifications     |

### 🔄 Swaps

| Method | Endpoint                            | Auth | Description                            |
|--------|-------------------------------------|------|----------------------------------------|
| GET    | /api/swaps/stats                    | ❌   | Platform-wide statistics               |
| POST   | /api/swaps                          | ✅   | Create swap (auto-matches on creation) |
| GET    | /api/swaps/my                       | ✅   | Get all my swap requests               |
| GET    | /api/swaps/:id                      | ✅   | Get single swap by ID                  |
| GET    | /api/swaps/match/:id                | ✅   | Find direct match for a swap           |
| GET    | /api/swaps/suggestions/:id          | ✅   | Get ranked suggestions                 |
| POST   | /api/swaps/:id/accept               | ✅   | Accept a matched swap                  |
| POST   | /api/swaps/:id/reject               | ✅   | Reject (resets both to pending)        |
| DELETE | /api/swaps/:id                      | ✅   | Cancel a swap request                  |
| GET    | /api/swaps/cycles/:train/:date      | ✅   | Find multi-user swap cycles            |

---

## 🧠 Matching Algorithm

### Direct Match (2-way)
Finds a passenger whose `seatType` = your `desiredSeatType` AND whose `desiredSeatType` = your `seatType` on the same train + date.

### Ranked Suggestions
Scores every compatible request by:
- **+50** Perfect mutual match
- **+30** Same coach (easier to coordinate)
- **+10** Same train
- **+5**  Confirmed ticket

### Cycle Detection (Multi-user, Graph-based)
Detects A→B→C→A swap chains using DFS on a directed graph:
- Node = a swap request
- Edge A→B = "B has the seat type A wants"
- Finds all cycles of length 2–4
- Shorter cycles and same-coach cycles score higher

---

## 🛡️ Security Features
- `helmet` — security HTTP headers
- `express-rate-limit` — 100 requests / 15 min per IP
- `joi` — input validation on all POST endpoints
- `bcrypt` (rounds=12) — password hashing
- JWT tokens with 7-day expiry
- MongoDB TTL index auto-expires pending requests after 7 days

---

## 🔬 Testing with Postman

1. Import `RailSaathi.postman_collection.json`
2. Run **Login** — token is auto-saved to collection variable
3. All protected routes will automatically use the token

---

## 🚀 Deployment (Render / Railway)

```bash
# Set these environment variables on your platform:
MONGO_URI=your_atlas_uri
JWT_SECRET=strong_random_secret
PORT=5000
NODE_ENV=production
```

Start command: `npm start`
