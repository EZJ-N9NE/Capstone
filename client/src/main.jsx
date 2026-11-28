/** Client entry point. Wraps the app in the sign-in and saved-events providers. */

import React from 'react';
import ReactDOM from 'react-dom/client';
import 'mapbox-gl/dist/mapbox-gl.css';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { FavoritesProvider } from './favorites.jsx';
import './App.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <FavoritesProvider>
        <App />
      </FavoritesProvider>
    </AuthProvider>
  </React.StrictMode>,
);
