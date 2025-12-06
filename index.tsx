
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';

// Global error handler for startup crashes that happen before React mounts
window.addEventListener('error', (event) => {
  const root = document.getElementById('root');
  // Only replace content if the root is empty (React hasn't mounted) or if the error is critical
  if (root && (!root.hasChildNodes() || root.innerHTML.trim() === '')) {
    console.error("Global startup error:", event.error);
    root.innerHTML = `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; text-align: center; font-family: system-ui, -apple-system, sans-serif; background-color: #f8fafc; color: #334155; direction: ltr;">
        <div style="max-width: 500px; padding: 40px; background: white; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
            <h1 style="color: #ef4444; margin-bottom: 16px; font-size: 24px;">Failed to load the app</h1>
            <p style="margin-bottom: 24px; line-height: 1.6; color: #64748b;">We encountered an unexpected issue while loading the application resources.</p>
            <div style="background: #f1f5f9; padding: 12px; border-radius: 8px; text-align: left; font-family: monospace; font-size: 12px; margin-bottom: 24px; overflow-x: auto; border: 1px solid #e2e8f0; max-height: 200px;">
                ${event.message || (event.error && event.error.toString()) || 'Unknown Error'}
            </div>
            <button onclick="window.location.reload()" style="padding: 12px 24px; background-color: #2563eb; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; transition: opacity 0.2s;">
                Try Reloading
            </button>
        </div>
      </div>
    `;
  }
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
