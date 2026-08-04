import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* =====================================================================
   COLE AQUI A CONFIG DO SEU PROJETO FIREBASE
   (Console Firebase → Configurações do projeto → Seus apps → SDK)
   ===================================================================== */
export const firebaseConfig = {
  
};

export const isConfigured = !firebaseConfig.apiKey.includes("SEU_API_KEY_AQUI");

export const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth = isConfigured ? getAuth(app) : null;
export const db = isConfigured ? getFirestore(app) : null;
