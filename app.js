// ====================================================== //
// Women Safety Alert System - Final Simple Version
// Visible pages: Home, Register, User Login/Dashboard
// Hidden admin access: index.html#admin
// Persistent login: localStorage
// Real automatic SMS/WhatsApp: Netlify Function + Twilio/WhatsApp API
// ====================================================== //

const firebaseConfig = {
  apiKey: "AIzaSyDVSci5TbCNfXChoHLvGK3N6GKiUDs75z4",
  authDomain: "women-safety-system-cd1fa.firebaseapp.com",
  projectId: "women-safety-system-cd1fa",
  storageBucket: "women-safety-system-cd1fa.firebasestorage.app",
  messagingSenderId: "84769025071",
  appId: "1:84769025071:web:c99771f17edcefa54c2ada",
  measurementId: "G-1S3K47QHKY"
};

// Replace this with real security organization number in international format.
// Pakistan example: 923001234567. Do not use starting 0.
const SECURITY_CONTACTS = [
  { name: "Security Organization", phone: "923497953495" }
];

const ADMIN_PASSWORD = "admin123";
const SESSION_KEY = "womenSafetyLoggedInUser";
const ALERT_FUNCTION_URL = "/.netlify/functions/send-alert";

let db = null;
let firebaseReady = false;
let currentUser = null;
let generatedOtp = null;
let otpPhone = null;
let phoneVerified = false;

try {
  if (window.firebase && firebaseConfig.apiKey) {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    firebaseReady = true;
  }
} catch (error) {
  console.error("Firebase initialization error:", error);
  firebaseReady = false;
}

const pages = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll("[data-page]");

navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const targetPage = button.getAttribute("data-page");
    showPage(targetPage);
  });
});

window.addEventListener("load", () => {
  restoreSavedLogin();

  if (window.location.hash === "#admin") {
    showPage("adminLoginPage");
    return;
  }

  if (currentUser) {
    showUserDashboard(false);
  }
});

window.addEventListener("hashchange", () => {
  if (window.location.hash === "#admin") {
    showPage("adminLoginPage");
  }
});

// Hidden shortcut for admin page.
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "a") {
    showPage("adminLoginPage");
  }
});

function showPage(pageId) {
  if (pageId === "loginPage" && currentUser) {
    showUserDashboard(true);
    return;
  }

  pages.forEach((page) => page.classList.remove("active-page"));

  const selectedPage = document.getElementById(pageId);
  if (selectedPage) selectedPage.classList.add("active-page");

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("active");
    if (btn.getAttribute("data-page") === pageId) btn.classList.add("active");
  });

  if (pageId === "adminLoginPage" || pageId === "adminDashboardPage" || pageId === "userDashboardPage") {
    document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateNavigationState() {
  const loginNavBtn = document.getElementById("loginNavBtn");
  if (!loginNavBtn) return;

  if (currentUser) {
    loginNavBtn.textContent = "Dashboard";
    loginNavBtn.setAttribute("data-page", "userDashboardPage");
  } else {
    loginNavBtn.textContent = "User Login";
    loginNavBtn.setAttribute("data-page", "loginPage");
  }
}

function saveLogin(user) {
  const safeUser = {
    id: user.id,
    name: user.name,
    phone: user.phone,
    cnicMasked: user.cnicMasked,
    verificationStatus: user.verificationStatus || "pending",
    emergencyContacts: Array.isArray(user.emergencyContacts) ? user.emergencyContacts : []
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(safeUser));
  currentUser = safeUser;
  updateNavigationState();
}

function restoreSavedLogin() {
  try {
    const savedUser = localStorage.getItem(SESSION_KEY);
    if (!savedUser) {
      updateNavigationState();
      return;
    }

    currentUser = JSON.parse(savedUser);
    updateNavigationState();
  } catch (error) {
    localStorage.removeItem(SESSION_KEY);
    currentUser = null;
    updateNavigationState();
  }
}

function clearLogin() {
  currentUser = null;
  localStorage.removeItem(SESSION_KEY);
  updateNavigationState();
}

function showUserDashboard(shouldScroll = true) {
  if (!currentUser) {
    showPage("loginPage");
    return;
  }

  document.getElementById("userInfo").innerHTML = `
    <strong>Name:</strong> ${escapeHTML(currentUser.name)} |
    <strong>Phone:</strong> ${escapeHTML(currentUser.phone)} |
    <strong>CNIC:</strong> ${escapeHTML(currentUser.cnicMasked)} |
    <strong>Verification:</strong> ${escapeHTML(currentUser.verificationStatus || "pending")}
  `;

  pages.forEach((page) => page.classList.remove("active-page"));
  document.getElementById("userDashboardPage").classList.add("active-page");
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.remove("active"));

  loadUserAlertHistory();

  if (shouldScroll) window.scrollTo({ top: 0, behavior: "smooth" });
}

