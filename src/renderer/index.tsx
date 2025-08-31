import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

// Import global styles
import './styles/globals.css';

/**
 * Renderer Process Entry Point
 * Initializes and renders the React application
 */

// Get the root element
const container = document.getElementById('root');

if (!container) {
  throw new Error('Failed to find the root element');
}

// Create React root
const root = createRoot(container);

// Render the application
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Hot module replacement for development
if (module.hot) {
  module.hot.accept('./App', () => {
    const NextApp = require('./App').default;
    root.render(
      <React.StrictMode>
        <NextApp />
      </React.StrictMode>
    );
  });
}

// Handle unhandled errors in renderer process
window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection in renderer:', event.reason);
  // Optionally show user-friendly error message
});

window.addEventListener('error', (event) => {
  console.error('Unhandled error in renderer:', event.error);
  // Optionally show user-friendly error message
});

// Export for testing
export default root;