require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");
const { auth } = require("./middleware/auth");
const multer = require("multer");
const path = require("path");

const JWT_SECRET = process.env.JWT_SECRET || "SUPER_SECRET_SHOULD_BE_SET_IN_ENV";

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/svg+xml', 'application/pdf'];
const fileFilter = (req, file, cb) => {
  if (!ALLOWED_TYPES.includes(file.mimetype)) {
    return cb(new Error('Invalid file type. Allowed types: JPEG, PNG, SVG, PDF.')); 
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

function normalizeItemsInput(items) {
  if (items === undefined || items === null || items === "") return [];
  if (Array.isArray(items)) return items;

  if (typeof items === "string") {
    try {
      const parsed = JSON.parse(items);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === "object") return [parsed];
      return [];
    } catch (err) {
      return [];
    }
  }

  if (typeof items === "object") return [items];
  return [];
}

function parseStoredItems(items) {
  if (items === undefined || items === null || items === "") return [];
  if (Array.isArray(items)) return items;

  if (typeof items === "string") {
    try {
      let parsed = JSON.parse(items);
      if (typeof parsed === "string") {
        parsed = JSON.parse(parsed);
      }
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === "object") return [parsed];
      return [];
    } catch (err) {
      return [];
    }
  }

  if (typeof items === "object") return [items];
  return [];
}

function formatRequestNumber(value) {
  return String(value).padStart(4, "0");
}

// Seed default users if none exist
const seedUsers = () => {
  return new Promise((resolve, reject) => {
    db.get("SELECT COUNT(*) as count FROM users", [], (err, row) => {
      if (err) {
        console.error("Error checking users:", err);
        reject(err);
        return;
      }
      if (row.count === 0) {
        console.log("Seeding default users...");
        const users = [
          { name: "Admin User", email: "admin@tafron.com", password: "admin123", role: "admin" },
          { name: "Regular User", email: "user@tafron.com", password: "user123", role: "requester" },
          { name: "Miriam", email: "miriam@tafron.com", password: "manager123", role: "manager" },
          { name: "Ronald", email: "ronald@tafron.com", password: "ceo123", role: "ceo" },
          { name: "Accountant User", email: "accountant@tafron.com", password: "accountant123", role: "accountant" }
        ];

        let completed = 0;
        const total = users.length;

        users.forEach(async (user) => {
          const hash = await bcrypt.hash(user.password, 10);
          db.run(
            "INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)",
            [user.name, user.email, hash, user.role],
            (err) => {
              if (err) {
                console.error("Error seeding user:", err);
              }
              completed++;
              if (completed === total) {
                // Seed a sample request
                const itemsJson = JSON.stringify([{ purpose: "Office supplies", amount: "100" }]);
                db.run(
                  "INSERT INTO requests (user_id, company, type, amount, purpose, vehicle, fuel_type, quantity, status, date, requested_by, advanced, change, account, items, approved_by, authorized_by, logo_path) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  [1, "Tafron Technologies", "Purchase", 100, "Office supplies", null, null, null, "Pending", "2026-04-03", "Admin User", 0, 0, "ZWG", itemsJson, null, null, "/company-logos/Tafron_Logo.jpeg"],
                  (err) => {
                    if (err) console.error("Error seeding request:", err);
                    console.log("Default users and sample request seeded.");
                    resolve();
                  }
                );
              }
            }
          );
        });
      } else {
        // Migrate existing seeded user emails to new values
        db.run("UPDATE users SET email='ronald@tafron.com' WHERE role='ceo' AND email='ceo@tafron.com'");
        db.run("UPDATE users SET name='Ronald' WHERE role='ceo' AND name='CEO User'");
        db.run("UPDATE users SET email='miriam@tafron.com' WHERE role='manager' AND email='manager@tafron.com'");
        db.run("UPDATE users SET name='Miriam' WHERE role='manager' AND name='Manager User'");
        resolve();
      }
    });
  });
};

