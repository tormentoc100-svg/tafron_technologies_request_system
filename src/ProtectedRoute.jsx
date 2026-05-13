import { Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { setAuth } from "./api";

export default function ProtectedRoute({ children }) {
  const [isAuthorized, setIsAuthorized] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      setAuth(token);
      setIsAuthorized(true);
    } else {
      setIsAuthorized(false);
    }
  }, []);

  if (isAuthorized === null) {
    return <div style={{ padding: "20px", textAlign: "center" }}>Loading...</div>;
  }

  return isAuthorized ? children : <Navigate to="/" />;
}
