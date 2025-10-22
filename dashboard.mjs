/* dashboard.mjs
 - Initialize Firebase (same config)
 - List user's documents
 - Upload files to Storage, save metadata to Firestore
 - Encrypt file client-side (optional AES-GCM) before upload
 - Share documents with family by Aadhaar (stores sharedWith array of aadhaar numbers)
 - Delete documents (owner only)
 - Logging to 'logs'
*/

import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
  getAuth, signOut
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  getFirestore, collection, addDoc, setDoc, doc, getDoc, getDocs, query, where, orderBy, serverTimestamp, updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import {
  getStorage, ref as storageRef, uploadBytes, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

/* ========== REPLACE with your Firebase config (same as app.mjs) ========== */
const firebaseConfig = {
   apiKey: "AIzaSyBLzTmsDmEcbuz12Lr3yw9yTi74e82gOlk",
  authDomain: "share-19094.firebaseapp.com",
  projectId: "share-19094",
  storageBucket: "share-19094.firebasestorage.app",
  messagingSenderId: "274968364475",
  appId: "1:274968364475:web:6643acefb9707944e7b09e",
};
/* ======================================================================= */

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// UI
const userInfo = document.getElementById('userInfo');
const logoutBtn = document.getElementById('logoutBtn');
const uploadBtn = document.getElementById('uploadBtn');
const refreshBtn = document.getElementById('refreshBtn');
const docsList = document.getElementById('docsList');
const sharedList = document.getElementById('sharedList');

const docCategory = document.getElementById('docCategory');
const docTitle = document.getElementById('docTitle');
const docFile = document.getElementById('docFile');
const shareAadhaars = document.getElementById('shareAadhaars');
const encryptCheckbox = document.getElementById('encryptBeforeUpload');
const uploadMsg = document.getElementById('uploadMsg');

// helper: write log to Firestore
async function writeLog(userId, action, details = {}) {
  try {
    await addDoc(collection(db, 'logs'), { userId, action, details, ts: serverTimestamp() });
  } catch(e) { console.error('Log write failed', e) }
}

// Helper AES-GCM encrypt/decrypt using WebCrypto
async function generateKeyFromPassword(password) {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), {name:'PBKDF2'}, false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {name:'PBKDF2', salt, iterations: 200000, hash: 'SHA-256'},
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  return { key, salt };
}
async function encryptArrayBuffer(ab, password) {
  const { key, salt } = await generateKeyFromPassword(password);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, ab);
  // return concat: salt + iv + cipher
  const combined = new Uint8Array(salt.byteLength + iv.byteLength + cipher.byteLength);
  combined.set(new Uint8Array(salt),0);
  combined.set(new Uint8Array(iv), salt.byteLength);
  combined.set(new Uint8Array(cipher), salt.byteLength + iv.byteLength);
  return combined.buffer;
}

// get current "user object" (for demo we support two modes: firebase auth real uid or dev pseudo id)
function getCurrentUserId() {
  // If Firebase auth signed in: use uid
  const user = auth.currentUser;
  if(user) return user.uid;
  // else check if demo 'dev-' user created (stored in localStorage)
  return localStorage.getItem('dev_user_id') || null;
}

// Simple: in dev-mode index.app.mjs stored users under doc id 'dev-<phone>'
async function getDevUserDoc() {
  // find document in users collection where phone matches; for simplicity we query by 'aadhaar' if available
  // For demo we accept null
  return null;
}

// On load: display user info from localStorage (dev) or Firebase
async function initDashboard() {
  // If Firebase auth user exists, we show their user doc
  if(auth.currentUser){
    const uid = auth.currentUser.uid;
    const userDoc = await getDoc(doc(db, 'users', uid));
    const data = userDoc.exists() ? userDoc.data() : { email: auth.currentUser.email, phone: auth.currentUser.phoneNumber };
    userInfo.textContent = `${data.name || data.email || data.phone || uid}`;
    await writeLog(uid, 'dashboard_open', {});
    await loadDocumentsForUser(data);
  } else {
    // dev mode: read local stored demo user identifier
    const devId = localStorage.getItem('dev_user_id'); // e.g. 'dev-911234567890'
    if(!devId){
      // redirect to index (not authenticated)
      window.location = '/';
      return;
    }
    const userDoc = await getDoc(doc(db, 'users', devId));
    const data = userDoc.exists() ? userDoc.data() : { name: 'Dev User', aadhaar: null };
    userInfo.textContent = data.name || devId;
    await writeLog(devId, 'dashboard_open', {});
    await loadDocumentsForUser(data);
  }
}

// load documents: where owner == current user's aadhaar OR sharedWith contains user's aadhaar OR ownerUid == uid
async function loadDocumentsForUser(userData){
  docsList.innerHTML = 'Loading...';
  sharedList.innerHTML = '';
  // owner's documents (ownerId matches uid)
  try {
    const ownerQuery = query(collection(db,'documents'), orderBy('createdAt','desc'));
    const snapshot = await getDocs(ownerQuery);
    docsList.innerHTML = '';
    sharedList.innerHTML = '';
    snapshot.forEach(docSnap => {
      const d = docSnap.data();
      // For demo, show docs where ownerId === userData.aadhaar or ownerId === auth.uid
      const uid = auth.currentUser?.uid || localStorage.getItem('dev_user_id');
      const isOwner = (d.ownerId === (userData.aadhaar || uid) || d.ownerUid === uid);
      const isSharedWithUser = (userData.aadhaar && d.sharedWith?.includes(userData.aadhaar));
      // show in appropriate list
      if(isOwner){
        const el = makeDocElement(docSnap.id, d, true);
        docsList.appendChild(el);
      } else if(isSharedWithUser){
        const el = makeDocElement(docSnap.id, d, false);
        sharedList.appendChild(el);
      }
    });
    if(docsList.innerHTML === '') docsList.innerHTML = '<div class="small">No documents uploaded yet.</div>';
    if(sharedList.innerHTML === '') sharedList.innerHTML = '<div class="small">No documents shared with you.</div>';
  } catch(e) {
    console.error(e);
    docsList.innerHTML = 'Load failed: ' + e.message;
  }
}