/* ================= AUTH ================= */
app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const hash = await bcrypt.hash(password, 10);

    db.run(
      "INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)",
      [name, email, hash, role],
      function(err) {
        if (err) {
          console.error(err);
          return res.status(500).json({ message: "Registration failed" });
        }

        db.get("SELECT * FROM users WHERE id = ?", [this.lastID], (err, row) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ message: "Registration failed" });
          }
          res.json(row);
        });
      }
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Registration failed" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    db.get("SELECT * FROM users WHERE email=?", [email], async (err, user) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Login failed" });
      }

      if (!user) return res.status(400).json({ message: "User not found" });

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) return res.status(400).json({ message: "Wrong password" });

      const token = jwt.sign(
        { id: user.id, role: user.role },
        JWT_SECRET,
        { expiresIn: "8h" }
      );

      res.json({ token });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Login failed" });
  }
});

/* ================= CREATE REQUEST ================= */
app.get("/api/request-counter", auth(["requester", "manager", "ceo", "accountant", "admin"]), (req, res) => {
  db.get("SELECT next_value FROM request_counter WHERE id = 1", [], (err, row) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Failed to fetch request counter" });
    }
    const value = row?.next_value ?? 1;
    res.json({ value, formatted: formatRequestNumber(value) });
  });
});

app.put("/api/request-counter", auth(["accountant"]), (req, res) => {
  const rawValue = String(req.body?.value ?? "").trim();

  if (!/^\d{4}$/.test(rawValue)) {
    return res.status(400).json({ message: "Counter value must be exactly 4 digits" });
  }

  const value = Number(rawValue);
  db.run("UPDATE request_counter SET next_value = ? WHERE id = 1", [value], function(err) {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Failed to update request counter" });
    }
    res.json({ value, formatted: formatRequestNumber(value) });
  });
});

