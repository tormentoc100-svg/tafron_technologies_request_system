import { useState, useEffect } from "react";
import { api, setAuth } from "../api";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setAuth(token);
      setMessage({ type: "info", text: "Already logged in, redirecting to dashboard..." });
      setTimeout(() => nav("/dashboard"), 300);
    }
  }, [nav]);

  const login = async () => {
    setLoading(true);
    try {
      const res = await api.post("/login", {
        email: email.trim(),
        password,
      });
      localStorage.setItem("token", res.data.token);
      setAuth(res.data.token);
      setMessage({ type: "success", text: "Login successful! Redirecting..." });
      setTimeout(() => nav("/dashboard"), 500);
    } catch (err) {
      console.error(err);
      setMessage({
        type: "error",
        text:
          err.response?.data?.message ||
          err.response?.data?.msg ||
          (err.code === "ERR_NETWORK"
            ? "Cannot reach server. Ensure backend is running on port 5000."
            : "Login failed. Please check your credentials."),
      });
      setLoading(false);
    }
  };

  return (
    <>
      <div style={{
        height: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        background: 'linear-gradient(135deg, #ffffff, #dbeeff, #2a6fdb)',
        backgroundSize: '200% 200%',
        animation: 'gradientMove 6s ease infinite',
        fontFamily: "'Segoe UI', sans-serif",
        margin: 0,
        padding: 0,
        boxSizing: 'border-box'
      }}>
        <div style={{
          background: 'rgba(255, 255, 255, 0.95)',
          padding: '40px',
          borderRadius: '15px',
          width: '320px',
          boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          textAlign: 'center'
        }}>
          <div style={{
            fontSize: '22px',
            fontWeight: 'bold',
            marginBottom: '10px',
            color: '#1e3a8a'
          }}>
            tafr<span style={{ color: '#0ea5e9' }}>on</span> technologies
          </div>
          <div style={{
            fontSize: '12px',
            color: '#0ea5e9',
            marginBottom: '25px'
          }}>
            Your preferred technology partner
          </div>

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

          <input
            type="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              width: '100%',
              padding: '10px',
              margin: '10px 0',
              borderRadius: '8px',
              border: '1px solid #ccc',
              outline: 'none',
              transition: '0.3s',
              boxSizing: 'border-box'
            }}
            onFocus={(e) => e.target.style.borderColor = '#2a6fdb'}
            onBlur={(e) => e.target.style.borderColor = '#ccc'}
          />

          <div style={{ position: 'relative', margin: '10px 0' }}>
            <input
              type={showPassword ? "text" : "password"}
              id="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                borderRadius: '8px',
                border: '1px solid #ccc',
                outline: 'none',
                transition: '0.3s',
                boxSizing: 'border-box'
              }}
              onFocus={(e) => e.target.style.borderColor = '#2a6fdb'}
              onBlur={(e) => e.target.style.borderColor = '#ccc'}
            />
            <span
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#2a6fdb'
              }}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z" stroke="#2a6fdb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="12" cy="12" r="3" stroke="#2a6fdb" strokeWidth="2"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M2.99902 3L20.999 21M9.8433 9.91364C9.32066 10.4536 8.99902 11.1892 8.99902 12C8.99902 13.6569 10.3422 15 12 15C12.8215 15 13.5667 14.669 14.1086 14.133M6.49902 6.64715C4.59972 7.90034 3.15305 9.78394 2.45703 12C3.73128 16.0571 7.52159 19 12 19C13.9881 19 15.8414 18.4194 17.3988 17.4184M10.999 5.04939C11.328 5.01673 11.6617 5 11.999 5C16.4784 5 20.2687 7.94291 21.543 12C21.1771 13.5437 20.3872 14.9027 19.3379 16.002" stroke="#2a6fdb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </span>
          </div>

          <button
            onClick={login}
            disabled={loading}
            style={{
              width: '100%',
              padding: '10px',
              marginTop: '15px',
              border: 'none',
              borderRadius: '8px',
              background: 'linear-gradient(to right, #0ea5e9, #1e3a8a)',
              color: 'white',
              fontWeight: 'bold',
              cursor: 'pointer',
              transition: '0.3s',
              boxSizing: 'border-box'
            }}
            onMouseOver={(e) => {
              e.target.style.opacity = '0.9';
              e.target.style.transform = 'scale(1.02)';
            }}
            onMouseOut={(e) => {
              e.target.style.opacity = '1';
              e.target.style.transform = 'scale(1)';
            }}
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </div>
      </div>
    </>
  );
}
