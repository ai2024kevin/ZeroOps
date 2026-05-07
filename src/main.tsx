import React from "react";
import ReactDOM from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import App, { BypassApp } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles/design-tokens.css";

const mockUi = import.meta.env.VITE_MOCK_UI === "true";
const devAuthBypass = import.meta.env.VITE_DEV_AUTH_BYPASS === "true";
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;

if (mockUi) {
  import("./mock/MockApp").then(({ MockApp }) => {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <MockApp />
      </React.StrictMode>,
    );
  });
} else {
  if (!convexUrl) {
    throw new Error("Не задан VITE_CONVEX_URL. Запустите npx convex dev или настройте .env.local.");
  }

  const convex = new ConvexReactClient(convexUrl);

  if (devAuthBypass) {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <ErrorBoundary>
          <ConvexProvider client={convex}>
            <BypassApp />
          </ConvexProvider>
        </ErrorBoundary>
      </React.StrictMode>,
    );
  } else {
    ReactDOM.createRoot(document.getElementById("root")!).render(
      <React.StrictMode>
        <ErrorBoundary>
          <ConvexAuthProvider client={convex}>
            <App />
          </ConvexAuthProvider>
        </ErrorBoundary>
      </React.StrictMode>,
    );
  }
}