app.post("/api/requests", auth(["requester", "manager", "ceo", "accountant", "admin"]), upload.single('logo'), async (req, res) => {
  try {
    const { company, type, amount, purpose, vehicle, fuel_type, quantity, date, requested_by, advanced, change, account, items, approved_by, authorized_by, company_logo } = req.body;
    if (!company || company.trim() === "") {
      return res.status(400).json({ message: "Company must be selected." });
    }

    const logo_path = req.file ? req.file.path : company_logo || null;
    const normalizedItems = normalizeItemsInput(items);
    const items_json = JSON.stringify(normalizedItems);

    db.serialize(() => {
      db.run("BEGIN TRANSACTION", (beginErr) => {
        if (beginErr) {
          console.error(beginErr);
          return res.status(500).json({ message: "Create request failed" });
        }

        db.get("SELECT next_value FROM request_counter WHERE id = 1", [], (counterErr, counterRow) => {
          if (counterErr) {
            console.error(counterErr);
            return db.run("ROLLBACK", () => {
              res.status(500).json({ message: "Create request failed" });
            });
          }

          const requestNumber = counterRow?.next_value ?? 1;

          db.run(
            `INSERT INTO requests
            (request_number, user_id, company, type, amount, purpose, vehicle, fuel_type, quantity, status, date, requested_by, advanced, change, account, items, approved_by, authorized_by, logo_path)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [requestNumber, req.user.id, company, type, amount, purpose, vehicle, fuel_type, quantity, 'Pending', date, requested_by, advanced, change, account, items_json, approved_by, authorized_by, logo_path],
            function(insertErr) {
              if (insertErr) {
                console.error(insertErr);
                return db.run("ROLLBACK", () => {
                  res.status(500).json({ message: "Create request failed" });
                });
              }

              const insertedId = this.lastID;

              db.run("UPDATE request_counter SET next_value = ? WHERE id = 1", [requestNumber + 1], (updateErr) => {
                if (updateErr) {
                  console.error(updateErr);
                  return db.run("ROLLBACK", () => {
                    res.status(500).json({ message: "Create request failed" });
                  });
                }

                db.run("COMMIT", (commitErr) => {
                  if (commitErr) {
                    console.error(commitErr);
                    return db.run("ROLLBACK", () => {
                      res.status(500).json({ message: "Create request failed" });
                    });
                  }

                  db.get("SELECT * FROM requests WHERE id = ?", [insertedId], (fetchErr, row) => {
                    if (fetchErr) {
                      console.error(fetchErr);
                      return res.status(500).json({ message: "Create request failed" });
                    }
                    const parsed = { ...row, items: parseStoredItems(row.items) };
                    res.json(parsed);
                  });
                });
              });
            }
          );
        });
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Create request failed" });
  }
});

/* ================= GET REQUESTS ================= */
app.get("/api/requests", auth(), async (req, res) => {
  try {
    let query, params;
    if (req.user.role === "requester") {
      query = "SELECT * FROM requests WHERE user_id=?";
      params = [req.user.id];
    } else {
      query = "SELECT * FROM requests";
      params = [];
    }

    db.all(query, params, (err, rows) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Fetch requests failed" });
      }
      // Parse items JSON
      const parsedRows = rows.map(row => ({
        ...row,
        items: parseStoredItems(row.items)
      }));
      res.json(parsedRows);
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Fetch requests failed" });
  }
});

/* ================= USER MANAGEMENT (ADMIN) ================= */
app.get("/api/users", auth(["ceo", "admin", "manager", "accountant"]), (req, res) => {
  const query = `
    SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.created_by,
      u.created_via_admin_panel,
      c.name AS creator_name
    FROM users u
    LEFT JOIN users c ON c.id = u.created_by
    ORDER BY u.id ASC
  `;

  db.all(query, [], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Fetch users failed" });
    }
    res.json(rows);
  });
});

app.post("/api/users", auth(["ceo", "admin", "manager", "accountant"]), async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: "name, email, password, and role are required" });
    }

    if (role.toLowerCase() === "ceo" && req.user.role !== "ceo") {
      return res.status(403).json({ message: "Only CEO can create a CEO account" });
    }

    const hash = await bcrypt.hash(password, 10);
    db.run(
      "INSERT INTO users (name, email, password, role, created_by, created_via_admin_panel) VALUES (?, ?, ?, ?, ?, 1)",
      [name, email, hash, role, req.user.id],
      function(err) {
        if (err) {
          console.error(err);
          return res.status(500).json({ message: "Create user failed" });
        }
        db.get("SELECT id, name, email, role, created_by, created_via_admin_panel FROM users WHERE id = ?", [this.lastID], (err, user) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ message: "Create user failed" });
          }
          res.json(user);
        });
      }
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Create user failed" });
  }
});

app.delete("/api/users/:id", auth(["ceo"]), (req, res) => {
  const userIdToDelete = Number(req.params.id);

  if (!Number.isInteger(userIdToDelete) || userIdToDelete <= 0) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  if (userIdToDelete === req.user.id) {
    return res.status(400).json({ message: "You cannot delete your own account" });
  }

  db.get("SELECT id, role FROM users WHERE id = ?", [userIdToDelete], (err, user) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Delete user failed" });
    }

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const protectedRoles = ["ceo", "manager", "accountant"];
    if (protectedRoles.includes((user.role || "").toLowerCase())) {
      return res.status(403).json({ message: "CEO, Manager, and Accountant accounts cannot be deleted" });
    }

    db.run("DELETE FROM users WHERE id = ?", [userIdToDelete], function(deleteErr) {
      if (deleteErr) {
        console.error(deleteErr);
        return res.status(500).json({ message: "Delete user failed" });
      }

      res.json({ message: "User deleted successfully" });
    });
  });
});

/* ================= REQUEST LOGS / REPORTS ================= */
app.get("/api/requests/logs", auth(["ceo", "admin", "manager", "accountant"]), (req, res) => {
  const { range, start, end, requester } = req.query;

  const getStartOfDay = (d) => {
    const date = new Date(d);
    date.setHours(0, 0, 0, 0);
    return date;
  };

  const getEndOfDay = (d) => {
    const date = new Date(d);
    date.setHours(23, 59, 59, 999);
    return date;
  };

  const getStartOfWeek = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return getStartOfDay(d);
  };

  const getDateRange = () => {
    const now = new Date();

    switch (range) {
      case "day":
        return [getStartOfDay(now), getEndOfDay(now)];

      case "yesterday": {
        const y = new Date();
        y.setDate(now.getDate() - 1);
        return [getStartOfDay(y), getEndOfDay(y)];
      }

      case "week":
        return [getStartOfWeek(now), now];

      case "last_week": {
        const start = getStartOfWeek(now);
        const lastStart = new Date(start);
        lastStart.setDate(start.getDate() - 7);
        const lastEnd = new Date(start);
        lastEnd.setMilliseconds(-1);
        return [lastStart, lastEnd];
      }

      case "month": {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        return [start, end];
      }

      case "last_month": {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        return [start, end];
      }

      case "year": {
        const start = new Date(now.getFullYear(), 0, 1);
        const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
        return [start, end];
      }

      case "custom":
        if (!start || !end) return null;
        return [
          getStartOfDay(new Date(start)),
          getEndOfDay(new Date(end))
        ];

      default:
        return null;
    }
  };

  const dateRange = getDateRange();

  let query = "SELECT * FROM requests";
  const conditions = [];
  const params = [];

  if (dateRange) {
    conditions.push("date(date) BETWEEN date(?) AND date(?)");
    params.push(
      dateRange[0].toISOString().slice(0, 10),
      dateRange[1].toISOString().slice(0, 10)
);
  }

  if (requester) {
    conditions.push("requested_by LIKE ?");
    params.push(`%${requester}%`);
  }

  if (conditions.length) {
    query += " WHERE " + conditions.join(" AND ");
  }

  db.all(query, params, (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Fetch request logs failed" });
    }

    const parsedRows = rows.map(row => ({
      ...row,
      items: parseStoredItems(row.items)
    }));

    res.json(parsedRows);
  });
});

app.get("/api/requests/report", auth(["ceo", "admin", "manager", "accountant"]), (req, res) => {
  const { range } = req.query; // day, week, month, year
  if (!range) return res.status(400).json({ message: "Range is required" });

  let dateExpr;
  if (range === "day") dateExpr = "strftime('%Y-%m-%d', date)";
  else if (range === "week") dateExpr = "strftime('%Y-%W', date)";
  else if (range === "month") dateExpr = "strftime('%Y-%m', date)";
  else if (range === "year") dateExpr = "strftime('%Y', date)";
  else return res.status(400).json({ message: "Invalid range" });

  const sql = `
    SELECT ${dateExpr} AS period,
      COUNT(*) AS request_count,
      SUM(COALESCE(amount,0)) AS total_amount,
      SUM(CASE WHEN status LIKE '%Approved%' THEN 1 ELSE 0 END) AS approved_count,
      SUM(CASE WHEN status LIKE '%Rejected%' THEN 1 ELSE 0 END) AS rejected_count
    FROM requests
    GROUP BY period
    ORDER BY period DESC
  `;

  db.all(sql, [], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Fetch report failed" });
    }
    res.json(rows);
  });
});

/* ================= REQUEST DETAIL ================= */
app.get("/api/requests/:id", auth(), async (req, res) => {
  try {
    const { id } = req.params;
    db.get("SELECT * FROM requests WHERE id=?", [id], (err, row) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Fetch request failed" });
      }
      if (!row) return res.status(404).json({ message: "Request not found" });
      const parsed = { ...row, items: parseStoredItems(row.items) };
      res.json(parsed);
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Fetch request failed" });
  }
});

/* ================= ADMIN UPDATE REQUEST ================= */
app.put("/api/requests/:id", auth(["manager", "ceo", "accountant"]), upload.single('logo'), async (req, res) => {
  try {
    const { id } = req.params;
    db.get("SELECT * FROM requests WHERE id=?", [id], (err, existing) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Update request failed" });
      }
      if (!existing) return res.status(404).json({ message: "Request not found" });

      const {
        company,
        type,
        amount,
        purpose,
        vehicle,
        fuel_type,
        quantity,
        date,
        requested_by,
        advanced,
        change,
        account,
        items,
        approved_by,
        authorized_by,
        company_logo
      } = req.body;

      const logo_path = req.file ? req.file.path : (company_logo !== undefined ? company_logo : existing.logo_path);
      const finalItems = items !== undefined ? JSON.stringify(normalizeItemsInput(items)) : existing.items;

      db.run(
        `UPDATE requests SET company=?, type=?, amount=?, purpose=?, vehicle=?, fuel_type=?, quantity=?, date=?, requested_by=?, advanced=?, change=?, account=?, items=?, approved_by=?, authorized_by=?, logo_path=? WHERE id=?`,
        [
          company || existing.company,
          type || existing.type,
          amount || existing.amount,
          purpose || existing.purpose,
          vehicle || existing.vehicle,
          fuel_type || existing.fuel_type,
          quantity || existing.quantity,
          date || existing.date,
          requested_by || existing.requested_by,
          advanced || existing.advanced,
          change || existing.change,
          account || existing.account,
          finalItems,
          approved_by || existing.approved_by,
          authorized_by || existing.authorized_by,
          logo_path,
          id
        ],
        function(err) {
          if (err) {
            console.error(err);
            return res.status(500).json({ message: "Update request failed" });
          }

          db.get("SELECT * FROM requests WHERE id=?", [id], (err, updated) => {
            if (err) {
              console.error(err);
              return res.status(500).json({ message: "Update request failed" });
            }
            const parsed = { ...updated, items: parseStoredItems(updated.items) };
            res.json(parsed);
          });
        }
      );
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Update request failed" });
  }
});

/* ================= APPROVAL FLOW ================= */
app.post("/api/requests/:id/approve", auth(["manager", "ceo", "accountant", "admin"]), async (req, res) => {
  try {
    const { id } = req.params;
    const role = req.user.role.toLowerCase();

    const columnMap = {
      ceo: "ceo_approved",
      manager: "manager_approved",
      accountant: "accountant_approved",
      admin: "admin_approved"
    };
    const col = columnMap[role];
    if (!col) return res.status(403).json({ message: "Not authorized to approve" });

    db.get("SELECT * FROM requests WHERE id=?", [id], (err, request) => {
      if (err) { console.error(err); return res.status(500).json({ message: "Approve failed" }); }
      if (!request) return res.status(404).json({ msg: "Not found" });
      if ((request.status || "").toLowerCase() === "rejected") {
        return res.status(400).json({ message: "Cannot approve a rejected request" });
      }
      if ((request.status || "").toLowerCase() === "approved") {
        return res.status(400).json({ message: "Request is already fully approved" });
      }

      db.run(`UPDATE requests SET ${col}=1 WHERE id=?`, [id], function(err) {
        if (err) { console.error(err); return res.status(500).json({ message: "Approve failed" }); }

        db.get("SELECT * FROM requests WHERE id=?", [id], (err, updated) => {
          if (err) { console.error(err); return res.status(500).json({ message: "Approve failed" }); }

          const { ceo_approved, manager_approved, accountant_approved, admin_approved } = updated;

          // Full approval conditions:
          // 1. All three primary approvers approved
          const allThree = ceo_approved && manager_approved && accountant_approved;
          // 2. CEO absent — Admin substitutes: Manager + Accountant + Admin approved
          const adminForCEO = !ceo_approved && manager_approved && accountant_approved && admin_approved;
          // 3. Manager absent — Admin substitutes: CEO + Accountant + Admin approved
          const adminForManager = ceo_approved && !manager_approved && accountant_approved && admin_approved;

          let newStatus;
          if (allThree || adminForCEO || adminForManager) {
            newStatus = "Approved";
          } else {
            const approvedBy = [];
            if (ceo_approved) approvedBy.push("CEO");
            if (manager_approved) approvedBy.push("Manager");
            if (accountant_approved) approvedBy.push("Accountant");
            if (admin_approved) approvedBy.push("Admin");
            newStatus = approvedBy.length > 0
              ? `Pending (${approvedBy.join(", ")} approved)`
              : "Pending";
          }

          db.run("UPDATE requests SET status=? WHERE id=?", [newStatus, id], function(err) {
            if (err) { console.error(err); return res.status(500).json({ message: "Approve failed" }); }
            res.json({ ...updated, status: newStatus });
          });
        });
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Approve failed" });
  }
});

/* ================= REJECT ================= */
app.post("/api/requests/:id/reject", auth(["manager", "ceo", "accountant", "admin"]), async (req, res) => {
  try {
    const { id } = req.params;

    db.run(
      "UPDATE requests SET status='Rejected' WHERE id=?",
      [id],
      function(err) {
        if (err) {
          console.error(err);
          return res.status(500).json({ message: "Reject failed" });
        }

        db.get("SELECT * FROM requests WHERE id=?", [id], (err, updated) => {
          if (err) {
            console.error(err);
            return res.status(500).json({ message: "Reject failed" });
          }
          res.json(updated);
        });
      }
    );
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Reject failed" });
  }
});

// Multer / general error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ message: err.message });
  }
  if (err) {
    console.error("Unhandled error:", err);
    return res.status(500).json({ message: err.message || "Server error" });
  }
  next();
});

// Seed users on startup
seedUsers().then(() => {
  app.listen(5000, () => console.log("Server running on 5000"));
}).catch(err => {
  console.error("Failed to seed users:", err);
  app.listen(5000, () => console.log("Server running on 5000"));
});