function cleanPhone(phone) {
  return String(phone || "").replace(/\s+/g, "").replace(/[^0-9]/g, "").replace(/^0/, "92");
}

function toE164(phone) {
  const cleaned = cleanPhone(phone);
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
}

function cleanCNIC(cnic) {
  return String(cnic || "").replace(/-/g, "").replace(/\s+/g, "");
}

function isValidCNIC(cnic) {
  return /^[0-9]{13}$/.test(cleanCNIC(cnic));
}

function maskCNIC(cnic) {
  const cleaned = cleanCNIC(cnic);
  if (cleaned.length !== 13) return "Invalid CNIC";
  return `${cleaned.slice(0, 5)}-*******-${cleaned.slice(12)}`;
}

function formatDateTime(dateString) {
  if (!dateString) return "N/A";
  return new Date(dateString).toLocaleString();
}

function createMapLink(latitude, longitude) {
  return `https://www.google.com/maps?q=${latitude},${longitude}`;
}

function escapeHTML(value) {
  if (value === undefined || value === null) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showMessage(elementId, message, isError = false) {
  const element = document.getElementById(elementId);
  if (!element) return;
  element.textContent = message;
  element.style.color = isError ? "#c90000" : "#86175b";
}

function showAlertNote(message, isError = false) {
  const box = document.getElementById("alertLinksBox");
  if (!box) return;
  box.classList.add("show");
  box.innerHTML = `<strong>${isError ? "Issue:" : "Status:"}</strong> ${escapeHTML(message)}`;
  box.style.borderColor = isError ? "#e2a0a0" : "#eed7e6";
}

function requireFirebase(statusElementId) {
  if (!firebaseReady || !db) {
    showMessage(statusElementId, "Firebase connection not ready. Check internet, Firebase config and Firestore rules.", true);
    return false;
  }
  return true;
}

async function hashText(text) {
  const encodedText = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encodedText);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getStatusClass(status) {
  if (status === "pending") return "status-pending";
  if (status === "in_progress") return "status-progress";
  if (status === "resolved") return "status-resolved";
  if (status === "verified") return "status-verified";
  if (status === "rejected") return "status-rejected";
  if (status === "sent") return "status-sent";
  if (status === "failed") return "status-failed";
  return "";
}

function uniqueContacts(contacts) {
  const map = new Map();
  contacts.forEach((contact) => {
    const phone = cleanPhone(contact.phone);
    if (!phone) return;
    map.set(phone, {
      name: contact.name || "Emergency Contact",
      phone
    });
  });
  return Array.from(map.values());
}

function getLocationOnce(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function getLocationWithFallback() {
  if (!navigator.geolocation) {
    throw new Error("GPS/location is not supported by this browser.");
  }

  try {
    return await getLocationOnce({
      enableHighAccuracy: true,
      timeout: 22000,
      maximumAge: 0
    });
  } catch (firstError) {
    // Desktop browsers often fail with high accuracy. Retry with low accuracy.
    return await getLocationOnce({
      enableHighAccuracy: false,
      timeout: 30000,
      maximumAge: 600000
    });
  }
}

function getLocationErrorMessage(error) {
  if (window.location.protocol === "file:") {
    return "Location failed. Open this project through Live Server or Netlify HTTPS, not direct file:/// path. Also allow location permission and turn on Windows/mobile location.";
  }

  if (error && error.code === 1) return "Location permission denied. Click the location icon in browser address bar, allow location, then reload.";
  if (error && error.code === 2) return "Location unavailable. Turn on device GPS/location service and internet, then try again.";
  if (error && error.code === 3) return "Location request timed out. Use mobile phone or open through HTTPS/Live Server and turn on location service.";

  return error && error.message ? error.message : "Location could not be detected.";
}

// ====================================================== //
// Demo OTP
// ====================================================== //
document.getElementById("sendOtpBtn").addEventListener("click", () => {
  const phone = cleanPhone(document.getElementById("regPhone").value);

  if (!phone || phone.length < 10) {
    showMessage("otpStatus", "Please enter a valid phone number first.", true);
    return;
  }

  generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
  otpPhone = phone;
  phoneVerified = false;

  showMessage("otpStatus", `Demo OTP generated. Testing OTP: ${generatedOtp}`);
});

document.getElementById("verifyOtpBtn").addEventListener("click", () => {
  const phone = cleanPhone(document.getElementById("regPhone").value);
  const enteredOtp = document.getElementById("otpInput").value.trim();

  if (!generatedOtp) {
    showMessage("otpStatus", "Please generate OTP first.", true);
    return;
  }

  if (phone !== otpPhone) {
    showMessage("otpStatus", "Phone number changed. Generate OTP again.", true);
    return;
  }

  if (enteredOtp === generatedOtp) {
    phoneVerified = true;
    showMessage("otpStatus", "Phone verified successfully.");
  } else {
    showMessage("otpStatus", "Invalid OTP.", true);
  }
});

// ====================================================== //
// Registration
// ====================================================== //
document.getElementById("registerForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireFirebase("registerStatus")) return;

  try {
    const name = document.getElementById("regName").value.trim();
    const phone = cleanPhone(document.getElementById("regPhone").value);
    const cnic = document.getElementById("regCnic").value.trim();
    const address = document.getElementById("regAddress").value.trim();
    const contact1Name = document.getElementById("contact1Name").value.trim();
    const contact1Phone = cleanPhone(document.getElementById("contact1Phone").value);
    const contact2Name = document.getElementById("contact2Name").value.trim();
    const contact2Phone = cleanPhone(document.getElementById("contact2Phone").value);

    if (!name || !phone || !cnic || !address || !contact1Name || !contact1Phone) {
      showMessage("registerStatus", "Please fill all required fields.", true);
      return;
    }

    if (!phoneVerified) {
      showMessage("registerStatus", "Please verify phone number using demo OTP.", true);
      return;
    }

    if (!isValidCNIC(cnic)) {
      showMessage("registerStatus", "Invalid CNIC. CNIC must contain 13 digits.", true);
      return;
    }

    showMessage("registerStatus", "Creating profile. Please wait...");

    const cnicHash = await hashText(cleanCNIC(cnic));
    const duplicateSnapshot = await db.collection("users").where("cnicHash", "==", cnicHash).get();

    if (!duplicateSnapshot.empty) {
      showMessage("registerStatus", "This CNIC is already registered. Please login.", true);
      return;
    }

    const userData = {
      name,
      phone,
      gender: "female",
      cnicHash,
      cnicMasked: maskCNIC(cnic),
      address,
      phoneVerified: true,
      verificationStatus: "pending",
      emergencyContacts: [
        { name: contact1Name, phone: contact1Phone },
        { name: contact2Name || "", phone: contact2Phone || "" }
      ].filter((contact) => contact.phone),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAtClient: new Date().toISOString()
    };

    const docRef = await db.collection("users").add(userData);
    saveLogin({ id: docRef.id, ...userData });

    document.getElementById("registerForm").reset();
    generatedOtp = null;
    otpPhone = null;
    phoneVerified = false;

    showMessage("registerStatus", "Profile created successfully. You are logged in now.");
    showUserDashboard();
  } catch (error) {
    console.error(error);
    showMessage("registerStatus", "Profile could not be created. Check Firestore rules and Firebase config.", true);
  }
});

// ====================================================== //
// Login
// ====================================================== //
document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireFirebase("loginStatus")) return;

  try {
    const phone = cleanPhone(document.getElementById("loginPhone").value);
    const cnic = document.getElementById("loginCnic").value.trim();

    if (!phone || !cnic) {
      showMessage("loginStatus", "Please enter phone number and CNIC.", true);
      return;
    }

    if (!isValidCNIC(cnic)) {
      showMessage("loginStatus", "Invalid CNIC format.", true);
      return;
    }

    showMessage("loginStatus", "Checking profile...");

    const cnicHash = await hashText(cleanCNIC(cnic));
    const snapshot = await db.collection("users").where("phone", "==", phone).where("cnicHash", "==", cnicHash).get();

    if (snapshot.empty) {
      showMessage("loginStatus", "No user found with this phone and CNIC.", true);
      return;
    }

    const userDoc = snapshot.docs[0];
    saveLogin({ id: userDoc.id, ...userDoc.data() });

    document.getElementById("loginForm").reset();
    showMessage("loginStatus", "Login successful. Dashboard opened.");
    showUserDashboard();
  } catch (error) {
    console.error(error);
    showMessage("loginStatus", "Login failed. Check Firebase connection.", true);
  }
});

