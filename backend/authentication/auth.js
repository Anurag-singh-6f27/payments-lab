const express = require("express");
const crypto = require("crypto");

const app = express();
app.use(express.json());

// In-memory storage: email -> user object. Data is lost when the server restarts.
const users = new Map();

// Hash a password with a random salt (built into Node, no extra library needed)
function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

// POST /api/auth/register
app.post("/api/auth/register", (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  if (!firstName || !lastName || !email || !password) {
    return res
      .status(400)
      .json({ message: "firstName, lastName, email and password are required" });
  }

  const key = email.trim().toLowerCase();

  if (users.has(key)) {
    return res.status(409).json({ message: "Email already registered" });
  }

  const { salt, hash } = hashPassword(password);
  users.set(key, { firstName, lastName, email: key, salt, hash });

  return res.status(201).json({
    message: "Registration successful",
    user: { firstName, lastName, email: key },
  });
});

// POST /api/auth/login
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "email and password are required" });
  }

  const user = users.get(email.trim().toLowerCase());
  if (!user) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  const { hash } = hashPassword(password, user.salt);
  const isMatch = crypto.timingSafeEqual(
    Buffer.from(hash, "hex"),
    Buffer.from(user.hash, "hex")
  );

  if (!isMatch) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  return res.json({
    message: "Login successful",
    user: { firstName: user.firstName, lastName: user.lastName, email: user.email },
  });
});

const PORT = 4000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
