"use client";
import { useEffect, useState } from "react";
import "./dark.css";
export default function Theme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setDark(localStorage.getItem("inknest-theme") === "dark");
      } catch {}
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("admin-dark", dark);
    return () => document.documentElement.classList.remove("admin-dark");
  }, [dark]);
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-pressed={dark}
      onClick={() => {
        try {
          localStorage.setItem("inknest-theme", dark ? "light" : "dark");
        } catch {}
        setDark(!dark);
      }}
    >
      {dark ? "浅色模式" : "深色模式"}
    </button>
  );
}