document.getElementById("logoutUserBtn").addEventListener("click", () => {
  clearLogin();
  document.getElementById("userInfo").innerHTML = "";
  document.getElementById("userAlertHistory").innerHTML = "";
  const box = document.getElementById("alertLinksBox");
  box.classList.remove("show");
  box.innerHTML = "";
  showPage("homePage");
});

// ====================================================== //
// SOS Alert
// ====================================================== //
document.getElementById("sosBtn").addEventListener("click", async () => {
  if (!currentUser) {
    showMessage("sosStatus", "Please login first.", true);
    showPage("loginPage");
    return;
  }

  if (!requireFirebase("sosStatus")) return;

  const sosBtn = document.getElementById("sosBtn");
  sosBtn.disabled = true;
  document.getElementById("alertLinksBox").classList.remove("show");
  document.getElementById("alertLinksBox").innerHTML = "";

  if (window.location.protocol === "file:") {
    showAlertNote("You opened the project with file:/// path. For reliable GPS and automatic backend notification, open it with VS Code Live Server or deploy on Netlify HTTPS.", true);
  }

  showMessage("sosStatus", "Getting live GPS location. Please allow location permission...");

  try {
    const position = await getLocationWithFallback();
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const accuracy = position.coords.accuracy;
    const mapLink = createMapLink(latitude, longitude);
    const alertTime = new Date().toISOString();

    const contacts = uniqueContacts([
      ...SECURITY_CONTACTS,
      ...(Array.isArray(currentUser.emergencyContacts) ? currentUser.emergencyContacts : [])
    ]);

    const emergencyMessage =
      `EMERGENCY ALERT!\n\n` +
      `Name: ${currentUser.name}\n` +
      `Phone: ${currentUser.phone}\n` +
      `CNIC/Reference: ${currentUser.cnicMasked}\n` +
      `Time: ${formatDateTime(alertTime)}\n` +
      `Live Location: ${mapLink}\n\n` +
      `This user needs immediate security help.`;

    const alertDoc = await db.collection("alerts").add({
      userId: currentUser.id,
      userName: currentUser.name,
      userPhone: currentUser.phone,
      userCnicMasked: currentUser.cnicMasked,
      location: { latitude, longitude, accuracy },
      mapLink,
      emergencyMessage,
      contacts,
      status: "pending",
      deliveryStatus: "pending",
      alertTime,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    showMessage("sosStatus", "SOS alert saved. Sending automatic SMS/WhatsApp through backend...");

    const delivery = await sendAlertThroughBackend(contacts, emergencyMessage, alertDoc.id);

    await db.collection("alerts").doc(alertDoc.id).update({
      deliveryStatus: delivery.success ? "sent" : "failed",
      deliveryMessage: delivery.message,
      deliveryUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (delivery.success) {
      showMessage("sosStatus", "SOS alert sent successfully to security organization and parent contacts.");
      showAlertNote("Automatic backend notification completed. Alert is also saved in Firebase admin dashboard.");
    } else {
      showMessage("sosStatus", "SOS alert saved in Firebase, but automatic SMS/WhatsApp backend is not configured yet.", true);
      showAlertNote(delivery.message, true);
    }

    loadUserAlertHistory();
  } catch (error) {
    console.error(error);
    showMessage("sosStatus", getLocationErrorMessage(error), true);
  } finally {
    sosBtn.disabled = false;
  }
});

async function sendAlertThroughBackend(contacts, message, alertId) {
  if (!contacts.length) {
    return {
      success: false,
      message: "No security or parent emergency contact found. Add emergency contact in user profile."
    };
  }

  if (window.location.protocol === "file:") {
    return {
      success: false,
      message: "Automatic SMS/WhatsApp cannot run from direct file:/// path. Deploy on Netlify and configure Twilio/WhatsApp API environment variables."
    };
  }

  try {
    const response = await fetch(ALERT_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contacts, message, alertId })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        message: data.message || "Backend notification function failed. Check Netlify function logs and API credentials."
      };
    }

    return {
      success: true,
      message: data.message || "SMS/WhatsApp sent through backend."
    };
  } catch (error) {
    console.error("Backend notification error:", error);
    return {
      success: false,
      message: "Backend function is not available in this environment. Use Netlify deployment with Twilio SMS/WhatsApp API keys for real automatic sending."
    };
  }
}

async function loadUserAlertHistory() {
  if (!currentUser || !firebaseReady || !db) return;

  const tbody = document.getElementById("userAlertHistory");
  tbody.innerHTML = `<tr><td colspan="3">Loading...</td></tr>`;

  try {
    const snapshot = await db.collection("alerts").where("userId", "==", currentUser.id).get();

    if (snapshot.empty) {
      tbody.innerHTML = `<tr><td colspan="3">No alert history found.</td></tr>`;
      return;
    }

    const alerts = [];
    snapshot.forEach((doc) => alerts.push({ id: doc.id, ...doc.data() }));
    alerts.sort((a, b) => new Date(b.alertTime) - new Date(a.alertTime));

    tbody.innerHTML = alerts.map((alert) => `
      <tr>
        <td>${formatDateTime(alert.alertTime)}</td>
        <td><a href="${alert.mapLink}" target="_blank" rel="noopener">Open Location</a></td>
        <td class="${getStatusClass(alert.status)}">${escapeHTML(alert.status)}</td>
      </tr>
    `).join("");
  } catch (error) {
    console.error(error);
    tbody.innerHTML = `<tr><td colspan="3">Error loading alert history.</td></tr>`;
  }
}

// ====================================================== //
// Admin
// ====================================================== //
document.getElementById("adminLoginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const password = document.getElementById("adminPassword").value;

  if (password !== ADMIN_PASSWORD) {
    showMessage("adminLoginStatus", "Invalid admin password.", true);
    return;
  }

  if (!requireFirebase("adminLoginStatus")) return;

  document.getElementById("adminLoginForm").reset();
  showPage("adminDashboardPage");
  await loadAdminDashboard();
});

