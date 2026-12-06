/* =========================================================
   CONFIGURACIÓN — el único archivo que tienes que tocar
   ========================================================= */

/* 1) CLAVES DE FIREBASE
   Pega aquí lo que te da Firebase (ver GUIA.html, paso 3).
   Mientras esto tenga los valores de ejemplo, la app funciona
   en "modo demo": solo guarda en este navegador y NO sincroniza. */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyADyg1F6IFDxZiW1d1yKhZDoHYTGnPbTdA",
  authDomain: "casamg-70c0e.firebaseapp.com",
  databaseURL: "https://casamg-70c0e-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "casamg-70c0e",
  storageBucket: "casamg-70c0e.appspot.com",
  messagingSenderId: "1058782893468",
  appId: "1:1058782893468:web:1808f7a51ed762cb42a459"
};

/* 2) ZONAS DE LA CASA
   Puedes renombrarlas, borrarlas o añadir más. El color es solo visual. */
window.ZONAS = [
  { nombre: "Cocina",     color: "#e8930c" },
  { nombre: "Baño",       color: "#1d8fd6" },
  { nombre: "Salón",      color: "#8b5cf6" },
  { nombre: "Dormitorio", color: "#db5f8a" },
  { nombre: "Exterior",   color: "#3f9c4b" },
  { nombre: "Mascotas",   color: "#b7791f" },
  { nombre: "General",    color: "#6b7280" }
];
