import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";

const companyOptions = [
  { name: "", label: "Use existing logo (no change)", logo: "" },
  { name: "Tafron Technologies", label: "Tafron Technologies", logo: "/company-logos/Tafron_Logo.jpeg" },
  { name: "First Expects", label: "First Expects", logo: "/company-logos/first-expects-logo.svg" }
];

function getUserRole() {
  const token = localStorage.getItem("token");
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.role;
  } catch {
    return null;
  }
}

export default function ViewRequest() {
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userRole, setUserRole] = useState(null);
  const [selectedBuiltinLogo, setSelectedBuiltinLogo] = useState("");
  const [saving, setSaving] = useState(false);
  const { id } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    setUserRole(getUserRole());

    async function load() {
      try {
        const res = await api.get(`/requests/${id}`);
        if (!res.data) {
          setError("Request data is empty");
          return;
        }
        setRequest(res.data);
        const found = companyOptions.find(c => c.logo === res.data.logo_path);
        setSelectedBuiltinLogo(found?.logo || "");
      } catch (err) {
        console.error("Error loading request:", err);
        const errorMsg = err.response?.data?.message || err.message || "Unable to load request details.";
        setError(`Error: ${errorMsg}`);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) return <div>Loading request...</div>;
  if (error) return <div style={{ color: "red" }}>{error}</div>;
  if (!request) return <div>No request found.</div>;

  const normalizedItems = (() => {
    const source = request.items;
    if (Array.isArray(source)) return source;
    if (typeof source === "string") {
      try {
        let parsed = JSON.parse(source);
        if (typeof parsed === "string") parsed = JSON.parse(parsed);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === "object") return [parsed];
      } catch (e) {
        return [];
      }
    }
    if (source && typeof source === "object") return [source];
    return [];
  })();

  const renderLogo = () => {
    if (!request.logo_path) return "No logo";
    const isPublicLogo = request.logo_path.startsWith("/company-logos");
    const src = isPublicLogo ? request.logo_path : `http://localhost:5000/${request.logo_path}`;
    const isPdf = request.logo_path.toLowerCase().endsWith(".pdf");

    if (isPdf) {
      return (
        <a href={src} target="_blank" rel="noopener noreferrer">
          Download/View PDF
        </a>
      );
    }

    return <img src={src} alt="Company Logo" style={{ maxWidth: "200px", maxHeight: "120px" }} />;
  };

  const saveLogoChoice = async () => {
    if (!request || !selectedBuiltinLogo) return;
    setSaving(true);
    try {
      const payload = {
        company: request.company,
        type: request.type || "",
        amount: request.amount || 0,
        purpose: request.purpose || "",
        vehicle: request.vehicle || "",
        fuel_type: request.fuel_type || "",
        quantity: request.quantity || 0,
        date: request.date || "",
        requested_by: request.requested_by || "",
        advanced: request.advanced || 0,
        change: request.change || 0,
        account: request.account || "",
        items: request.items || [],
        approved_by: request.approved_by || "",
        authorized_by: request.authorized_by || "",
        company_logo: selectedBuiltinLogo
      };
      const res = await api.put(`/requests/${id}`, payload);
      setRequest(res.data);
      setError("Logo updated successfully");
      setTimeout(() => setError(""), 2500);
    } catch (err) {
      console.error(err);
      setError("Could not update logo selection.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: "800px", margin: "40px auto", padding: "20px", background: "#fff", borderRadius: "8px", boxShadow: "0 2px 12px rgba(0,0,0,0.1)" }}>
      <h2>Request Details (ID {request.id})</h2>
      <button style={{ marginBottom: "1rem", backgroundColor: "#1f3a8a", color: "#ffffff", border: "1px solid #12285f", borderRadius: "6px", padding: "10px 14px", fontWeight: "600", cursor: "pointer" }} onClick={() => navigate("/dashboard")}>Back to Dashboard</button>

      <div><strong>Company:</strong> {request.company}</div>
      <div><strong>Date:</strong> {request.date}</div>
      <div><strong>Requested By:</strong> {request.requested_by}</div>
      <div><strong>Amount:</strong> ${request.amount}</div>
      <div><strong>Status:</strong> {request.status}</div>
      <div><strong>Approved By:</strong> {request.approved_by}</div>
      <div><strong>Authorized By:</strong> {request.authorized_by}</div>
      <div><strong>Account:</strong> {request.account}</div>
      <div><strong>Logo:</strong> {renderLogo()}</div>
      <div><strong>Logo source path:</strong> {request.logo_path || "(none)"}</div>

      {userRole && ["manager", "ceo", "accountant"].includes(userRole) && (
        <div style={{ marginTop: "16px", padding: "12px", border: "1px solid #ccc", borderRadius: "5px" }}>
          <h4>Admin logo override</h4>
          <select
            value={selectedBuiltinLogo}
            onChange={(e) => setSelectedBuiltinLogo(e.target.value)}
            style={{ width: "100%", padding: "8px", marginBottom: "10px" }}
          >
            {companyOptions.map((opt) => (
              <option key={opt.logo} value={opt.logo}>{opt.label || opt.name}</option>
            ))}
          </select>
          <button
            onClick={saveLogoChoice}
            disabled={saving || !selectedBuiltinLogo}
            style={{ padding: "8px 12px", backgroundColor: "#007bff", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}
          >
            {saving ? "Saving..." : "Save built-in logo"}
          </button>
        </div>
      )}

      <div style={{ marginTop: "20px" }}>
        <h4>Items</h4>
        {(normalizedItems.length === 0) ? (
          <p style={{ color: "#666" }}>No items added to this request.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: "8px" }}>Description</th>
                <th style={{ border: "1px solid #ccc", padding: "8px" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {Array.isArray(normalizedItems) ? normalizedItems.map((item, idx) => (
                <tr key={idx}>
                  <td style={{ border: "1px solid #ccc", padding: "8px" }}>{item?.purpose || "N/A"}</td>
                  <td style={{ border: "1px solid #ccc", padding: "8px" }}>{item?.amount || "N/A"}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="2" style={{ border: "1px solid #ccc", padding: "8px", color: "red" }}>
                    Error: Items data is malformed. Please contact support.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
