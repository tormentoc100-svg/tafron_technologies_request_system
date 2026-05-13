import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer
} from "recharts";
import { useEffect, useState } from "react";
import { api, clearAuth, setAuth } from "../api";
import { useNavigate } from "react-router-dom";

function decodeJWT(token) {
  try {
    const payload = token.split('.')[1];
    const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return decoded;
  } catch (err) {
    console.error('Invalid token for decodeJWT', err);
    return null;
  }
}

export default function Dashboard() {
  const [data, setData] = useState([]);
  const [users, setUsers] = useState([]);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [customRange, setCustomRange] = useState({ start: "", end: "" });
  const [reportCustomRange, setReportCustomRange] = useState({start: "", end: "", });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [requestsMenuOpen, setRequestsMenuOpen] = useState(false);
  const [userId, setUserId] = useState(null);
  const [userRole, setUserRole] = useState("");
  const [logFilters, setLogFilters] = useState({ month: "", year: "", requester: "" });
  const [reportRange, setReportRange] = useState("all");
  const [reports, setReports] = useState([]);
  const groupedChartData = {};

  data.forEach((r) => {
    const rawDate = r.date || r.created_at;

    const formattedDate = new Date(rawDate).toLocaleDateString();

    if (!groupedChartData[formattedDate]) {
      groupedChartData[formattedDate] = {
        period: formattedDate,
        requests: 0,
        amount: 0
      };
    }

    groupedChartData[formattedDate].requests += 1;
    groupedChartData[formattedDate].amount += Number(r.amount || 0);
  });

  const chartData = Object.values(groupedChartData);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "requester" });
  const [requestPeriodFilter, setRequestPeriodFilter] = useState("all");
  const [requestSearch, setRequestSearch] = useState("");
  const nav = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/requests", {
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`
  }
});
      setData(res.data);
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: "Failed to load requests" });
    } finally {
      setLoading(false);
    }
  };

useEffect(() => {
  const token = localStorage.getItem("token");

  if (!token) {
    nav("/"); // optional: redirect to login
    return;
  }

  const decoded = decodeJWT(token);

  if (decoded?.id) {
    setUserId(decoded.id);
  }

  if (decoded?.role) {
    setUserRole(decoded.role);
  }

  load(); // make sure requests load AFTER token is confirmed
}, []);

  const approve = async (id) => {
    setActionLoading(id);
    try {
      const res = await api.post(`/requests/${id}/approve`);
      const updatedStatus = res.data?.status || "";
      const msg = updatedStatus.toLowerCase() === "approved"
        ? "Request fully approved!"
        : "Your approval has been recorded.";
      setMessage({ type: "success", text: msg });
      await load();
      setTimeout(() => setMessage({ type: "", text: "" }), 3000);
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.message || "Failed to approve request";
      setMessage({ type: "error", text: errMsg });
    } finally {
      setActionLoading(null);
    }
  };

  const reject = async (id) => {
    setActionLoading(id);
    try {
      await api.post(`/requests/${id}/reject`);
      setMessage({ type: "success", text: "Request rejected successfully!" });
      await load();
      setTimeout(() => setMessage({ type: "", text: "" }), 3000);
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: "Failed to reject request" });
    } finally {
      setActionLoading(null);
    }
  };

  const createUser = async () => {
    if (!newUser.name || !newUser.email || !newUser.password) {
      setMessage({ type: "error", text: "All user fields are required." });
      return;
    }

    try {
      await api.post("/users", newUser);
      setMessage({ type: "success", text: "User created successfully." });
      setNewUser({ name: "", email: "", password: "", role: "requester" });
      await loadUsers();
      setTimeout(() => setMessage({ type: "", text: "" }), 4000);
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: err.response?.data?.message || "Failed to create user." });
    }
  };

  const deleteUser = async (user) => {
    if ((userRole || "").toLowerCase() !== "ceo") {
      setMessage({ type: "error", text: "Only CEO can delete accounts." });
      return;
    }

    const ok = window.confirm("Would you really like to delete this account?\n\nSelect Yes (OK) to delete, or No (Cancel) to keep the account.");
    if (!ok) return;

    if (!Number(user.created_via_admin_panel)) {
      const typed = window.prompt("Strong confirmation required for System/Seed accounts.\n\nType DELETE to confirm this permanent action.");
      if (typed !== "DELETE") {
        setMessage({ type: "error", text: "Deletion cancelled. System/Seed account was not removed." });
        return;
      }
    }

    try {
      await api.delete(`/users/${user.id}`);
      setMessage({ type: "success", text: "Account deleted successfully." });
      await loadUsers();
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: err.response?.data?.message || "Failed to delete account." });
    }
  };


  const downloadReport = () => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summarySheet = XLSX.utils.json_to_sheet(reports);
  XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

  // Sheet 2: Detailed Requests
  const detailsSheet = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, detailsSheet, "Requests");

  const buffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });

  saveAs(
    new Blob([buffer]),
    `Full_Report_${reportRange}.xlsx`
  );

  setMessage({ type: "success", text: "Excel report downloaded." });
};

  const logout = () => {
    clearAuth();
    nav("/");
  };

  const isAdmin = ["admin", "ceo", "manager", "accountant"].includes(userRole.toLowerCase());
  const isCEO = userRole.toLowerCase() === "ceo";

  const loadUsers = async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get("/users");
      setUsers(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadReports = async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get(`/requests/report?range=${reportRange}`);
      setReports(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadUsers();
      loadReports();
    }
  }, [isAdmin, reportRange]);


  const getStatus = (request) => (request.status || "").toLowerCase();
  const isRejected = (request) => getStatus(request).includes("rejected");
  const isPending = (request) => getStatus(request).includes("pending");
  const isApproved = (request) => !!getStatus(request) && !isPending(request) && !isRejected(request);

  const totalRequests = data.length;
  const pendingRequests = data.filter((r) => isPending(r)).length;
  const approvedRequests = data.filter((r) => isApproved(r)).length;
  const rejectedRequests = data.filter((r) => isRejected(r)).length;

  const sectionData =
    activeSection === "requests-pending"
      ? data.filter((r) => isPending(r))
      : activeSection === "requests-approved"
      ? data.filter((r) => isApproved(r))
      : activeSection === "requests-rejected"
      ? data.filter((r) => isRejected(r))
      : activeSection === "my-requests"
      ? data.filter((r) => userId != null && r.user_id === userId)
      : activeSection === "logs"
      ? data
      : data;

  const sectionTitle =
    activeSection === "requests-pending"
      ? "Pending Requests"
      : activeSection === "requests-approved"
      ? "Approved Requests"
      : activeSection === "requests-rejected"
      ? "Rejected Requests"
      : activeSection === "my-requests"
      ? "My Requests"
      : activeSection === "user-management"
      ? "User Management"
      : activeSection === "logs"
      ? "Request Logs"
      : "All Requests";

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

const matchesPeriodFilter = (requestDate, period) => {
  if (period === "all") return true;
  if (!requestDate) return false;

  const value = new Date(requestDate);
  if (isNaN(value)) return false;

  const now = new Date();

  switch (period) {
    case "day":
      return value >= getStartOfDay(now) && value <= getEndOfDay(now);

    case "yesterday": {
      const y = new Date();
      y.setDate(now.getDate() - 1);
      return value >= getStartOfDay(y) && value <= getEndOfDay(y);
    }

    case "week":
      return value >= getStartOfWeek(now) && value <= now;

    case "last_week": {
      const start = getStartOfWeek(now);
      const lastStart = new Date(start);
      lastStart.setDate(start.getDate() - 7);
      const lastEnd = new Date(start);
      lastEnd.setMilliseconds(-1);
      return value >= lastStart && value <= lastEnd;
    }

    case "month": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      return value >= start && value <= end;
    }

    case "last_month": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      return value >= start && value <= end;
    }

    case "year": {
      const start = new Date(now.getFullYear(), 0, 1);
      const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      return value >= start && value <= end;
    }

    case "custom":
      if (!reportCustomRange || !reportCustomRange.start || !reportCustomRange.end) return false;
      return (
        value >= getStartOfDay(new Date(reportCustomRange.start)) &&
        value <= getEndOfDay(new Date(reportCustomRange.end))
      );

    default:
      return true;
  }
};

  const filteredSectionData = sectionData.filter((r) => {
    if (!isAdmin) return true;

    const searchTerm = requestSearch.trim().toLowerCase();

    const periodOk = matchesPeriodFilter(
      r.date || r.created_at,
      requestPeriodFilter
    );

    if (!searchTerm) return periodOk;

    const requestedByText = String(r.requested_by || "").toLowerCase();
    const purposeText = String(r.purpose || "").toLowerCase();
    const itemsText = Array.isArray(r.items)
      ? r.items
          .map((item) => String(item?.purpose || ""))
          .join(" ")
          .toLowerCase()
      : "";

    const fuelText = `${r.vehicle || ""} ${r.fuel_type || ""}`.toLowerCase();

    const searchOk =
      requestedByText.includes(searchTerm) ||
      purposeText.includes(searchTerm) ||
      itemsText.includes(searchTerm) ||
      fuelText.includes(searchTerm);

    return periodOk && searchOk;
  });

  const filteredLogs = data.filter((r) => {
    const requestDate = r.date || r.created_at;

    const requesterSearch = logFilters.requester.trim().toLowerCase();
    if (requesterSearch) {
      const requesterText = String(r.requested_by || "").toLowerCase();
      if (!requesterText.includes(requesterSearch)) {
        return false;
      }
    }

    if (logFilters.year && logFilters.month) {
      const d = new Date(requestDate);
      const requestYear = String(d.getFullYear());
      const requestMonth = String(d.getMonth() + 1).padStart(2, "0");

      if (requestYear !== logFilters.year || requestMonth !== logFilters.month) {
        return false;
      }
    }

    if (reportRange === "custom") {
      if (!reportCustomRange.start || !reportCustomRange.end) {
        return false;
      }

      const value = new Date(requestDate);
      return (
        value >= getStartOfDay(new Date(reportCustomRange.start)) &&
        value <= getEndOfDay(new Date(reportCustomRange.end))
      );
    }

    return matchesPeriodFilter(requestDate, reportRange);
  });

  const filteredReportSummary = [
    {
      period:
        reportRange === "all"
          ? "All Periods"
          : reportRange.replace("_", " ").toUpperCase(),
      request_count: filteredLogs.length,
      total_amount: filteredLogs.reduce((sum, r) => sum + Number(r.amount || 0), 0),
      approved_count: filteredLogs.filter(
        (r) => String(r.status).toLowerCase() === "approved"
      ).length,
      rejected_count: filteredLogs.filter(
        (r) => String(r.status).toLowerCase() === "rejected"
      ).length
    }
  ];

  return (
    <div className="dashboard-wrapper">
      <div className="sidebar">
        <h2>Tafron</h2>
        <div>
          <button
            className={activeSection === "dashboard" ? "active" : ""}
            onClick={() => setActiveSection("dashboard")}
            style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
          >
            🏠 Dashboard
          </button>
          <button
            className={activeSection === "new" ? "active" : ""}
            onClick={() => {
              setActiveSection("new");
              nav("/new");
            }}
            style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
          >
            📝 Make Request
          </button>
          <button
            className={activeSection === "my-requests" ? "active" : ""}
            onClick={() => setActiveSection("my-requests")}
            style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
          >
            📦 My Requests
          </button>
          {isAdmin && (
            <>
              <button
                className={activeSection.startsWith("requests-") ? "active" : ""}
                onClick={() => setRequestsMenuOpen((prev) => !prev)}
                style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span>📬 Requests</span>
                <span style={{ background: '#0ea5e9', color: '#fff', borderRadius: '999px', padding: '2px 8px', fontSize: '12px', fontWeight: '700' }}>
                  {totalRequests}
                </span>
              </button>

              {requestsMenuOpen && (
                <div style={{ marginLeft: '8px', marginTop: '-6px', marginBottom: '10px' }}>
                  <button
                    className={activeSection === "requests-pending" ? "active" : ""}
                    onClick={() => setActiveSection("requests-pending")}
                    style={{ width: '100%', padding: '10px', marginBottom: '6px', borderRadius: '8px', cursor: 'pointer', background: 'rgba(255,255,255,0.08)', border: 'none', color: 'white', textAlign: 'left', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>⏳ Pending</span>
                    <span style={{ background: pendingRequests > 0 ? '#ef4444' : '#64748b', color: '#fff', borderRadius: '999px', padding: '2px 7px', fontSize: '11px', fontWeight: '700' }}>
                      {pendingRequests}
                    </span>
                  </button>

                  <button
                    className={activeSection === "requests-approved" ? "active" : ""}
                    onClick={() => setActiveSection("requests-approved")}
                    style={{ width: '100%', padding: '10px', marginBottom: '6px', borderRadius: '8px', cursor: 'pointer', background: 'rgba(255,255,255,0.08)', border: 'none', color: 'white', textAlign: 'left', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>✅ Approved</span>
                    <span style={{ background: '#16a34a', color: '#fff', borderRadius: '999px', padding: '2px 7px', fontSize: '11px', fontWeight: '700' }}>
                      {approvedRequests}
                    </span>
                  </button>

                  <button
                    className={activeSection === "requests-rejected" ? "active" : ""}
                    onClick={() => setActiveSection("requests-rejected")}
                    style={{ width: '100%', padding: '10px', borderRadius: '8px', cursor: 'pointer', background: 'rgba(255,255,255,0.08)', border: 'none', color: 'white', textAlign: 'left', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>❌ Rejected</span>
                    <span style={{ background: '#dc2626', color: '#fff', borderRadius: '999px', padding: '2px 7px', fontSize: '11px', fontWeight: '700' }}>
                      {rejectedRequests}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
          {isAdmin && (
            <>
              <button
                className={activeSection === "user-management" ? "active" : ""}
                onClick={() => setActiveSection("user-management")}
                style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
              >
                👥 User Management
              </button>
              <button
                className={activeSection === "logs" ? "active" : ""}
                onClick={() => setActiveSection("logs")}
                style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
              >
                🗂 Logs / Reports
              </button>
            </>
          )}
          <button
            className={activeSection === "settings" ? "active" : ""}
            onClick={() => setActiveSection("settings")}
            style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}
          >
            ⚙ Settings
          </button>
          <button onClick={logout} style={{ width: '100%', padding: '12px', marginBottom: '10px', borderRadius: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'white', textAlign: 'left', fontSize: 'inherit' }}>🚪 Logout</button>
        </div>
      </div>

      <div className="main">
        <div className="form-container">
          <h2>{sectionTitle}</h2>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={() => nav('/new')} style={{ flex: '1 1 200px' }}>
              Go to Request Form
            </button>
          </div>
        </div>

        <div style={{ marginTop: '20px' }}>
          {message.text && (
            <div
              style={{
                marginBottom: '20px',
                padding: '12px',
                borderRadius: '4px',
                backgroundColor: message.type === 'error' ? '#f8d7da' : '#d4edda',
                color: message.type === 'error' ? '#721c24' : '#155724',
                border: `1px solid ${message.type === 'error' ? '#f5c6cb' : '#c3e6cb'}`
              }}
            >
              {message.text}
            </div>
          )}

          {loading ? (
            <div className="loading-container">
              <div className="spinner"></div>
              Loading requests...
            </div>
          ) : activeSection === "user-management" ? (
            <div className="form-container">
              <h2>User Management</h2>
              <div style={{ marginBottom: '15px' }}>
                <label>Name</label>
                <input
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  style={{ width: '100%', padding: '8px', marginTop: '5px' }}
                />
              </div>
              <div style={{ marginBottom: '15px' }}>
                <label>Email</label>
                <input
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  style={{ width: '100%', padding: '8px', marginTop: '5px' }}
                />
              </div>
              <div style={{ marginBottom: '15px' }}>
                <label>Password</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  style={{ width: '100%', padding: '8px', marginTop: '5px' }}
                />
              </div>
              <div style={{ marginBottom: '15px' }}>
                <label>Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  style={{ width: '100%', padding: '8px', marginTop: '5px' }}
                >
                  <option value="requester">Requester</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                  <option value="ceo">CEO</option>
                  <option value="accountant">Accountant</option>
                </select>
              </div>
              <button className="btn-primary" onClick={createUser}>Create User</button>

              <div style={{ marginTop: '30px' }}>
                <h3>Existing Users</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Created by</th>
                      {isCEO && <th>Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>{u.id}</td>
                        <td>{u.name}</td>
                        <td>{u.email}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>{u.role}</span>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                borderRadius: '999px',
                                padding: '2px 8px',
                                backgroundColor: Number(u.created_via_admin_panel) ? '#e0f2fe' : '#f1f5f9',
                                color: Number(u.created_via_admin_panel) ? '#075985' : '#475569'
                              }}
                              title={Number(u.created_via_admin_panel) ? 'Created from admin panel (CEO can delete)' : 'System/seed account (not deletable)'}
                            >
                              {Number(u.created_via_admin_panel) ? 'Panel' : 'System'}
                            </span>
                          </div>
                        </td>
                        <td>{u.creator_name || (u.created_via_admin_panel ? `User #${u.created_by || "-"}` : "System/Seed")}</td>
                        {isCEO && (
                          <td>
                            <button
                              className="btn-danger"
                              onClick={() => deleteUser(u)}
                              disabled={u.id === userId || ["ceo", "manager", "accountant"].includes((u.role || "").toLowerCase())}
                              title={u.id === userId ? "You cannot delete your own account" : ["ceo", "manager", "accountant"].includes((u.role || "").toLowerCase()) ? "CEO, Manager, and Accountant accounts cannot be deleted" : !Number(u.created_via_admin_panel) ? "System/Seed account: extra confirmation required" : "Delete user"}
                              style={{ padding: '4px 8px', fontSize: '12px', borderRadius: '6px' }}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeSection === "logs" ? (
            <div className="form-container">
              <h2>Logs / Reports</h2>

                <div style={{ width: "100%", height: 300, marginBottom: "20px" }}>
    <ResponsiveContainer>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="period" />
        <YAxis />
        <Tooltip />
        <Line type="monotone" dataKey="requests" stroke="#8884d8" />
        <Line type="monotone" dataKey="amount" stroke="#82ca9d" />
      </LineChart>
    </ResponsiveContainer>
  </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '15px' }}>
                <input
                  type="month"
                  value={logFilters.year && logFilters.month ? `${logFilters.year}-${logFilters.month.padStart(2, '0')}` : ''}
                  onChange={(e) => {
                    const [y, m] = e.target.value.split('-');

                    setLogFilters({
                      ...logFilters,
                      year: y || '',
                      month: m || ''
                    });

                    // Reset report range to avoid conflicts
                    setReportRange("all");
                  }}
                  style={{ padding: '8px', minWidth: '200px' }}
                />
                <input
                  placeholder="Requester name"
                  value={logFilters.requester}
                  onChange={(e) => setLogFilters({ ...logFilters, requester: e.target.value })}
                  style={{ padding: '8px', minWidth: '200px' }}
                />
                
              </div>

              <div style={{ marginBottom: '15px' }}>
                <label>Report range</label>
                <select
                  value={reportRange}
                  onChange={(e) => {
                  setReportRange(e.target.value);

                  // Clear month/year filter
                  setLogFilters((prev) => ({
                    ...prev,
                    year: "",
                    month: ""
                  }));
                }}
                  style={{ width: '100%', padding: '8px', marginTop: '5px' }}
                >
                  <option value="all">All periods</option>
                  <option value="day">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="week">This Week</option>
                  <option value="last_week">Last Week</option>
                  <option value="month">This Month</option>
                  <option value="last_month">Last Month</option>
                  <option value="year">This Year</option>
                  <option value="custom">Custom Range</option>
                </select>

                {reportRange === "custom" && (
                  <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                    <input
                      type="date"
                      onChange={(e) =>
                        setReportCustomRange((prev) => ({ ...prev, start: e.target.value }))
                      }
                    />
                    <input
                      type="date"
                      onChange={(e) =>
                        setReportCustomRange((prev) => ({ ...prev, end: e.target.value }))
                      }
                    />
                  </div>
                )}

                <button className="btn-primary" style={{ marginTop: '10px' }} onClick={() => downloadReport(reportRange)}>
                  Download {reportRange} report
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Requests</th>
                      <th>Total Amount</th>
                      <th>Approved</th>
                      <th>Rejected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReportSummary.map((r) => (
                      <tr key={r.period}>
                        <td>{r.period}</td>
                        <td>{r.request_count}</td>
                        <td>{r.total_amount || 0}</td>
                        <td>{r.approved_count}</td>
                        <td>{r.rejected_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 style={{ marginTop: "20px" }}>Filtered Requests</h3>

              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    marginTop: "10px"
                  }}
                >
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Company / Fuel Details</th>
                      <th>Date</th>
                      <th>Requested By</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan="7"
                          style={{
                            textAlign: "center",
                            padding: "15px",
                            color: "#64748b"
                          }}
                        >
                          No requests found for this period
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((r) => (
                        <tr
                          key={r.id}
                          onClick={() => nav(`/request/${r.id}`)}
                          style={{
                            cursor: "pointer",
                            borderBottom: "1px solid #ddd",
                            transition: "0.2s"
                          }}
                        >
                          <td style={{ padding: "10px" }}>
                            {r.id} {r.type === "fuel" && "⛽"}
                          </td>

                          <td style={{ padding: "10px" }}>
                            {r.type === "fuel" ? (
                              <div>
                                <div><strong>Vehicle:</strong> {r.vehicle || "N/A"}</div>
                                <div><strong>Fuel:</strong> {r.fuel_type || "N/A"}</div>
                                <div><strong>Quantity:</strong> {r.quantity || 0} L</div>
                              </div>
                            ) : (
                              r.company
                            )}
                          </td>

                          <td style={{ padding: "10px" }}>
                            {new Date(r.date || r.created_at).toLocaleString()}
                          </td>

                          <td style={{ padding: "10px" }}>
                            {r.requested_by}
                          </td>

                          <td style={{ padding: "10px" }}>
                            {r.type === "fuel"
                              ? `${r.quantity || 0} L`
                              : `$${Number(r.amount || 0).toFixed(2)}`}
                          </td>

                          <td style={{ padding: "10px" }}>
                            <span
                              style={{
                                padding: "5px 10px",
                                borderRadius: "999px",
                                fontSize: "12px",
                                fontWeight: "600",
                                backgroundColor:
                                  r.status?.toLowerCase().includes("approved")
                                    ? "#d4edda"
                                    : r.status?.toLowerCase().includes("rejected")
                                    ? "#f8d7da"
                                    : "#e7e8ea",
                                color:
                                  r.status?.toLowerCase().includes("approved")
                                    ? "#155724"
                                    : r.status?.toLowerCase().includes("rejected")
                                    ? "#721c24"
                                    : "#383d41"
                              }}
                            >
                              {r.status}
                            </span>
                          </td>

                          <td style={{ padding: "10px" }}>
                            <button
                              className="btn-light"
                              onClick={(e) => {
                                e.stopPropagation();
                                nav(`/request/${r.id}`);
                              }}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeSection === "settings" ? (
            <div className="form-container">
              <h2>Settings</h2>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ fontWeight: '600' }}>Email notifications</label>
                <select style={{ width: '100%', padding: '8px', borderRadius: '6px', marginTop: '5px' }}>
                  <option>Enabled</option>
                  <option>Disabled</option>
                </select>
              </div>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ fontWeight: '600' }}>Default company</label>
                <select style={{ width: '100%', padding: '8px', borderRadius: '6px', marginTop: '5px' }}>
                  <option>Tafron Technologies</option>
                  <option>First Expects</option>
                </select>
              </div>
              <div>
                <button style={{ width: '100%', backgroundColor: '#007bff', color: 'white', padding: '10px', borderRadius: '8px', border: 'none' }}>Save Settings</button>
              </div>
            </div>
          ) : (
            <div className="table-container" style={{ overflowX: 'auto' }}>
              {isAdmin && (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <select
                    value={requestPeriodFilter}
                    onChange={(e) => setRequestPeriodFilter(e.target.value)}
                    style={{ padding: '8px', minWidth: '180px' }}
                  >
                    <option value="all">All periods</option>
                    <option value="day">Today</option>
                    <option value="yesterday">Yesterday</option>
                    <option value="week">This Week</option>
                    <option value="last_week">Last Week</option>
                    <option value="month">This Month</option>
                    <option value="last_month">Last Month</option>
                    <option value="year">This Year</option>
                    <option value="custom">Custom Range</option>
                  </select>

            {requestPeriodFilter === "custom" && (
              <div style={{ display: "flex", gap: "10px" }}>
                <input
                  type="date"
                  onChange={(e) =>
                    setCustomRange((prev) => ({ ...prev, start: e.target.value }))
                  }
                  style={{ padding: '8px' }}
                />
                <input
                  type="date"
                  onChange={(e) =>
                    setCustomRange((prev) => ({ ...prev, end: e.target.value }))
                  }
                  style={{ padding: '8px' }}
                />
              </div>
            )}

            {requestPeriodFilter === "custom" &&
              (!customRange.start || !customRange.end) && (
                <div style={{ color: "#64748b", fontSize: "12px" }}>
                  Please select both start and end dates
                </div>
            )}

                  <input
                    type="text"
                    placeholder="Search requester or item description"
                    value={requestSearch}
                    onChange={(e) => setRequestSearch(e.target.value)}
                    style={{ padding: '8px', minWidth: '280px', flex: '1 1 280px' }}
                  />
                </div>
              )}
              <table style={{ minWidth: '1000px' }}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Company</th>
                    <th>Date</th>
                    <th>Requested By</th>
                    <th>Amount</th>
                    <th>Logo</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSectionData.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id} {r.type === "fuel" && "⛽"}</td>
                      <td>
                        {r.type === "fuel" ? (
                          <div>
                            🚗 {r.vehicle || "N/A"}<br />
                            ⛽ {r.fuel_type || "N/A"}<br />
                            📦 {r.quantity || 0} L
                          </div>
                        ) : (
                          r.company
                        )}
                      </td>
                      <td>{r.date || r.created_at}</td>
                      <td>{r.requested_by}</td>
                      <td>
                        {r.type === "fuel"
                          ? `${r.quantity || 0} L`
                          : `$${r.amount || 0}`}
                      </td>
                      <td>
                        {r.logo_path ? (
                          <img
                            src={
                              r.logo_path.startsWith('/company-logos')
                                ? r.logo_path
                                : `http://localhost:5000/${r.logo_path}`
                            }
                            alt="Logo"
                            style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '4px' }}
                          />
                        ) : (
                          'No Logo'
                        )}
                      </td>
                      <td>
                        <span
                          style={{
                            padding: '6px 12px',
                            borderRadius: '999px',
                            fontSize: '12px',
                            fontWeight: '600',
                            backgroundColor: isApproved(r)
                              ? '#d4edda'
                              : isRejected(r)
                              ? '#f8d7da'
                              : '#e7e8ea',
                            color: isApproved(r)
                              ? '#155724'
                              : isRejected(r)
                              ? '#721c24'
                              : '#383d41'
                          }}
                        >
                          {r.status}
                        </span>
                        {isPending(r) && (
                          <div style={{ display: 'flex', gap: '4px', marginTop: '6px', flexWrap: 'wrap' }}>                        
                            {[
                              { label: 'CEO', field: 'ceo_approved' },
                              { label: 'Mgr', field: 'manager_approved' },
                              { label: 'Acct', field: 'accountant_approved' },
                              { label: 'Admin', field: 'admin_approved' },
                            ].map(({ label, field }) => (
                              <span key={field} style={{
                                fontSize: '10px',
                                fontWeight: '600',
                                padding: '2px 6px',
                                borderRadius: '999px',
                                backgroundColor: r[field] ? '#d4edda' : '#f1f5f9',
                                color: r[field] ? '#155724' : '#64748b',
                                border: `1px solid ${r[field] ? '#c3e6cb' : '#cbd5e1'}`,
                              }}>
                                {r[field] ? '✓' : '○'} {label}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button className="btn-light" onClick={() => nav(`/request/${r.id}`)}>
                          View
                        </button>
                        {isPending(r) && (() => {
                          const role = userRole.toLowerCase();
                          const approvalCols = {
                            ceo: 'ceo_approved',
                            manager: 'manager_approved',
                            accountant: 'accountant_approved',
                            admin: 'admin_approved',
                          };
                          const myCol = approvalCols[role];
                          const hasApproved = myCol && r[myCol];

                          // Admin can only approve when exactly one of CEO/Manager is absent
                          // and the other two primary approvers have signed off
                          const adminNeeded = role === 'admin' && !hasApproved && (
                            (!r.ceo_approved && r.manager_approved && r.accountant_approved) ||
                            (r.ceo_approved && !r.manager_approved && r.accountant_approved)
                          );
                          const primaryCanApprove = ['ceo', 'manager', 'accountant'].includes(role) && !hasApproved;
                          const canApprove = primaryCanApprove || adminNeeded;

                          return (
                            <>
                              {canApprove && (
                                <button className="btn-primary" onClick={() => approve(r.id)} disabled={actionLoading !== null}>
                                  {actionLoading === r.id ? '...' : 'Approve'}
                                </button>
                              )}
                              {isAdmin && (
                                <button className="btn-danger" onClick={() => reject(r.id)} disabled={actionLoading !== null}>
                                  {actionLoading === r.id ? '...' : 'Reject'}
                                </button>
                              )}
                            </>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
