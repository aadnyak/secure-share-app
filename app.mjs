/* app.mjs
 - Initialize Firebase
 - Register / Verify OTP (Firebase Phone Auth or simulation)
 - Create user doc in 'users' collection with {name, email, phone, aadhaar}
 - Log actions to 'logs' collection
*/

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
  getAuth, RecaptchaVerifier, signInWithPhoneNumber, signInWithCredential, PhoneAuthProvider
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  getFirestore, doc, setDoc, serverTimestamp, addDoc
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// ========== REPLACE with your Firebase config ==========
const firebaseConfig = {
  apiKey: "AIzaSyBLzTmsDmEcbuz12Lr3yw9yTi74e82gOlk",
  authDomain: "share-19094.firebaseapp.com",
  projectId: "share-19094",
  storageBucket: "share-19094.firebasestorage.app",
  messagingSenderId: "274968364475",
  appId: "1:274968364475:web:6643acefb9707944e7b09e",
};
// =======================================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// UI
const sendOtpBtn = document.getElementById('sendOtpBtn');
const simulateOtpBtn = document.getElementById('simulateOtpBtn');
const verifyOtpBtn = document.getElementById('verifyOtpBtn');
const authMsg = document.getElementById('authMsg');

let confirmationResult = null;
let simulatedOtp = null;

// helper: write log
async function writeLog(userIdentifier, action, details = {}) {
  try {
    await addDoc(db.collection ? db.collection('logs') : doc(db, 'logs'), { // compatibility
      userIdentifier, action, details, ts: serverTimestamp()
    });
  } catch(e) { console.log('log error', e) }
}

// ========== Firebase Phone OTP flow (reCAPTCHA) ==========
sendOtpBtn.addEventListener('click', async () => {
  const phone = document.getElementById('phone').value.trim();
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const aadhaar = document.getElementById('aadhaar').value.trim();

  if(!phone) { authMsg.textContent = 'Enter phone number.'; return; }
  authMsg.textContent = 'Initializing reCAPTCHA...';

  // render an invisible reCAPTCHA container
  window.recaptchaVerifier = new RecaptchaVerifier('sendOtpBtn', {
    size: 'invisible',
    callback: () => { /* reCAPTCHA solved */ }
  }, auth);

  try {
    confirmationResult = await signInWithPhoneNumber(auth, phone, window.recaptchaVerifier);
    authMsg.textContent = 'OTP sent to ' + phone;
    await writeLog(phone, 'otp_sent', { phone, name, email, aadhaar });
  } catch (err) {
    console.error(err);
    authMsg.textContent = 'Could not send OTP: ' + err.message;
  }
});

// ========== Dev-mode OTP simulation (no SMS) ==========
simulateOtpBtn.addEventListener('click', () => {
  simulatedOtp = Math.floor(100000 + Math.random()*900000).toString();
  console.log('SIMULATED OTP:', simulatedOtp);
  authMsg.textContent = `Simulated OTP: ${simulatedOtp} (check console).`;
});

// ========== Verify OTP (either real or simulated) ==========
verifyOtpBtn.addEventListener('click', async () => {
  const otp = document.getElementById('otp').value.trim();
  const phone = document.getElementById('phone').value.trim();
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const aadhaar = document.getElementById('aadhaar').value.trim();

  if(!otp) { authMsg.textContent = 'Enter OTP.'; return; }

  // if developer simulated OTP, accept it without signing via Firebase
  if(simulatedOtp && otp === simulatedOtp) {
    // create or update a local "pseudo-auth" user doc (simulate sign-in)
    try {
      // Use email+phone combined id for demo
      const userId = 'dev-' + phone.replace(/\D/g,'');
      await setDoc(doc(db, 'users', userId), {
        name, email, phone, aadhaar, createdAt: serverTimestamp()
      });
      await writeLog(userId, 'otp_simulated_verify', { phone, aadhaar });
      authMsg.textContent = 'Simulated verification successful. Redirecting...';
      setTimeout(()=> window.location = '/dashboard.html', 700);
      return;
    } catch (e) {
      console.error(e);
      authMsg.textContent = 'Simulated verification failed: '+e.message;
    }
  }

  // Real Firebase verification
  if(!confirmationResult) { authMsg.textContent = 'No OTP request in progress.'; return; }
  try {
    const cred = await confirmationResult.confirm(otp); // returns user credentials
    // on sign-in success, register or update user doc
    const phoneNumber = cred.user.phoneNumber;
    const uid = cred.user.uid;
    await setDoc(doc(db, 'users', uid), {
      name, email, phone: phoneNumber, aadhaar, createdAt: serverTimestamp()
    }, { merge: true });
    await writeLog(uid, 'otp_verify', { phone: phoneNumber, aadhaar });
    authMsg.textContent = 'Verified. Redirecting to dashboard...';
    setTimeout(()=> window.location = '/dashboard.html', 700);
  } catch(err) {
    console.error(err);
    authMsg.textContent = 'OTP verification failed: ' + err.message;
  }
});
