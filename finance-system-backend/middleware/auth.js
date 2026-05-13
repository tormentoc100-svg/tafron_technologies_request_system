const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "SUPER_SECRET_SHOULD_BE_SET_IN_ENV";

exports.auth = (roles = []) => {
  return (req, res, next) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const role = (decoded.role || "").toLowerCase();
      req.user = { ...decoded, role };

      if (roles.length) {
        const normalizedRoles = roles.map((r) => r.toLowerCase());
        if (!normalizedRoles.includes(role)) {
          return res.status(403).json({ message: "Forbidden" });
        }
      }

      next();
    } catch (err) {
      res.status(401).json({ message: "Invalid token" });
    }
  };
};
