import { useState, useEffect } from "react";
import { api } from "../api";
import { useNavigate } from "react-router-dom";

const companyOptions = [
  { name: "", label: "Select a company", logo: "" },
  { name: "Tafron Technologies", label: "Tafron Technologies", logo: "/company-logos/Tafron_Logo.jpeg" },
  { name: "First Expects", label: "First Expects", logo: "/company-logos/first-expects-logo.svg" }
];

function decodeJWT(token) {
  const payload = token.split('.')[1];
  const decoded = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  return decoded;
}

export default function NewRequest() {
  // ✅ Fuel-related states (must be OUTSIDE form)
  const [requestType, setRequestType] = useState("normal");
  const [vehicle, setVehicle] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [quantity, setQuantity] = useState("");

  // ✅ Main form
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    requested_by: '',
    advanced: '',
    change: '',
    account: [],
    items: [{ purpose: '', amount: '' }],
    approved_by: '',
    authorized_by: '',
    company: '',
    logo: null
  });
  const [companyLogoPath, setCompanyLogoPath] = useState("");
  const [message, setMessage] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(false);
  const [userRole, setUserRole] = useState("");
  const [requestCounter, setRequestCounter] = useState("0001");
  const [counterInput, setCounterInput] = useState("0001");
  const [counterLoading, setCounterLoading] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      try {
        const decoded = decodeJWT(token);
        setUserRole(decoded.role);
      } catch (e) {
        console.error("Failed to decode token", e);
      }
    }

    const loadCounter = async () => {
      try {
        const res = await api.get("/request-counter");
        const formatted = res.data?.formatted || String(res.data?.value || 1).padStart(4, "0");
        setRequestCounter(formatted);
        setCounterInput(formatted);
      } catch (e) {
        console.error("Failed to load request counter", e);
      }
    };

    loadCounter();
  }, []);

  const canEditCounter = userRole.toLowerCase() === "accountant";

  const handleCounterInputChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 4);
    setCounterInput(digitsOnly);
  };

  const saveCounter = async () => {
    if (!canEditCounter) return;

    if (!/^\d{4}$/.test(counterInput)) {
      setMessage({ type: "error", text: "Counter must be exactly 4 digits." });
      return;
    }

    setCounterLoading(true);
    try {
      const res = await api.put("/request-counter", { value: counterInput });
      const formatted = res.data?.formatted || String(res.data?.value || 1).padStart(4, "0");
      setRequestCounter(formatted);
      setCounterInput(formatted);
      setMessage({ type: "success", text: "Request counter updated." });
    } catch (err) {
      console.error(err);
      setMessage({
        type: "error",
        text: err.response?.data?.message || "Failed to update request counter"
      });
    } finally {
      setCounterLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  const handleCompanySelect = (e) => {
    const selected = e.target.value;
    const entry = companyOptions.find((c) => c.name === selected);
    setForm(prev => ({
      ...prev,
      company: selected,
      logo: entry?.logo ? null : prev.logo
    }));
    setCompanyLogoPath(entry?.logo || "");
  };

  const handleAccountChange = (account) => {
    const accounts = form.account.includes(account)
      ? form.account.filter(a => a !== account)
      : [...form.account, account];
    setForm({ ...form, account: accounts });
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...form.items];
    newItems[index][field] = value;
    setForm({ ...form, items: newItems });
  };

  const addItem = () => {
    setForm({ ...form, items: [...form.items, { purpose: '', amount: '' }] });
  };

  const removeItem = (index) => {
    const newItems = form.items.filter((_, i) => i !== index);
    setForm({ ...form, items: newItems });
  };

  const handleFileChange = (e) => {
    setForm({ ...form, logo: e.target.files[0] });
  };

  const submit = async () => {
    if (!form.company) {
      setMessage({ type: 'error', text: 'Company must be selected.' });
      return;
    }

    if (requestType === "fuel") {
  if (!vehicle || !fuelType || !quantity) {
    setMessage({
      type: "error",
      text: "Please fill all fuel request fields."
    });
    return;
  }
}

    setLoading(true);
    try {
      const formData = new FormData();
      Object.keys(form).forEach(key => {
        if (key === 'account') {
          formData.append(key, form[key].join(','));
        } else if (key === 'items') {
          formData.append(key, JSON.stringify(form[key]));
        } else if (key === 'logo' && form[key]) {
          formData.append(key, form[key]);
        } else if (key !== 'logo') {
          formData.append(key, form[key]);
        }
      });

      // ✅ Add fuel data if fuel request
      formData.append('type', requestType);
      if (requestType === 'fuel') {
        formData.append('vehicle', vehicle);
        formData.append('fuel_type', fuelType);
        formData.append('quantity', quantity);
      }

      if (requestType === "fuel") {
        formData.set("items", JSON.stringify([])); // clear normal request items
      }

      if (!form.logo && companyLogoPath) {
        formData.append('company_logo', companyLogoPath);
      }

      await api.post("/requests", formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setMessage({ type: "success", text: "Request submitted successfully!" });
      setTimeout(() => nav("/dashboard"), 1000);
    } catch (err) {
      console.error(err);
      setMessage({
        type: "error",
        text: err.response?.data?.message || "Failed to submit request"
      });
      setLoading(false);
    }
  };

  const downloadForm = () => {
    const payload = {
      ...form,
      companyLogo: companyLogoPath,
      generatedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `request_${form.company || 'unknown'}_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setMessage({ type: 'success', text: 'Request form downloaded (JSON) successfully.' });
  };

  const printForm = () => {
    window.print();
  };

  return (
  <div style={{
      fontFamily: 'Arial, sans-serif',
      background: '#f5f5f5',
      padding: '20px',
      minHeight: '100vh'
    }}>
      <div style={{
        width: '800px',
        margin: 'auto',
        background: '#fff',
        padding: '30px',
        borderRadius: '10px',
        boxShadow: '0 0 10px rgba(0,0,0,0.1)'
      }}>
        <h1 style={{ textAlign: 'center', marginBottom: '20px', letterSpacing: '2px' }}>REQUISITION FORM</h1>

        <div style={{ textAlign: 'center', marginBottom: '16px' }}>
          <label
            style={{
              display: 'block',
              color: 'red',
              fontFamily: '"Bodoni MT Black", serif',
              fontSize: '16px',
              marginBottom: '6px'
            }}
          >
            Request Number
          </label>
          {canEditCounter ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="text"
                value={counterInput}
                onChange={handleCounterInputChange}
                maxLength={4}
                style={{
                  width: '90px',
                  textAlign: 'center',
                  color: 'red',
                  fontFamily: '"Bodoni MT Black", serif',
                  fontSize: '16px',
                  border: '1px solid #ccc',
                  borderRadius: '4px',
                  padding: '4px 6px'
                }}
              />
              <button
                type="button"
                onClick={saveCounter}
                disabled={counterLoading}
                style={{
                  backgroundColor: '#b91c1c',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '6px 10px',
                  cursor: 'pointer'
                }}
              >
                {counterLoading ? 'Saving...' : 'Set'}
              </button>
            </div>
          ) : (
            <div
              style={{
                color: 'red',
                fontFamily: '"Bodoni MT Black", serif',
                fontSize: '16px'
              }}
            >
              {requestCounter}
            </div>
          )}
        </div>

        {userRole && (
          <div style={{ textAlign: 'center', marginBottom: '20px', fontSize: '16px', color: '#666' }}>
            You are signed in as {userRole}
          </div>
        )}

        {message.text && (
          <div style={{
            marginBottom: '20px',
            padding: '12px',
            borderRadius: '4px',
            backgroundColor: message.type === "error" ? "#f8d7da" : "#d4edda",
            color: message.type === "error" ? "#721c24" : "#155724",
            border: `1px solid ${message.type === "error" ? "#f5c6cb" : "#c3e6cb"}`
          }}>
            {message.text}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
          <div style={{ width: '48%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Date</label>
            <input
              type="date"
              name="date"
              value={form.date}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
            />
          </div>
          <div style={{ width: '48%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Requested By</label>
            <input
              type="text"
              name="requested_by"
              value={form.requested_by}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '15px' }}>
          <div style={{ width: '48%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Advanced ($)</label>
            <input
              type="number"
              name="advanced"
              value={form.advanced}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
            />
          </div>
          <div style={{ width: '48%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Change ($)</label>
            <input
              type="number"
              name="change"
              value={form.change}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
            />
          </div>
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Account</label>
          <div style={{ display: 'flex', gap: '20px', marginTop: '5px' }}>
            {['ZWG', 'EcoCash', 'USD'].map(acc => (
              <label key={acc}>
                <input
                  type="checkbox"
                  checked={form.account.includes(acc)}
                  onChange={() => handleAccountChange(acc)}
                /> {acc}
              </label>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Company</label>

            <div style={{ marginBottom: '15px' }}>
  <label style={{ fontWeight: 'bold' }}>Request Type</label>
  <select
    value={requestType}
    onChange={(e) => setRequestType(e.target.value)}
    style={{ width: '100%', padding: '5px', marginTop: '5px' }}
  >
    <option value="normal">Normal Request</option>
    <option value="fuel">Fuel Request</option>
  </select>
</div>

          <select
            name="company"
            value={form.company}
            onChange={handleCompanySelect}
            style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none', background: '#fff' }}
          >
            {companyOptions.map((c) => (
              <option key={c.name} value={c.name}>{c.label}</option>
            ))}
          </select>
        </div>

        {companyLogoPath && (
          <div style={{ marginBottom: '15px', display: 'flex', alignItems: 'center' }}>
            <div style={{ fontWeight: 'bold', marginRight: '10px' }}>Preselected Logo:</div>
            <img src={companyLogoPath} alt="Company Logo" style={{ maxHeight: '60px', objectFit: 'contain', border: '1px solid #ccc', borderRadius: '4px' }} />
          </div>
        )}

        {!companyLogoPath && (
          <div style={{ marginBottom: '15px' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Upload/Override Logo (optional)</label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.svg"
              onChange={handleFileChange}
              style={{ width: '100%' }}
            />
          </div>
        )}

{requestType === "normal" && (
  <>
    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '20px' }}>
      <thead>
        <tr>
          <th style={{ border: '1px solid #000', padding: '10px', textAlign: 'left', background: '#eee' }}>
            Purpose / Description
          </th>
          <th style={{ border: '1px solid #000', padding: '10px', textAlign: 'left', background: '#eee' }}>
            Amount ($)
          </th>
          <th style={{ border: '1px solid #000', padding: '10px', textAlign: 'left', background: '#eee' }}>
            Actions
          </th>
        </tr>
      </thead>
      <tbody>
        {form.items.map((item, index) => (
          <tr key={index}>
            <td style={{ border: '1px solid #000', padding: '10px' }}>
              <input
                type="text"
                value={item.purpose}
                onChange={(e) => handleItemChange(index, 'purpose', e.target.value)}
                style={{ width: '100%', border: 'none', outline: 'none' }}
              />
            </td>
            <td style={{ border: '1px solid #000', padding: '10px' }}>
              <input
                type="number"
                value={item.amount}
                onChange={(e) => handleItemChange(index, 'amount', e.target.value)}
                style={{ width: '100%', border: 'none', outline: 'none' }}
              />
            </td>
            <td style={{ border: '1px solid #000', padding: '10px' }}>
              <button type="button" onClick={() => removeItem(index)} style={{ color: 'red' }}>
                Remove
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>

    {/* KEEP THIS BUTTON INSIDE NORMAL BLOCK */}
    <button
      type="button"
      onClick={addItem}
      style={{
        marginTop: '10px',
        backgroundColor: '#000000',
        color: '#cfefff',
        padding: '5px 10px',
        border: 'none',
        borderRadius: '4px',
        cursor: 'pointer'
      }}
    >
      Add Item
    </button>
  </>
)}

        {requestType === "fuel" && (
          <div style={{ marginTop: '20px', border: '1px solid #ddd', padding: '15px', borderRadius: '4px' }}>
            <h3 style={{ marginTop: 0 }}>Fuel Request Details</h3>
            
            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Car Model</label>
              <input
                type="text"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
              />
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Fuel Type</label>
              <input
                type="text"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
                style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
              />
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Fuel Quantity (Litres)</label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none' }}
              />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '30px' }}>
          <div style={{ width: '45%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Approved By</label>
            <input
              type="text"
              name="approved_by"
              value={form.approved_by}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none', marginTop: '20px' }}
            />
          </div>
          <div style={{ width: '45%' }}>
            <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '5px' }}>Authorized By</label>
            <input
              type="text"
              name="authorized_by"
              value={form.authorized_by}
              onChange={handleInputChange}
              style={{ width: '100%', border: 'none', borderBottom: '1px solid #000', padding: '5px', outline: 'none', marginTop: '20px' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '30px' }}>
          <button
            style={{
              flex: 1,
              backgroundColor: '#007bff',
              color: 'white',
              padding: '10px 20px',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
            onClick={submit}
            disabled={loading}
          >
            {loading ? 'Submitting...' : 'Submit Request'}
          </button>
          <button
            style={{
              flex: 1,
              backgroundColor: '#17a2b8',
              color: 'white',
              padding: '10px 20px',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
            onClick={downloadForm}
          >
            Download JSON
          </button>
          <button
            style={{
              flex: 1,
              backgroundColor: '#28a745',
              color: 'white',
              padding: '10px 20px',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
            onClick={printForm}
          >
            Print Form
          </button>
          <button
            style={{
              flex: 1,
              backgroundColor: '#6c757d',
              color: 'white',
              padding: '10px 20px',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
            onClick={() => nav("/dashboard")}
            disabled={loading}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