document.getElementById("logoutAdminBtn").addEventListener("click", () => {
  window.location.hash = "";
  showPage("homePage");
});

async function loadAdminDashboard() {
  await loadAdminUsers();
  await loadAdminAlerts();
}

async function loadAdminUsers() {
  const tbody = document.getElementById("adminUsersTable");
  tbody.innerHTML = `<tr><td colspan="5">Loading users...</td></tr>`;

  try {
    const snapshot = await db.collection("users").get();
    document.getElementById("totalUsers").textContent = snapshot.size;

    if (snapshot.empty) {
      tbody.innerHTML = `<tr><td colspan="5">No users found.</td></tr>`;
      return;
    }

    let html = "";
    snapshot.forEach((doc) => {
      const user = doc.data();
      html += `
        <tr>
          <td>${escapeHTML(user.name)}</td>
          <td>${escapeHTML(user.phone)}</td>
          <td>${escapeHTML(user.cnicMasked)}</td>
          <td class="${getStatusClass(user.verificationStatus)}">${escapeHTML(user.verificationStatus || "pending")}</td>
          <td>
            <select class="update-select" onchange="updateUserVerification('${doc.id}', this.value)">
              <option value="">Change</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = html;
  } catch (error) {
    console.error(error);
    tbody.innerHTML = `<tr><td colspan="5">Error loading users.</td></tr>`;
  }
}

async function loadAdminAlerts() {
  const tbody = document.getElementById("adminAlertsTable");
  tbody.innerHTML = `<tr><td colspan="8">Loading alerts...</td></tr>`;

  try {
    const snapshot = await db.collection("alerts").get();
    document.getElementById("totalAlerts").textContent = snapshot.size;

    if (snapshot.empty) {
      document.getElementById("pendingAlerts").textContent = 0;
      tbody.innerHTML = `<tr><td colspan="8">No alerts found.</td></tr>`;
      return;
    }

    const alerts = [];
    let pending = 0;

    snapshot.forEach((doc) => {
      const alert = { id: doc.id, ...doc.data() };
      if (alert.status === "pending") pending += 1;
      alerts.push(alert);
    });

    document.getElementById("pendingAlerts").textContent = pending;
    alerts.sort((a, b) => new Date(b.alertTime) - new Date(a.alertTime));

    tbody.innerHTML = alerts.map((alert) => `
      <tr>
        <td>${escapeHTML(alert.userName)}</td>
        <td>${escapeHTML(alert.userPhone)}</td>
        <td>${escapeHTML(alert.userCnicMasked)}</td>
        <td>${formatDateTime(alert.alertTime)}</td>
        <td><a href="${alert.mapLink}" target="_blank" rel="noopener">Open Map</a></td>
        <td class="${getStatusClass(alert.status)}">${escapeHTML(alert.status)}</td>
        <td class="${getStatusClass(alert.deliveryStatus)}">${escapeHTML(alert.deliveryStatus || "pending")}</td>
        <td>
          <select class="update-select" onchange="updateAlertStatus('${alert.id}', this.value)">
            <option value="">Change</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
        </td>
      </tr>
    `).join("");
  } catch (error) {
    console.error(error);
    tbody.innerHTML = `<tr><td colspan="8">Error loading alerts.</td></tr>`;
  }
}

async function updateAlertStatus(alertId, status) {
  if (!status) return;

  try {
    await db.collection("alerts").doc(alertId).update({
      status,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    await loadAdminAlerts();
  } catch (error) {
    console.error(error);
    alert("Alert status could not be updated.");
  }
}

async function updateUserVerification(userId, status) {
  if (!status) return;

  try {
    await db.collection("users").doc(userId).update({
      verificationStatus: status,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    await loadAdminUsers();

    if (currentUser && currentUser.id === userId) {
      currentUser.verificationStatus = status;
      localStorage.setItem(SESSION_KEY, JSON.stringify(currentUser));
      showUserDashboard(false);
    }
  } catch (error) {
    console.error(error);
    alert("User verification could not be updated.");
  }
}

window.updateAlertStatus = updateAlertStatus;
window.updateUserVerification = updateUserVerification;
