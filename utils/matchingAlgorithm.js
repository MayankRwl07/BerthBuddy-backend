const SwapRequest = require("../models/swapRequest");

// ─────────────────────────────────────────────────────────────────────────────
// SCORING — how good is candidate as a match for requester?
// ─────────────────────────────────────────────────────────────────────────────
const scoreCandidate = (requester, candidate) => {
  let score = 0;

  // Perfect mutual match (each has exactly what the other wants)
  const perfectMatch =
    candidate.seatType        === requester.desiredSeatType &&
    candidate.desiredSeatType === requester.seatType;
  if (perfectMatch) score += 50;

  // Same coach — easier to physically swap
  if (candidate.coach === requester.coach) score += 30;

  // Same train (always true for direct, bonus-check for cycle)
  if (candidate.trainNumber === requester.trainNumber) score += 10;

  // Confirmed ticket preferred
  if (candidate.ticketStatus === "confirmed") score += 5;
  if (requester.ticketStatus === "confirmed") score += 5;

  return score;
};


// ─────────────────────────────────────────────────────────────────────────────
// DIRECT MATCH — find one perfect 2-way swap partner
// ─────────────────────────────────────────────────────────────────────────────
const findDirectMatch = async (swapRequest) => {
  return await SwapRequest.findOne({
    _id:             { $ne: swapRequest._id },
    userId:          { $ne: swapRequest.userId },
    trainNumber:     swapRequest.trainNumber,
    journeyDate:     swapRequest.journeyDate,
    seatType:        swapRequest.desiredSeatType,
    desiredSeatType: swapRequest.seatType,
    status:          "pending"
  }).populate("userId", "name email phone rating");
};


// ─────────────────────────────────────────────────────────────────────────────
// RANKED SUGGESTIONS — all compatible requests sorted by score
// ─────────────────────────────────────────────────────────────────────────────
const getRankedSuggestions = async (swapRequest) => {
  const candidates = await SwapRequest.find({
    _id:         { $ne: swapRequest._id },
    userId:      { $ne: swapRequest.userId },
    trainNumber: swapRequest.trainNumber,
    journeyDate: swapRequest.journeyDate,
    status:      "pending",
    $or: [
      // Perfect mutual match
      { seatType: swapRequest.desiredSeatType, desiredSeatType: swapRequest.seatType },
      // They have what I want (one-sided)
      { seatType: swapRequest.desiredSeatType },
      // I have what they want (one-sided)
      { desiredSeatType: swapRequest.seatType }
    ]
  }).populate("userId", "name email phone rating swapCount");

  return candidates
    .map(c => ({ ...c.toObject(), matchScore: scoreCandidate(swapRequest, c) }))
    .sort((a, b) => b.matchScore - a.matchScore);
};


// ─────────────────────────────────────────────────────────────────────────────
// CYCLE DETECTION — graph-based multi-user swap (A→B→C→A)
//
// Algorithm:
//   1. Load all pending requests for the train+date
//   2. Build directed graph:  reqA → reqB  means "reqB.seatType satisfies reqA.desiredSeatType"
//   3. DFS from each node to find cycles of length 2..maxLength
//   4. Deduplicate rotations of the same cycle
//   5. Score and return sorted by score
// ─────────────────────────────────────────────────────────────────────────────
const findSwapCycles = async (trainNumber, journeyDate, maxLength = 4) => {
  const requests = await SwapRequest.find({
    trainNumber,
    journeyDate,
    status: "pending"
  }).populate("userId", "name email");

  if (requests.length < 2) return [];

  // Build id→request map and adjacency list
  const reqMap  = {};
  const graph   = {};

  for (const req of requests) {
    const id = req._id.toString();
    reqMap[id] = req;
    graph[id]  = requests
      .filter(other =>
        other._id.toString() !== id &&
        other.seatType === req.desiredSeatType   // other HAS what this req WANTS
      )
      .map(o => o._id.toString());
  }

  const cycles          = [];
  const seenCycleSets   = new Set();

  const dfs = (startId, currentId, path, visited) => {
    if (path.length > maxLength) return;

    for (const neighborId of (graph[currentId] || [])) {
      // Cycle closes back to the start node
      if (neighborId === startId && path.length >= 2) {
        // Canonical form: sort path so rotations are treated as duplicates
        const canonical = [...path].sort().join(",");
        if (!seenCycleSets.has(canonical)) {
          seenCycleSets.add(canonical);
          cycles.push(path.map(id => reqMap[id]));
        }
      } else if (!visited.has(neighborId)) {
        visited.add(neighborId);
        dfs(startId, neighborId, [...path, neighborId], new Set(visited));
        visited.delete(neighborId);
      }
    }
  };

  for (const req of requests) {
    const startId = req._id.toString();
    dfs(startId, startId, [startId], new Set([startId]));
  }

  // Score cycles — shorter = better, same coach = bonus
  return cycles
    .map(cycle => {
      let score           = 100 - cycle.length * 10;
      const uniqueCoaches = new Set(cycle.map(r => r.coach)).size;
      if (uniqueCoaches === 1) score += 20;
      return { cycle, score, length: cycle.length };
    })
    .sort((a, b) => b.score - a.score);
};


module.exports = { scoreCandidate, findDirectMatch, getRankedSuggestions, findSwapCycles };
