import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { installErrorHandlers } from "../shared/errors/installErrorHandlers.js";
import { AppErrorBoundary } from "../ui/AppErrorBoundary.jsx";

installErrorHandlers(window);

createRoot(document.getElementById("root")).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