function makeDocElement(docId, d, isOwner){
  const wrapper = document.createElement('div');
  wrapper.className = 'doc-item';
  const left = document.createElement('div');
  left.innerHTML = `<strong>${escapeHtml(d.title)}</strong><div class="small">${escapeHtml(d.category)} • ${new Date(d.createdAt?.toDate?.()||Date.now()).toLocaleString()}</div>`;
  const right = document.createElement('div');
  const viewBtn = document.createElement('button'); viewBtn.className='btn'; viewBtn.textContent='View';
  viewBtn.addEventListener('click', async ()=> {
    // get download URL and open in new tab
    try {
      const url = await getDownloadURL(storageRef(storage, d.storagePath));
      window.open(url, '_blank');
      await writeLog(getCurrentUserId()||'anon','view_doc',{docId});
    } catch(e){ alert('Could not get file: '+e.message) }
  });
  right.appendChild(viewBtn);

  const shareBtn = document.createElement('button'); shareBtn.className='btn'; shareBtn.textContent='Share';
  shareBtn.addEventListener('click', async ()=>{
    const aad = prompt('Enter family member Aadhaar to share with (12 digits):');
    if(!aad) return;
    try {
      const docRef = doc(db, 'documents', docId);
      const snap = await getDoc(docRef);
      const cur = snap.data().sharedWith || [];
      if(!cur.includes(aad)) cur.push(aad);
      await updateDoc(docRef, { sharedWith: cur });
      alert('Shared.');
      await writeLog(getCurrentUserId(),'share_doc',{docId,aad});
    } catch(e){ alert('Share failed: '+e.message) }
  });
  right.appendChild(shareBtn);

  if(isOwner){
    const delBtn = document.createElement('button'); delBtn.className='btn'; delBtn.textContent='Delete';
    delBtn.addEventListener('click', async ()=> {
      if(!confirm('Delete this document?')) return;
      try {
        // delete storage object then metadata
        await deleteObject(storageRef(storage, d.storagePath));
        await deleteDoc(doc(db, 'documents', docId));
        wrapper.remove();
        await writeLog(getCurrentUserId(),'delete_doc',{docId});
      } catch(e){ alert('Delete failed: '+e.message) }
    });
    right.appendChild(delBtn);
  }

  wrapper.appendChild(left); wrapper.appendChild(right);
  return wrapper;
}

// simple HTML escape
function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// Upload handler
uploadBtn.addEventListener('click', async ()=> {
  uploadMsg.textContent = '';
  const file = docFile.files[0];
  const title = docTitle.value.trim() || (file ? file.name : 'Untitled');
  const category = docCategory.value;
  const shareList = shareAadhaars.value.split(',').map(s=>s.trim()).filter(Boolean);
  const encrypt = encryptCheckbox.checked;

  if(!file){ uploadMsg.textContent = 'Select a file.'; return; }

  try{
    // read file as ArrayBuffer
    const ab = await file.arrayBuffer();
    let toUploadBuf = ab;
    let storageFilename = `docs/${Date.now()}_${file.name.replace(/\s+/g,'_')}`;

    if(encrypt){
      // prompt for a passphrase (user must store securely)
      const pass = prompt('Enter passphrase to encrypt the file (you must remember this to decrypt):');
      if(!pass){ uploadMsg.textContent = 'Encryption cancelled.'; return; }
      const enc = await encryptArrayBuffer(ab, pass);
      toUploadBuf = enc;
      storageFilename = storageFilename + '.enc';
    }

    // upload bytes
    const sRef = storageRef(storage, storageFilename);
    const res = await uploadBytes(sRef, toUploadBuf);
    const downloadURL = await getDownloadURL(sRef);

    const ownerUid = auth.currentUser?.uid || localStorage.getItem('dev_user_id') || null;
    const ownerId = (await getDoc(doc(db, 'users', ownerUid))).data()?.aadhaar || ownerUid;

    // Save metadata to Firestore
    const docMeta = {
      title, category, ownerUid: ownerUid || null, ownerId: ownerId || null,
      storagePath: storageFilename, mimeType: file.type, sharedWith: shareList,
      createdAt: serverTimestamp()
    };
    await addDoc(collection(db, 'documents'), docMeta);
    uploadMsg.textContent = 'Uploaded successfully.';
    await writeLog(ownerUid || ownerId, 'upload_doc', { title, storagePath: storageFilename });
    // refresh list
    await initDashboard();
  } catch(e){ console.error(e); uploadMsg.textContent = 'Upload failed: ' + e.message; }
});

// Refresh
refreshBtn.addEventListener('click', async ()=> {
  uploadMsg.textContent = 'Refreshing...';
  await initDashboard();
  uploadMsg.textContent = 'Refreshed.';
});

// Logout
logoutBtn.addEventListener('click', async ()=> {
  try {
    if(auth.currentUser) await signOut(auth);
    localStorage.removeItem('dev_user_id');
    window.location = '/';
  } catch(e){ console.error(e) }
});

// On page load
initDashboard();
