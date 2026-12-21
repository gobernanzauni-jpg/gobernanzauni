
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import "./index.css"; // Estilos globales
import { AuthProvider } from './context/AuthContext.tsx'; // 래 IMPORTA EL PROVEEDOR
import './api/axiosConfig.ts'; // Importa el archivo para activar el interceptor
import ChatWidget from './components/ChatWidget.tsx';

const rootElement = document.getElementById("root");

if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
          <ChatWidget />
        </AuthProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
} else {
  console.error("No se encontró el elemento con id 'root'");
}

