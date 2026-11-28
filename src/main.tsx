import React from "react";
import { createRoot } from "react-dom/client";
import { isDesktop } from "./desktop";
import StartupUpdate from "./StartupUpdate";
import App from "./App";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StartupUpdate>
      <App />
    </StartupUpdate>
  </React.StrictMode>,
);
if (!isDesktop && import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js");
