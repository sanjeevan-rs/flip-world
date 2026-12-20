const admin = require("firebase-admin");

function getAdmin() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured in Vercel.");
    const serviceAccount = JSON.parse(raw);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: "flip-world-9c0cc"
    });
  }
  return admin;
}
const OWNER_EMAIL = "sanjeevansanjeevan1696@gmail.com";

async function verify(req) {
  const a = getAdmin();
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    const e = new Error("Please sign in with Google.");
    e.status = 401;
    throw e;
  }
  const decoded = await a.auth().verifyIdToken(token);
  return { a, decoded, email: String(decoded.email || "").toLowerCase() };
}
function send(res, status, body) {
  res.status(status).setHeader("Cache-Control", "no-store").json(body);
}
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  try {
    const { a, decoded, email } = await verify(req);
    const db = a.firestore();
    const uid = decoded.uid;
    const body = req.body || {};
    const action = body.action;
    const playerRef = db.collection("players").doc(uid);
    const sessionRef = db.collection("activeSessions").doc(uid);

    if (action === "claimSession") {
      if (typeof body.sessionId !== "string" || body.sessionId.length < 16 || body.sessionId.length > 120)
        return send(res, 400, { error: "Invalid session. Please sign in again." });
      await sessionRef.set({ sessionId: body.sessionId, updatedAt: a.firestore.FieldValue.serverTimestamp() });
      const snap = await playerRef.get();
      return send(res, 200, { ok: true, profile: snap.exists ? snap.data() : null, isAdmin: email === OWNER_EMAIL });
    }

    if (action === "checkSession") {
      const snap = await sessionRef.get();
      const active = snap.exists && snap.data().sessionId === body.sessionId;
      if (active) await sessionRef.set({ updatedAt: a.firestore.FieldValue.serverTimestamp() }, { merge: true });
      return send(res, 200, { active });
    }

    if (action === "setUsername") {
      const username = String(body.username || "").trim();
      if (!/^[A-Za-z0-9_]{3,16}$/.test(username))
        return send(res, 400, { error: "Use 3–16 letters, numbers or underscores." });
      const usernameKey = username.toLowerCase();
      const usernameRef = db.collection("usernames").doc(usernameKey);
      await db.runTransaction(async tx => {
        const [nameSnap, playerSnap] = await Promise.all([tx.get(usernameRef), tx.get(playerRef)]);
        if (nameSnap.exists && nameSnap.data().uid !== uid) {
          const e = new Error("USERNAME ALREADY EXISTS");
          e.status = 409;
          throw e;
        }
        if (playerSnap.exists && playerSnap.data().username && playerSnap.data().username.toLowerCase() !== usernameKey) {
          const oldRef = db.collection("usernames").doc(playerSnap.data().username.toLowerCase());
          tx.delete(oldRef);
        }
        tx.set(usernameRef, { uid, createdAt: nameSnap.exists ? nameSnap.data().createdAt : a.firestore.FieldValue.serverTimestamp() });
        const existing = playerSnap.exists ? playerSnap.data() : { completedLevels: 0, walletCoins: 0, walletDiamonds: 0, claimedMilestones: [], ownedCharacters: ["Alwin"], equippedCharacter: "Alwin", createdAt: a.firestore.FieldValue.serverTimestamp() };
        tx.set(playerRef, { ...existing, uid, email, username, updatedAt: a.firestore.FieldValue.serverTimestamp() }, { merge: true });
      });
      const snap = await playerRef.get();
      return send(res, 200, { ok: true, profile: snap.data(), isAdmin: email === OWNER_EMAIL });
    }

    if (action === "profile") {
      const snap = await playerRef.get();
      return send(res, 200, { profile: snap.exists ? snap.data() : null, isAdmin: email === OWNER_EMAIL });
    }

    if (action === "save") {
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists || sessionSnap.data().sessionId !== body.sessionId)
        return send(res, 409, { error: "This account is active on another device.", code: "SESSION_REPLACED" });
      const clean = {
        completedLevels: Math.max(0, Math.min(120, Number(body.completedLevels) || 0)),
        walletCoins: Math.max(0, Math.floor(Number(body.walletCoins) || 0)),
        walletDiamonds: Math.max(0, Math.floor(Number(body.walletDiamonds) || 0)),
        claimedMilestones: Array.isArray(body.claimedMilestones) ? body.claimedMilestones.map(Number).filter(n => n >= 5 && n <= 120 && n % 5 === 0).slice(0, 24) : [],
        ownedCharacters: Array.isArray(body.ownedCharacters) ? body.ownedCharacters.filter(x => ["Alwin", "Brave", "Crono"].includes(x)) : ["Alwin"],
        equippedCharacter: ["Alwin", "Brave", "Crono"].includes(body.equippedCharacter) ? body.equippedCharacter : "Alwin"
      };
      await playerRef.set({ ...clean, email, uid, updatedAt: a.firestore.FieldValue.serverTimestamp() }, { merge: true });
      return send(res, 200, { ok: true });
    }

    if (action === "adminPlayers") {
      if (email !== OWNER_EMAIL) return send(res, 403, { error: "Admin access denied." });
      const snap = await db.collection("players").orderBy("createdAt", "desc").limit(300).get();
      const players = snap.docs.map(d => {
        const x = d.data();
        return { username: x.username || "—", email: x.email || "—", completedLevels: x.completedLevels || 0, walletCoins: x.walletCoins || 0, walletDiamonds: x.walletDiamonds || 0 };
      });
      return send(res, 200, { players });
    }
    return send(res, 400, { error: "Unknown action." });
  } catch (error) {
    const status = error.status || 500;
    return send(res, status, { error: status === 500 ? "Server setup error. Check the Vercel environment settings." : error.message });
  }
};
