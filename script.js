// Global variables
let currentUser = null
let bloodBanks = []
const donors = []
let emergencyRequests = []
const bootstrap = window.bootstrap 
let lastDonorSearchResults = [] 
document.addEventListener("DOMContentLoaded", () => {
  try {
    initializeData()
    checkLoginStatus()
    initializeEventListeners()
  } catch (error) {
    console.error("Initialization error:", error)
    showAlert("Application initialization failed. Please refresh the page.", "danger")
  }
})

// Function to show the Become Donor Modal
function showBecomeDonorModal() {
  const modalEl = document.getElementById("becomeDonorModal")
  if (!modalEl) return
  const modal = new bootstrap.Modal(modalEl)
  modal.show()
}

function initializeData() {
  if (!localStorage.getItem("bloodBanks")) {
    bloodBanks = [
      {
        id: 1,
        name: "Lions Blood Bank & research Foundation",
        address: "130 Marshall Road,Egmore",
        phone: "+91-44-28414949",
        email: "contact@lionbloodbank.com",
        stock: {
          "A+": 25,
          "A-": 15,
          "B+": 30,
          "B-": 10,
          "AB+": 8,
          "AB-": 5,
          "O+": 40,
          "O-": 20,
        },
        registrationDate: new Date().toISOString(),
      },
      {
        id: 2,
        name: "Jeevan Blood Bank & Research Center",
        address: "Nungambakkam",
        phone: "+91-424-2434561",
        email: "info@jeevanbloodbank.com",
        stock: {
          "A+": 20,
          "A-": 12,
          "B+": 25,
          "B-": 8,
          "AB+": 6,
          "AB-": 3,
          "O+": 35,
          "O-": 18,
        },
        registrationDate: new Date().toISOString(),
      },
      {
        id: 3,
        name: "Kanchi Kamakoti Blood Bank",
        address: "Nungambakkam",
        phone: "+91-44-22222222",
        email: "help@kanchi.org",
        stock: {
          "A+": 18,
          "A-": 10,
          "B+": 22,
          "B-": 6,
          "AB+": 4,
          "AB-": 2,
          "O+": 32,
          "O-": 15,
        },
        registrationDate: new Date().toISOString(),
      },
    ]
    localStorage.setItem("bloodBanks", JSON.stringify(bloodBanks))
  } else {
    bloodBanks = JSON.parse(localStorage.getItem("bloodBanks"))
  }

  // Sample users
  if (!localStorage.getItem("users")) {
    const users = {
      donors: [
        {
          id: 1,
          email: "a@gmail.com",
          password: "123",
          firstName: "Nithish",
          lastName: "Jude",
          phone: "+918248286041",
          bloodType: "O+",
          age: 28,
          address: "chennai",
          credits: 700,
          totalDonations: 5,
          alertsReceived: 12,
          registrationDate: new Date().toISOString(),
        },
      ],
      staff: [
        {
          id: 1,
          username: "staff001",
          password: "admin123",
          bankName: "City General Blood Bank",
          licenseNumber: "BB-2024-001",
          contactPerson: "Dr. Sarah Johnson",
          phone: "+1-555-0101",
          email: "admin@citygeneral.com",
          address: "123 Main St, Downtown",
          bankId: 1,
          registrationDate: new Date().toISOString(),
        },
      ],
      admins: [
        {
          id: 1,
          username: "admin",
          password: "admin123",
          name: "System Administrator",
          registrationDate: new Date().toISOString(),
        },
      ],
    }
    localStorage.setItem("users", JSON.stringify(users))
  } else {
    // Ensure admins array exists for older data
    const users = JSON.parse(localStorage.getItem("users"))
    if (!Array.isArray(users.admins)) {
      users.admins = [
        {
          id: 1,
          username: "admin",
          password: "admin123",
          name: "System Administrator",
          registrationDate: new Date().toISOString(),
        },
      ]
      localStorage.setItem("users", JSON.stringify(users))
    }
  }

  // Initialize emergency requests
  if (!localStorage.getItem("emergencyRequests")) {
    emergencyRequests = []
    localStorage.setItem("emergencyRequests", JSON.stringify(emergencyRequests))
  } else {
    emergencyRequests = JSON.parse(localStorage.getItem("emergencyRequests"))
  }

  // Data migration: ensure demo donor (Joni Raiden) has 700 points
  try {
    const usersM = JSON.parse(localStorage.getItem("users"))
    if (usersM && Array.isArray(usersM.donors)) {
      const demo = usersM.donors.find(
        (d) => d.email === "donor@test.com" || (d.firstName === "Joni" && d.lastName === "Raiden"),
      )
      if (demo && demo.credits !== 700) {
        demo.credits = 700
        localStorage.setItem("users", JSON.stringify(usersM))
        const savedUserStr = localStorage.getItem("currentUser")
        if (savedUserStr) {
          try {
            const savedUser = JSON.parse(savedUserStr)
            if (savedUser && savedUser.type === "donor" && (savedUser.id === demo.id || savedUser.email === demo.email)) {
              savedUser.credits = 700
              localStorage.setItem("currentUser", JSON.stringify(savedUser))
            }
          } catch (_) {}
        }
      }
    }
  } catch (_) {}
}

// Check if user is already logged in
function checkLoginStatus() {
  const savedUser = localStorage.getItem("currentUser")
  if (savedUser) {
    currentUser = JSON.parse(savedUser)
    // If we're on a split page, initialize the matching dashboard
    const hasMainApp = !!document.getElementById("mainApp")
    const hasLogin = !!document.getElementById("loginPage") && !hasMainApp
    const hasDonor = !!document.getElementById("donorDashboard")
    const hasStaff = !!document.getElementById("staffDashboard")
    const hasAdmin = !!document.getElementById("adminDashboard")

    if (hasMainApp) {
      showMainApp()
      return
    }

    if (hasLogin) {
      // Redirect logged-in users to their portal from login screen
      if (currentUser.type === "donor") window.location.href = "donor.html"
      else if (currentUser.type === "staff") window.location.href = "staff.html"
      else if (currentUser.type === "admin") window.location.href = "admin.html"
      return
    }

    // Initialize dashboard directly when on split pages
    if (hasDonor && currentUser.type === "donor") {
      configureNavbar()
      loadDonorDashboard(); return
    }
    if (hasStaff && currentUser.type === "staff") { configureNavbar(); loadStaffDashboard(); return }
    if (hasAdmin && currentUser.type === "admin") { configureNavbar(); loadAdminDashboard(); return }
  }
}

// Switch between login tabs
function switchTab(type) {
  // Update tab buttons with animation
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.remove("active")
    btn.style.transform = "scale(0.95)"
    setTimeout(() => {
      btn.style.transform = "scale(1)"
    }, 150)
  })

  event.target.classList.add("active")
  event.target.style.transform = "scale(1.05)"
  setTimeout(() => {
    event.target.style.transform = "scale(1)"
  }, 150)

  // Update forms with fade animation
  document.querySelectorAll(".login-form").forEach((form) => {
    form.style.opacity = "0"
    form.classList.remove("active")
    setTimeout(() => {
      form.style.opacity = "1"
    }, 200)
  })

  setTimeout(() => {
    document.getElementById(type + "Login").classList.add("active")
  }, 100)
}

// Show registration modal
function showRegister(type) {
  const modal = new bootstrap.Modal(document.getElementById("registerModal"))
  document.getElementById("registerModalTitle").textContent =
    type === "donor" ? "Register as Donor" : "Register Blood Bank"

  // Show appropriate form
  document.getElementById("donorRegisterForm").style.display = type === "donor" ? "block" : "none"
  document.getElementById("staffRegisterForm").style.display = type === "staff" ? "block" : "none"

  modal.show()
}

// Handle login
function handleLogin(event, type) {
  event.preventDefault()
  const submitBtn = event.target.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML

  // Show loading state
  submitBtn.innerHTML = '<span class="loading"></span> Logging in...'
  submitBtn.disabled = true

  setTimeout(() => {
    const formData = new FormData(event.target)
    const username = formData.get("username")
    const password = formData.get("password")

    const users = JSON.parse(localStorage.getItem("users"))
    let user = null

    if (type === "donor") {
      user = users.donors.find((d) => (d.email === username || d.phone === username) && d.password === password)
    } else if (type === "staff") {
      user = users.staff.find((s) => s.username === username && s.password === password)
    } else if (type === "admin") {
      user = users.admins.find((a) => a.username === username && a.password === password)
    }

    if (user) {
      currentUser = { ...user, type }
      localStorage.setItem("currentUser", JSON.stringify(currentUser))
      showMainApp()
      showAlert("Login successful! Welcome back.", "success")
    } else {
      showAlert("Invalid credentials. Please check your username and password.", "danger")
    }

    // Reset button state
    submitBtn.innerHTML = originalText
    submitBtn.disabled = false
  }, 1000) // Simulate network delay
}

// Handle registration
function handleRegister(event, type) {
  event.preventDefault()
  const submitBtn = event.target.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML

  // Show loading state
  submitBtn.innerHTML = '<span class="loading"></span> Registering...'
  submitBtn.disabled = true

  setTimeout(async () => {
    const formData = new FormData(event.target)
    const users = JSON.parse(localStorage.getItem("users"))

    if (type === "donor") {
      // Attempt client-side geolocation or fallback to inferred location from address
      let latitude = null
      let longitude = null
      const address = formData.get("address")?.toString() || ""
      try {
        const pos = await new Promise((resolve, reject) => {
          if (!navigator.geolocation) return reject(new Error("geolocation_not_supported"))
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 })
        })
        latitude = pos.coords.latitude
        longitude = pos.coords.longitude
      } catch (_) {
        // Fallback to local inference if browser geolocation fails
        const inferred = inferLatLngFromAddress(address)
        if (inferred) {
          latitude = inferred.lat
          longitude = inferred.lng
        }
      }

      const newDonor = {
        id: users.donors.length + 1,
        email: formData.get("email"),
        password: formData.get("password"),
        firstName: formData.get("firstName"),
        lastName: formData.get("lastName"),
        phone: formData.get("phone"),
        bloodType: formData.get("bloodType"),
        age: Number.parseInt(formData.get("age")),
        address: address,
        latitude: latitude,
        longitude: longitude,
        credits: 10,
        totalDonations: 0,
        alertsReceived: 0,
        registrationDate: new Date().toISOString(),
      }

      // Enhanced validation
      if (users.donors.find((d) => d.email === newDonor.email)) {
        showAlert("Email already registered! Please use a different email.", "danger")
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        return
      }

      if (users.donors.find((d) => d.phone === newDonor.phone)) {
        showAlert("Phone number already registered!.", "danger")
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        return
      }

      users.donors.push(newDonor)
      // Auto-login new donor and show portal within the same page
      currentUser = { ...newDonor, type: "donor" }
      localStorage.setItem("currentUser", JSON.stringify(currentUser))
      showAlert("Donor registration successful! You're now logged in.", "success")
      showMainApp()
    } else {
      const newStaff = {
        id: users.staff.length + 1,
        username: `staff${String(users.staff.length + 1).padStart(3, "0")}`,
        password: formData.get("password"),
        bankName: formData.get("bankName"),
        licenseNumber: formData.get("licenseNumber"),
        contactPerson: formData.get("contactPerson"),
        phone: formData.get("phone"),
        email: formData.get("email"),
        address: formData.get("address"),
        bankId: bloodBanks.length + 1,
        registrationDate: new Date().toISOString(),
      }

      // Enhanced validation
      if (users.staff.find((s) => s.email === newStaff.email)) {
        showAlert("Email already registered! Please use a different email.", "danger")
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        return
      }

      if (users.staff.find((s) => s.licenseNumber === newStaff.licenseNumber)) {
        showAlert("License number already registered!.", "danger")
        submitBtn.innerHTML = originalText
        submitBtn.disabled = false
        return
      }

      users.staff.push(newStaff)

      // Create new blood bank with initial stock
      const newBloodBank = {
        id: bloodBanks.length + 1,
        name: formData.get("bankName"),
        address: formData.get("address"),
        phone: formData.get("phone"),
        email: formData.get("email"),
        stock: {
          "A+": 5,
          "A-": 3,
          "B+": 4,
          "B-": 2,
          "AB+": 2,
          "AB-": 1,
          "O+": 8,
          "O-": 5,
        },
        registrationDate: new Date().toISOString(),
      }

      bloodBanks.push(newBloodBank)
      localStorage.setItem("bloodBanks", JSON.stringify(bloodBanks))

      showAlert(`Blood bank registered successfully! Your staff ID is: ${newStaff.username}`, "success")
    }

    localStorage.setItem("users", JSON.stringify(users))
    bootstrap.Modal.getInstance(document.getElementById("registerModal"))?.hide?.()
    const becomeModal = document.getElementById("becomeDonorModal")
    if (becomeModal) {
      const modalInstance = bootstrap.Modal.getInstance(becomeModal)
      if (modalInstance) modalInstance.hide()
    }
    event.target.reset()

    // If a donor is logged in, refresh donor list immediately
    if (currentUser && currentUser.type === "donor") {
      displayDonorListUser()
      // Open the individual donor portal for the new donor
      showDonorDashboard("self")
    }

    // If an admin is logged in, refresh admin lists and stats immediately
    if (currentUser && currentUser.type === "admin") {
      try { loadAdminDashboard() } catch (_) {}
      try { searchUsers() } catch (_) {}
      try { displayDonorListAdmin() } catch (_) {}
    }

    // Reset button state
    submitBtn.innerHTML = originalText
    submitBtn.disabled = false
  }, 1500)
}

// Show main application
function showMainApp() {
  const loginPage = document.getElementById("loginPage")
  const mainApp = document.getElementById("mainApp")

  // Fade out login page
  loginPage.style.opacity = "0"
  loginPage.style.transform = "scale(0.95)"

  setTimeout(() => {
    loginPage.style.display = "none"
    mainApp.style.display = "block"
    mainApp.style.opacity = "0"
    mainApp.style.transform = "translateY(20px)"

    // Animate main app entrance
    setTimeout(() => {
      mainApp.style.opacity = "1"
      mainApp.style.transform = "translateY(0)"
      mainApp.style.transition = "all 0.5s ease"
    }, 50)
  }, 300)

  // Update welcome message with animation
  const welcomeText =
    currentUser.type === "donor"
      ? `Welcome back, ${currentUser.firstName} ${currentUser.lastName}! 🩸`
      : currentUser.type === "staff"
      ? `Welcome, ${currentUser.contactPerson} 🏥`
      : `Welcome, ${currentUser.name || currentUser.username} 🛡️`

  const welcomeElement = document.getElementById("userWelcome")
  welcomeElement.style.opacity = "0"
  setTimeout(() => {
    welcomeElement.textContent = welcomeText
    welcomeElement.style.opacity = "1"
    welcomeElement.style.transition = "opacity 0.3s ease"
  }, 200)

  // Toggle nav Become Donor button for donor users only
  const becomeBtn = document.getElementById("becomeDonorNavBtn")
  if (becomeBtn) {
    becomeBtn.style.display = "inline-block" // Always show in nav when logged in
    if (currentUser.type === "staff" || currentUser.type === "admin") {
        becomeBtn.innerHTML = '<i class="fas fa-user-plus me-1"></i>Add New Donor'
    } else {
        becomeBtn.innerHTML = '<i class="fas fa-user-plus me-1"></i>Become a Donor'
    }
  }
  // Toggle Rewards button for donor users only
  const rewardsBtn = document.getElementById("rewardsNavBtn")
  if (rewardsBtn) {
    rewardsBtn.style.display = currentUser.type === "donor" ? "inline-block" : "none"
  }
  // Toggle My Profile button for donor users only
  const profileBtn = document.getElementById("myProfileNavBtn")
  if (profileBtn) {
    profileBtn.style.display = currentUser.type === "donor" ? "inline-block" : "none"
  }

  // Show appropriate dashboard
  if (currentUser.type === "donor") {
    document.getElementById("donorDashboard").style.display = "block"
    document.getElementById("staffDashboard").style.display = "none"
    const adminDash = document.getElementById("adminDashboard"); if (adminDash) adminDash.style.display = "none"
    loadDonorDashboard()
  } else if (currentUser.type === "staff") {
    document.getElementById("donorDashboard").style.display = "none"
    document.getElementById("staffDashboard").style.display = "block"
    const adminDash = document.getElementById("adminDashboard"); if (adminDash) adminDash.style.display = "none"
    loadStaffDashboard()
  } else if (currentUser.type === "admin") {
    document.getElementById("donorDashboard").style.display = "none"
    document.getElementById("staffDashboard").style.display = "none"
    const adminDash = document.getElementById("adminDashboard"); if (adminDash) adminDash.style.display = "block"
    loadAdminDashboard()
  }
}

// Configure navbar elements if present on the page
function configureNavbar() {
  if (!currentUser) return
  const welcomeElement = document.getElementById("userWelcome")
  if (welcomeElement) {
    const welcomeText =
      currentUser.type === "donor"
        ? `Welcome back, ${currentUser.firstName} ${currentUser.lastName}! 🩸`
        : currentUser.type === "staff"
        ? `Welcome, ${currentUser.contactPerson} 🏥`
        : `Welcome, ${currentUser.name || currentUser.username} 🛡️`
    welcomeElement.textContent = welcomeText
  }

  const becomeBtn = document.getElementById("becomeDonorNavBtn")
  if (becomeBtn) {
    becomeBtn.style.display = "inline-block"
    if (currentUser.type === "staff" || currentUser.type === "admin") {
      becomeBtn.innerHTML = '<i class="fas fa-user-plus me-1"></i>Add New Donor'
    } else {
      becomeBtn.innerHTML = '<i class="fas fa-user-plus me-1"></i>Become a Donor'
    }
  }

  const rewardsBtn = document.getElementById("rewardsNavBtn")
  if (rewardsBtn) rewardsBtn.style.display = currentUser.type === "donor" ? "inline-block" : "none"
  const profileBtn = document.getElementById("myProfileNavBtn")
  if (profileBtn) profileBtn.style.display = currentUser.type === "donor" ? "inline-block" : "none"

  const badge = document.getElementById("navPointsBadge")
  if (badge) badge.textContent = currentUser.credits || 0
}

// Load donor dashboard
function loadDonorDashboard() {
  // Animate stats with counting effect
  animateCounter("donorPoints", 0, currentUser.credits || 0, 1000)
  animateCounter("totalDonations", 0, currentUser.totalDonations || 0, 1200)
  animateCounter("alertsReceived", 0, currentUser.alertsReceived || 0, 1400)
  animateCounter("nearbyBanks", 0, bloodBanks.length, 1600)

  // Update navbar points badge
  const badge = document.getElementById("navPointsBadge")
  if (badge) badge.textContent = currentUser.credits || 0

  // Load blood banks with delay for smooth animation
  setTimeout(() => {
    searchBloodBanks()
  }, 500)

  // Load donor list in user view
  setTimeout(() => {
    displayDonorListUser()
  }, 650)

  // Removed user's SMS alerts rendering as feature removed.
  // setTimeout(() => {
  //   renderUserSmsAlerts()
  // }, 700)
}

// Load staff dashboard
function loadStaffDashboard() {
  const currentBank = bloodBanks.find((b) => b.id === currentUser.bankId)
  if (!currentBank) return

  // Calculate stats
  const totalStock = Object.values(currentBank.stock).reduce((sum, qty) => sum + qty, 0)
  const lowStockCount = Object.values(currentBank.stock).filter((qty) => qty < 10).length
  const todayDonations = Math.floor(Math.random() * 10) + 1

  // Animate stats
  animateCounter("totalStock", 0, totalStock, 1000)
  animateCounter("todayDonations", 0, todayDonations, 1200)
  animateCounter("lowStockCount", 0, lowStockCount, 1400)
  animateCounter("emergencyRequests", 0, emergencyRequests.length, 1600)

  // Display data with delays
  setTimeout(() => {
    populateStockBankSelect()
    displayStock()
  }, 500)

  setTimeout(() => {
    displayEmergencyRequests()
  }, 700)

  setTimeout(() => {
    displayDonorList()
  }, 800)
}

function populateStockBankSelect() {
  const selectEl = document.getElementById("stockBankSelect")
  if (!selectEl) return

  // Build options once per render
  const selected = String(currentUser.bankId)
  selectEl.innerHTML = bloodBanks
    .map((b) => `<option value="${b.id}" ${String(b.id) === selected ? "selected" : ""}>${b.name}</option>`)
    .join("")

  // Update stock and stats on change
  if (!selectEl._boundChange) {
    selectEl.addEventListener("change", () => {
      displayStock()
      const bankId = Number.parseInt(selectEl.value)
      const bank = bloodBanks.find((b) => b.id === bankId)
      if (bank) {
        const newTotal = Object.values(bank.stock).reduce((sum, qty) => sum + qty, 0)
        const newLow = Object.values(bank.stock).filter((qty) => qty < 10).length
        const totalStockEl = document.getElementById("totalStock")
        const lowStockEl = document.getElementById("lowStockCount")
        if (totalStockEl && lowStockEl) {
          const prevTotal = parseInt(totalStockEl.textContent || "0", 10)
          const prevLow = parseInt(lowStockEl.textContent || "0", 10)
          animateCounter("totalStock", isNaN(prevTotal) ? 0 : prevTotal, newTotal, 600)
          animateCounter("lowStockCount", isNaN(prevLow) ? 0 : prevLow, newLow, 600)
        }
      }
    })
    selectEl._boundChange = true
  }
}

function displayDonorList() {
  const container = document.getElementById("donorList")
  if (!container) return

  const users = JSON.parse(localStorage.getItem("users"))
  const list = users?.donors || []

  if (list.length === 0) {
    container.innerHTML = '<div class="alert alert-info">No donors registered yet.</div>'
    return
  }

  container.innerHTML = list
    .map(
      (d) => `
      <div class="blood-bank-item">
        <div class="d-flex justify-content-between align-items-center">
          <div>
            <h6>${d.firstName} ${d.lastName}</h6>
            <p class="mb-1"><strong>Blood Type:</strong> ${d.bloodType}</p>
            <p class="mb-1"><i class="fas fa-envelope me-2"></i>${d.email}</p>
            <p class="mb-0"><i class="fas fa-phone me-2"></i>${d.phone}</p>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-outline-primary btn-sm" onclick="showDonorDashboard(${d.id})"><i class="fas fa-eye me-1"></i>View</button>
            <button class="btn btn-outline-success btn-sm" onclick="sendSmsToNumber('${d.phone || ""}' )"><i class="fas fa-sms me-1"></i>SMS</button>
          </div>
        </div>
      </div>
    `,
    )
    .join("")
}

function displayDonorListUser() {
  const container = document.getElementById("donorListUser")
  if (!container) return

  if (!currentUser || currentUser.type !== "donor") {
    container.innerHTML = '<div class="alert alert-info">Please log in as a donor to view your details.</div>'
    return
  }

  const users = JSON.parse(localStorage.getItem("users"))
  const me = (users?.donors || []).find((d) => d.id === currentUser.id) || currentUser

  container.innerHTML = `
    <div class="blood-bank-item">
      <h6>${me.firstName} ${me.lastName}</h6>
      <div class="mb-1"><strong>Blood Type:</strong> ${me.bloodType}</div>
      <div class="mb-1"><i class="fas fa-envelope me-2"></i>${me.email}</div>
      <div class="mb-0 d-flex align-items-center justify-content-between">
        <span><i class="fas fa-phone me-2"></i>${me.phone}</span>
        <button class="btn btn-outline-primary btn-sm" onclick="showDonorDashboard('self')"><i class="fas fa-eye me-1"></i>View</button>
      </div>
    </div>
  `
}

function showDonorDashboard(donorIdOrSelf) {
  const users = JSON.parse(localStorage.getItem("users"))
  const donors = users?.donors || []

  let donor = null
  if (donorIdOrSelf === "self") {
    donor = donors.find((d) => d.id === currentUser.id)
  } else {
    donor = donors.find((d) => d.id === donorIdOrSelf)
  }
  if (!donor) {
    showAlert("Donor not found.", "danger")
    return
  }

  const body = document.getElementById("donorDashboardBody")
  if (!body) return

  const compatFor = (needed) => (isCompatibleDonor(donor.bloodType, needed) ? "Yes" : "No")

  // Prepare blood bank details prioritized by the donor's blood type availability
  const donorType = donor.bloodType
  const banks = Array.isArray(bloodBanks) ? bloodBanks.slice() : []
  const banksWithType = banks
    .filter((b) => (b?.stock?.[donorType] || 0) > 0)
    .sort((a, b) => (b.stock[donorType] || 0) - (a.stock[donorType] || 0))
  const banksWithoutType = banks.filter((b) => (b?.stock?.[donorType] || 0) <= 0)

  const renderStockBadges = (bank, filterType = "") =>
    Object.entries(bank.stock || {})
      .filter(([type]) => !filterType || type === filterType)
      .map(([type, qty]) => {
        let badgeClass = "out-of-stock"
        if (qty > 10) badgeClass = "available"
        else if (qty > 0) badgeClass = "low-stock"
        return `<span class="blood-type-badge ${badgeClass}">${type}: ${qty}</span>`
      })
      .join("")

  const renderBankItem = (bank, highlightType = "") => `
    <div class="blood-bank-item mb-2">
      <div class="d-flex justify-content-between align-items-start">
        <div class="me-3">
          <h6 class="mb-1">${bank.name}</h6>
          <div class="text-muted small mb-1"><i class="fas fa-map-marker-alt me-2"></i>${bank.address}</div>
          <div class="text-muted small mb-2"><i class="fas fa-phone me-2"></i>${bank.phone}</div>
          <div>${renderStockBadges(bank, highlightType)}</div>
        </div>
        <div>
          <button class="btn btn-sm btn-primary" onclick="callBloodBank('${bank.phone}')"><i class="fas fa-phone me-1"></i>Call</button>
        </div>
      </div>
    </div>
  `

  const availableBanksHtml =
    banksWithType.length > 0
      ? banksWithType.map((b) => renderBankItem(b, donorType)).join("")
      : '<div class="alert alert-warning">No blood banks currently show available stock for your type.</div>'

  const otherBanksHtml = banksWithoutType.length > 0 ? banksWithoutType.map((b) => renderBankItem(b)).join("") : ""

  // Who can record a donation for this donor?
  const canRecordDonation = !!currentUser && (
    (currentUser.type === "donor" && donorIdOrSelf === "self") ||
    currentUser.type === "staff" ||
    currentUser.type === "admin"
  )
  const recordDonationButtonHtml = canRecordDonation
    ? `
      <div class="mt-3">
        <button class="btn btn-sm btn-danger" onclick="recordDonation(${donor.id})">
          <i class="fas fa-plus me-1"></i>Record Donation (+500 pts)
        </button>
      </div>
    `
    : ""

  body.innerHTML = `
    <div class="row g-3">
      <div class="col-md-6">
        <div class="card h-100">
          <div class="card-header"><i class="fas fa-user me-2"></i>Profile</div>
          <div class="card-body">
            <div class="mb-2"><strong>Name:</strong> ${donor.firstName} ${donor.lastName}</div>
            <div class="mb-2"><strong>Email:</strong> ${donor.email}</div>
            <div class="mb-2"><strong>Phone:</strong> ${donor.phone}</div>
            <div class="mb-2"><strong>Address:</strong> ${donor.address || "-"}</div>
            <div class="mb-2"><strong>Blood Type:</strong> ${donor.bloodType}</div>
            <div class="mb-2"><strong>Age:</strong> ${donor.age}</div>
          </div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="card h-100">
          <div class="card-header"><i class="fas fa-star me-2"></i>Stats</div>
          <div class="card-body">
            <div class="mb-2"><strong>Points:</strong> ${donor.credits || 0}</div>
            <div class="mb-2"><strong>Total Donations:</strong> ${donor.totalDonations || 0}</div>
            <div class="mb-2"><strong>Alerts Received:</strong> ${donor.alertsReceived || 0}</div>
            <div class="mb-2"><strong>Member Since:</strong> ${new Date(donor.registrationDate).toLocaleDateString()}</div>
            ${recordDonationButtonHtml}
          </div>
        </div>
      </div>
      <div class="col-12">
        <div class="card">
          <div class="card-header"><i class="fas fa-notes-medical me-2"></i>Compatibility</div>
          <div class="card-body">
            <div class="row">
              ${["O-","O+","A-","A+","B-","B+","AB-","AB+"].map(t => `
                <div class="col-3 mb-2">
                  <span class="badge bg-${compatFor(t)==="Yes" ? "success" : "secondary"}">${t}: ${compatFor(t)}</span>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      </div>
      <div class="col-12">
        <div class="card">
          <div class="card-header"><i class="fas fa-hospital me-2"></i>Blood Banks</div>
          <div class="card-body">
            <h6 class="mb-2">Banks with your blood type (${donorType}) available</h6>
            ${availableBanksHtml}
            ${otherBanksHtml ? '<hr class="my-3" />' : ''}
            ${otherBanksHtml ? '<h6 class="mb-2">Other banks</h6>' : ''}
            ${otherBanksHtml}
          </div>
        </div>
      </div>
    </div>
  `

  const modalEl = document.getElementById("donorDashboardModal")
  const modal = new bootstrap.Modal(modalEl)
  modal.show()
}

function submitEmergencyRequest(event) {
  if (!currentUser || currentUser.type !== "donor") {
    showAlert("Only donors can submit emergency requests.", "danger")
    event.preventDefault()
    return
  }
  event.preventDefault()
  const submitBtn = event.target.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML
  submitBtn.innerHTML = '<span class="loading"></span> Sending Alert...'
  submitBtn.disabled = true

  setTimeout(() => {
    const formData = new FormData(event.target)

    const request = {
      id: emergencyRequests.length + 1,
      bloodType: formData.get("bloodType"),
      urgency: formData.get("urgency"),
      hospital: formData.get("hospital"),
      note: (formData.get("note") || "").toString(),
      radiusKm: Number.parseFloat(formData.get("radiusKm") || "5"),
      requester: `${currentUser.firstName} ${currentUser.lastName}`,
      requesterId: currentUser.id,
      timestamp: new Date().toISOString(),
      status: "active",
    }

    emergencyRequests.push(request)
    localStorage.setItem("emergencyRequests", JSON.stringify(emergencyRequests))

    simulateDonorAlerts(request)

    showAlert("🚨 Emergency request submitted successfully! Compatible nearby donors are being notified via SMS.", "success")
    event.target.reset()

    // Refresh user's SMS list (now removed, so commenting out)
    // renderUserSmsAlerts()

    submitBtn.innerHTML = originalText
    submitBtn.disabled = false
  }, 2000)
}

async function simulateDonorAlerts(request) {
  const users = JSON.parse(localStorage.getItem("users"))

  // Determine request location via geocode (now client-side inferred or fallback)
  const hospital = request.hospital || ""
  let reqLoc = inferLatLngFromAddress(hospital)

  const compatible = users.donors.filter((d) => isCompatibleDonor(d.bloodType, request.bloodType))
  const nearby = compatible.filter((d) => {
    if (reqLoc && d.latitude && d.longitude) {
      const dist = haversineDistanceMeters({ lat: d.latitude, lng: d.longitude }, reqLoc)
      return dist <= request.radiusKm * 1000
    }
    // Fallback: match by address if no coordinates
    if (d.address && request.hospital) {
      const donorAddr = d.address.toLowerCase()
      const requestAddr = request.hospital.toLowerCase()
      return donorAddr.includes(requestAddr) || requestAddr.includes(donorAddr)
    }
    return false
  })

  if (nearby.length === 0) {
    showAlert("⚠️ No nearby compatible donors found for this alert.", "warning")
    return
  }

  showAlert(`📱 Sending alerts to ${nearby.length} nearby compatible donors (≤ ${request.radiusKm} km)...`, "info")

  // Prepare the alert message
  const message = `🚨 URGENT: Blood needed at ${request.hospital}
Blood Type: ${request.bloodType}
Urgency: ${request.urgency}
${request.note ? 'Note: ' + request.note : ''}
Please respond if you can help.`

  try {
    console.log('Attempting to send SMS alerts...')
    // Send real SMS alerts through the server
    const response = await fetch('http://localhost:3000/send-alert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message,
        donors: nearby
      })
    })

    console.log('Server response:', response.status)
    const result = await response.json()
    console.log('SMS sending results:', result)
    
    if (response.ok) {
      const sentCount = result.results.filter(r => r.status === 'sent').length
      if (sentCount > 0) {
        showAlert(`✅ Successfully sent SMS alerts to ${sentCount} nearby donors!`, "success")
        showAlert(`🏥 Blood bank staff have been notified of the emergency request.`, "info")
      } else {
        showAlert("⚠️ SMS alerts could not be sent to donors. Please contact blood bank staff directly.", "warning")
      }
    } else {
      throw new Error(result.error || 'Failed to send alerts')
    }
  } catch (error) {
    console.error('Error sending SMS alerts:', error)
    showAlert("⚠️ Failed to send SMS alerts: " + error.message + ". Please contact blood bank staff directly.", "danger")
  }

  // Old sendEmergencyNotifications function removed, as it relied on backend
}

function simulateSendSmsToDonors(event) {
  event.preventDefault()
  if (!currentUser || currentUser.type !== "staff") {
    showAlert("Only staff can send SMS alerts.", "danger")
    return
  }
  const form = event.target
  const formData = new FormData(form)
  const bloodType = formData.get("bloodType")
  const message = formData.get("message")

  if (!message.trim()) {
    showAlert("Message cannot be empty!", "warning")
    return
  }

  const submitBtn = form.querySelector('button[type="submit"]')
  const originalText = submitBtn.innerHTML
  submitBtn.innerHTML = '<span class="loading"></span> Sending Simulated SMS...'
  submitBtn.disabled = true

  const users = JSON.parse(localStorage.getItem("users"))
  const donorsToSendTo = bloodType ? users.donors.filter(d => d.bloodType === bloodType) : users.donors

  setTimeout(() => {
    showAlert(`✅ Simulated SMS sent to ${donorsToSendTo.length} donors (filtered by ${bloodType || "All"}). Message: "${message}"`, "success")
    submitBtn.innerHTML = originalText
    submitBtn.disabled = false
  }, 1000)
}

function showRewardsModal() {
  const pointsEl = document.getElementById("currentPointsDisplay")
  if (pointsEl) pointsEl.textContent = currentUser.credits || 0
  const modalEl = document.getElementById("rewardsModal")
  if (!modalEl) return
  // Populate existing reward codes
  try {
    const users = JSON.parse(localStorage.getItem("users"))
    const me = (users?.donors || []).find((d) => d.id === currentUser.id) || currentUser
    const codes = Array.isArray(me.rewardCodes) ? me.rewardCodes : []
    const listEl = document.getElementById("rewardCodesList")
    if (listEl) {
      if (codes.length === 0) {
        listEl.innerHTML = '<div class="text-muted">No reward codes yet.</div>'
      } else {
        listEl.innerHTML = codes
          .slice()
          .reverse()
          .map((c) => `
            <div class="blood-bank-item">
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <div><strong>${c.partnerLabel}</strong> · ${c.rewardLabel}</div>
                  <div class="text-muted">Code: <code>${c.code}</code> · ${new Date(c.issuedAt).toLocaleString()}</div>
                </div>
                <span class="badge bg-secondary">${c.status || 'Issued'}</span>
              </div>
            </div>
          `)
          .join("")
      }
    }
  } catch (_) {}

  const modal = new bootstrap.Modal(modalEl)
  modal.show()
}

function redeemReward(cost, type) {
  if (currentUser.credits < cost) {
    showAlert("❌ Not enough points to redeem.", "warning")
    return
  }

  const startPoints = currentUser.credits
  const endPoints = currentUser.credits - cost
  currentUser.credits = endPoints

  const users = JSON.parse(localStorage.getItem("users"))
  if (currentUser.type === "donor") {
    const idx = users.donors.findIndex((d) => d.id === currentUser.id)
    if (idx !== -1) {
      users.donors[idx].credits = currentUser.credits
    }
  }
  localStorage.setItem("users", JSON.stringify(users))
  localStorage.setItem("currentUser", JSON.stringify(currentUser))

  // Update UI
  animateCounter("donorPoints", startPoints, endPoints, 800)
  const badge = document.getElementById("navPointsBadge")
  if (badge) badge.textContent = endPoints
  const pointsEl = document.getElementById("currentPointsDisplay")
  if (pointsEl) pointsEl.textContent = endPoints

  const rewardName = type === "pharmacy" ? "Pharmacy Bill Credit" : type === "monthly_checkup" ? "Monthly Checkup" : "Reward"
  showAlert(`🎉 ${rewardName} redeemed! Show this confirmation at partner hospitals.`, "success")
}

// Record a donation for a donor and award points
function recordDonation(donorId) {
  try {
    const users = JSON.parse(localStorage.getItem("users"))
    const donors = users?.donors || []
    const idx = donors.findIndex((d) => d.id === donorId)
    if (idx === -1) {
      showAlert("Donor not found.", "danger")
      return
    }

    // Permission check
    if (!currentUser || !["donor","staff","admin"].includes(currentUser.type)) {
      showAlert("Not authorized to record donations.", "danger")
      return
    }
    if (currentUser.type === "donor" && currentUser.id !== donorId) {
      showAlert("You can only record your own donations.", "danger")
      return
    }

    // Update counters and points
    const previousCredits = donors[idx].credits || 0
    donors[idx].totalDonations = (donors[idx].totalDonations || 0) + 1
    donors[idx].credits = previousCredits + 500

    // Persist
    localStorage.setItem("users", JSON.stringify(users))

    // If the donor is the current user, sync and update UI
    if (currentUser.type === "donor" && currentUser.id === donorId) {
      currentUser.totalDonations = donors[idx].totalDonations
      currentUser.credits = donors[idx].credits
      localStorage.setItem("currentUser", JSON.stringify(currentUser))

      // Update points badge and dashboard counters
      const badge = document.getElementById("navPointsBadge")
      if (badge) badge.textContent = currentUser.credits
      animateCounter("donorPoints", Math.max(0, previousCredits), currentUser.credits, 800)
      animateCounter("totalDonations", (currentUser.totalDonations || 0) - 1, currentUser.totalDonations, 800)
    }

    showAlert("✅ Donation recorded and 500 points awarded.", "success")

    // Refresh donor dashboard modal content to show updated numbers
    try { showDonorDashboard(currentUser.type === "donor" && currentUser.id === donorId ? "self" : donorId) } catch (_) {}
  } catch (e) {
    console.error("recordDonation error", e)
    showAlert("Failed to record donation.", "danger")
  }
}

// Helper to map partner ids to human labels
function partnerLabelFromId(partnerId) {
  switch ((partnerId || "").toLowerCase()) {
    case "medplus":
      return "MedPlus"
    case "apollo":
      return "Apollo Pharmacy Online"
    case "partner_hospital_clinic":
      return "Partnered Hospital / Clinic"
    default:
      return "Partner"
  }
}

// Generate a readable, unique-ish code
function generateRewardCode(prefix) {
  const ts = Date.now().toString(36).toUpperCase()
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase()
  return `${prefix}-${ts}-${rand}`.replace(/[^A-Z0-9-]/g, "")
}

// Unified click handler that collects partner and calls redeem + persist code
function handleRedeemClick(type, cost, partnerSelectId) {
  if (!currentUser || currentUser.type !== "donor") {
    showAlert("Only donors can redeem rewards.", "danger")
    return
  }
  const select = document.getElementById(partnerSelectId)
  const partnerId = (select && select.value) || ""

  // Check points first
  if ((currentUser.credits || 0) < cost) {
    showAlert("❌ Not enough points to redeem.", "warning")
    return
  }

  // Perform redemption (deduct points and update UI/localStorage)
  redeemReward(cost, type)

  // Persist a generated code associated with the donor
  try {
    const users = JSON.parse(localStorage.getItem("users"))
    const donors = users?.donors || []
    const idx = donors.findIndex((d) => d.id === currentUser.id)
    if (idx !== -1) {
      const partnerLabel = partnerLabelFromId(partnerId)
      const rewardLabel = type === "pharmacy" ? "Pharmacy Bill Credit" : type === "monthly_checkup" ? "Monthly Checkup" : "Reward"
      const codePrefix = type === "pharmacy" ? "PHARM" : type === "monthly_checkup" ? "CHKUP" : "REWD"
      const code = generateRewardCode(codePrefix)

      donors[idx].rewardCodes = Array.isArray(donors[idx].rewardCodes) ? donors[idx].rewardCodes : []
      donors[idx].rewardCodes.push({
        code,
        type,
        partnerId,
        partnerLabel,
        rewardLabel,
        issuedAt: new Date().toISOString(),
        status: "Issued",
      })

      // Sync to currentUser and storage
      currentUser.rewardCodes = donors[idx].rewardCodes.slice()
      localStorage.setItem("users", JSON.stringify(users))
      localStorage.setItem("currentUser", JSON.stringify(currentUser))

      // Refresh reward codes list in modal
      const listEl = document.getElementById("rewardCodesList")
      if (listEl) {
        listEl.innerHTML = donors[idx].rewardCodes
          .slice()
          .reverse()
          .map((c) => `
            <div class="blood-bank-item">
              <div class="d-flex justify-content-between align-items-center">
                <div>
                  <div><strong>${c.partnerLabel}</strong> · ${c.rewardLabel}</div>
                  <div class="text-muted">Code: <code>${c.code}</code> · ${new Date(c.issuedAt).toLocaleString()}</div>
                </div>
                <span class="badge bg-secondary">${c.status || 'Issued'}</span>
              </div>
            </div>
          `)
          .join("")
      }

      // Show confirmation with the generated code
      showAlert(`🎉 Redeemed! Your code: ${code}`, "success")
    }
  } catch (e) {
    console.error("Failed to persist reward code:", e)
  }
}

function updateStock() {
  const bloodType = document.getElementById("stockBloodType").value
  const quantity = Number.parseInt(document.getElementById("stockQuantity").value)

  if (!bloodType || isNaN(quantity) || quantity < 0) {
    showAlert("⚠️ Please enter valid blood type and quantity!", "warning")
    return
  }

  if (quantity > 1000) {
    showAlert("⚠️ Quantity seems too high. Please verify the amount.", "warning")
    return
  }

  let bankId = currentUser.bankId
  const selectEl = document.getElementById("stockBankSelect")
  if (selectEl && selectEl.value) bankId = Number.parseInt(selectEl.value)

  const currentBank = bloodBanks.find((b) => b.id === bankId)
  if (currentBank) {
    const oldQuantity = currentBank.stock[bloodType]
    currentBank.stock[bloodType] = quantity
    localStorage.setItem("bloodBanks", JSON.stringify(bloodBanks))

    const change = quantity - oldQuantity
    const changeText = change > 0 ? `+${change}` : change.toString()

    showAlert(`✅ ${bloodType} stock updated to ${quantity} units (${changeText})`, "success")
    displayStock()

    // Update total stock counter
    const totalStock = Object.values(currentBank.stock).reduce((sum, qty) => sum + qty, 0)
    animateCounter("totalStock", totalStock - change, totalStock, 800)

    // Clear form
    document.getElementById("stockQuantity").value = ""
  }
}

function showAlert(message, type) {
  // Remove existing alerts
  const existingAlerts = document.querySelectorAll(".custom-alert")
  existingAlerts.forEach((alert) => {
    alert.style.opacity = "0"
    alert.style.transform = "translateX(100%)"
    setTimeout(() => alert.remove(), 300)
  })

  const alertDiv = document.createElement("div")
  alertDiv.className = `alert alert-${type} alert-dismissible fade show position-fixed custom-alert`
  alertDiv.style.cssText = `
    top: 20px; 
    right: 20px; 
    z-index: 9999; 
    min-width: 350px; 
    max-width: 500px;
    transform: translateX(100%);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  `

  alertDiv.innerHTML = `
    <div class="d-flex align-items-center">
      <div class="flex-grow-1">${message}</div>
      <button type="button" class="btn-close ms-3" onclick="this.parentElement.parentElement.remove()"></button>
    </div>
  `

  document.body.appendChild(alertDiv)

  // Animate in
  setTimeout(() => {
    alertDiv.style.transform = "translateX(0)"
  }, 100)

  // Auto remove after 6 seconds
  setTimeout(() => {
    if (alertDiv.parentNode) {
      alertDiv.style.opacity = "0"
      alertDiv.style.transform = "translateX(100%)"
      setTimeout(() => alert.remove(), 300)
    }
  }, 6000)
}

function logout() {
  if (confirm("Are you sure you want to logout?")) {
    setTimeout(() => {
      localStorage.removeItem("currentUser")
      currentUser = null
      // If login page exists in DOM (single-page mode), reveal it; otherwise, redirect
      const loginPage = document.getElementById("loginPage")
      const mainApp = document.getElementById("mainApp")
      if (loginPage && mainApp) {
        mainApp.style.display = "none"
        loginPage.style.display = "block"
        loginPage.style.opacity = "1"
      } else {
        window.location.href = "login.html"
      }
    }, 150)
  }
}

let updateInterval = null

function startRealTimeUpdates() {
  if (updateInterval) clearInterval(updateInterval)

  updateInterval = setInterval(() => {
    if (currentUser && currentUser.type === "staff") {
      const currentBank = bloodBanks.find((b) => b.id === currentUser.bankId)
      if (currentBank && Math.random() < 0.15) {
        // 15% chance every 30 seconds
        const bloodTypes = Object.keys(currentBank.stock)
        const randomType = bloodTypes[Math.floor(Math.random() * bloodTypes.length)]
        const change = Math.floor(Math.random() * 3) - 1 // -1 to +1

        const oldValue = currentBank.stock[randomType]
        currentBank.stock[randomType] = Math.max(0, oldValue + change)

        if (change !== 0) {
          localStorage.setItem("bloodBanks", JSON.stringify(bloodBanks))
          displayStock()

          if (change > 0) {
            showAlert(`📈 New ${randomType} donation received! Stock updated.`, "info")
          } else if (oldValue > 0) {
            showAlert(`📉 ${randomType} unit used. Stock updated.`, "info")
          }
        }
      }
    }
  }, 30000) // Every 30 seconds
}

// Start real-time updates when app loads
document.addEventListener("DOMContentLoaded", () => {
  setTimeout(startRealTimeUpdates, 5000) // Start after 5 seconds
})

window.addEventListener("beforeunload", () => {
  if (updateInterval) {
    clearInterval(updateInterval)
  }
})

// Sync donor and staff dashboards across tabs/windows when localStorage changes
window.addEventListener("storage", (e) => {
  if (!currentUser) return

  if (e.key === "bloodBanks") {
    try {
      const updated = e.newValue ? JSON.parse(e.newValue) : []
      if (Array.isArray(updated)) {
        bloodBanks = updated

        if (currentUser.type === "donor") {
          const nearbyEl = document.getElementById("nearbyBanks")
          if (nearbyEl) {
            const prev = parseInt(nearbyEl.textContent || "0", 10)
            const next = bloodBanks.length
            animateCounter("nearbyBanks", isNaN(prev) ? 0 : prev, next, 600)
          }
          searchBloodBanks()
        } else if (currentUser.type === "staff") {
          const currentBank = bloodBanks.find((b) => b.id === currentUser.bankId)
          if (currentBank) {
            displayStock()
            const totalStockEl = document.getElementById("totalStock")
            const lowStockEl = document.getElementById("lowStockCount")
            if (totalStockEl && lowStockEl) {
              const newTotal = Object.values(currentBank.stock).reduce((sum, qty) => sum + qty, 0)
              const newLow = Object.values(currentBank.stock).filter((qty) => qty < 10).length
              const prevTotal = parseInt(totalStockEl.textContent || "0", 10)
              const prevLow = parseInt(lowStockEl.textContent || "0", 10)
              animateCounter("totalStock", isNaN(prevTotal) ? 0 : prevTotal, newTotal, 600)
              animateCounter("lowStockCount", isNaN(prevLow) ? 0 : prevLow, newLow, 600)
            }
          }
        } else if (currentUser.type === "admin") {
          loadAdminDashboard()
          searchBloodBanksAdmin()
        }
      }
    } catch (_) {}
  } else if (e.key === "users") {
    if (currentUser.type === "admin") {
      loadAdminDashboard()
      searchUsers()
      displayDonorListAdmin()
    }
  } else if (e.key === "emergencyRequests") {
    try {
      emergencyRequests = e.newValue ? JSON.parse(e.newValue) : []
    } catch (_) {}
    if (currentUser.type === "admin") {
      loadAdminDashboard()
    }
  }
})

// Display search results
function displaySearchResults(banks, filterBloodType = "", distances = null) {
  const container = document.getElementById("searchResults")
  if (!container) return

  if (banks.length === 0) {
    container.innerHTML = '<div class="alert alert-warning">No blood banks found matching your criteria.</div>'
    return
  }

  const getDistanceKm = (bank) => {
    if (!Array.isArray(distances)) return null
    const entry = distances.find((d) => d.bank && d.bank.id === bank.id)
    return entry?.distanceKm ?? null
  }

  container.innerHTML = banks
    .map((bank) => {
      const stockDisplay = Object.entries(bank.stock)
        .filter(([type, qty]) => !filterBloodType || type === filterBloodType)
        .map(([type, qty]) => {
          let badgeClass = "out-of-stock"
          if (qty > 10) badgeClass = "available"
          else if (qty > 0) badgeClass = "low-stock"

          return `<span class="blood-type-badge ${badgeClass}">${type}: ${qty}</span>`
        })
        .join("")

      const dist = getDistanceKm(bank)
      const distanceBadge = dist != null ? `<span class="badge bg-secondary ms-2">${dist} km</span>` : ""

      return `
            <div class="blood-bank-item">
                <h6>${bank.name} ${distanceBadge}</h6>
                <p class="mb-2"><i class="fas fa-map-marker-alt me-2"></i>${bank.address}</p>
                <p class="mb-2"><i class="fas fa-phone me-2"></i>${bank.phone}</p>
                <div class="mb-2">${stockDisplay}</div>
                <button class="btn btn-primary btn-sm" onclick="callBloodBank('${bank.phone}')">
                    <i class="fas fa-phone"></i> Call Now
                </button>
            </div>
        `
    })
    .join("")

  // After search results are displayed, auto-fill the Emergency Request location if a valid search location was used
  const searchLocationInput = document.getElementById("searchLocation")
  const emergencyLocationInput = document.getElementById("emergencyHospitalLocation")
  if (searchLocationInput && emergencyLocationInput) {
    const searchedLocation = searchLocationInput.value.trim()
    if (searchedLocation && banks.length > 0) {
      // Only auto-fill if results are found for the search, suggesting a valid location
      emergencyLocationInput.value = searchedLocation
    } else if (banks.length === 0) {
      // If no results, clear the emergency location input as it might be invalid
      emergencyLocationInput.value = ""
    }
  }
}

// Check blood type compatibility
function isCompatibleDonor(donorType, neededType) {
  const compatibility = {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
  }

  return compatibility[donorType]?.includes(neededType) || false
}

function toRad(deg) {
  return (deg * Math.PI) / 180
}
function haversineDistanceMeters(a, b) {
  const R = 6371000
  const dLat = toRad((b.lat || 0) - (a.lat || 0))
  const dLon = toRad((b.lng || 0) - (a.lng || 0))
  const lat1 = toRad(a.lat || 0)
  const lat2 = toRad(b.lat || 0)
  const sinDLat = Math.sin(dLat / 2)
  const sinDLon = Math.sin(dLon / 2)
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return R * c
}

// Removed sendSmsToNumber function, now handling all SMS as simulated
function sendSmsToNumber(phone) {
  showAlert(`✉️ Simulating SMS to ${phone}... `, "info")
}

// Removed callBloodBank function, now handling all calls as simulated
function callBloodBank(phone) {
  showAlert(`📞 Simulating call to ${phone}... `, "info")
}

// Initialize Google Map (called by Google Maps API script)
function initMap() {
  // This function is required by Google Maps API. We'll use it as a placeholder.
  // The actual map initialization for nearby donors will happen in showNearbyDonorsMap.
}

// Show nearby donors on a map
function showNearbyDonorsMap() {
  if (!currentUser || currentUser.type !== "donor") {
    showAlert("Only donors can view nearby donors on map.", "danger")
    return
  }

  const mapModal = new bootstrap.Modal(document.getElementById("nearbyDonorsMapModal"))
  mapModal.show()

  // Give modal time to become visible
  setTimeout(() => { 
    const mapElement = document.getElementById("map")
    if (!mapElement) {
      showAlert("Map element not found!.", "danger")
      return
    }

    if (lastDonorSearchResults.length === 0) {
      showAlert("Please search for blood banks first to find nearby donors.", "warning")
      return
    }

    // Determine a center for the map based on the donor's location or the first search result
    let mapCenter = { lat: 13.0613, lng: 80.2436 } // Default to Nungambakkam, Chennai
    const users = JSON.parse(localStorage.getItem("users"))
    const currentDonorData = (users?.donors || []).find((d) => d.id === currentUser.id)

    if (currentDonorData && currentDonorData.latitude && currentDonorData.longitude) {
      mapCenter = { lat: currentDonorData.latitude, lng: currentDonorData.longitude }
    } else {
      // Fallback to first search result if available and has coordinates
      const firstResultWithCoords = lastDonorSearchResults.find((r) => r.bank.latitude && r.bank.longitude)
      if (firstResultWithCoords) {
        mapCenter = { lat: firstResultWithCoords.bank.latitude, lng: firstResultWithCoords.bank.longitude }
      }
    }

    const map = new google.maps.Map(mapElement, {
      zoom: 12,
      center: mapCenter,
      mapId: "DEMO_MAP_ID", // Or use a custom map style ID if you have one
    })

    // Re-filter and add markers for nearby *compatible donors* based on the last search criteria
    const searchBloodType = document.getElementById("searchBloodType")?.value || ""
    const locationText = document.getElementById("searchLocation")?.value || ""
    const nearMe = document.getElementById("nearMeToggle")?.checked || false
    const nearRadiusKm = Number.parseFloat(document.getElementById("nearMeRadius")?.value || "5")

    let eligibleDonors = (users?.donors || []).filter((d) => {
      // Check compatibility with selected blood type in search filter (if any)
      const isTypeCompatible = !searchBloodType || isCompatibleDonor(d.bloodType, searchBloodType)

      // Check proximity if nearMe was active in the last search
      if (nearMe && currentDonorData && currentDonorData.latitude && currentDonorData.longitude && d.latitude && d.longitude) {
        const dist = haversineDistanceMeters(
          { lat: currentDonorData.latitude, lng: currentDonorData.longitude },
          { lat: d.latitude, lng: d.longitude }
        )
        return isTypeCompatible && dist <= nearRadiusKm * 1000
      }
      // If not nearMe, or no donor location, just rely on blood type compatibility
      return isTypeCompatible
    })

    // If a specific location was typed, filter by proximity to that location for donors (client-side only now)
    if (!nearMe && locationText) {
      const searchLoc = inferLatLngFromAddress(locationText) // Use client-side inference
      if (searchLoc) {
        eligibleDonors = eligibleDonors.filter((d) => {
          if (d.latitude && d.longitude) {
            const dist = haversineDistanceMeters({ lat: d.latitude, lng: d.longitude }, searchLoc)
            return dist <= nearRadiusKm * 1000 // Use the search radius for this case too
          }
          return false
        })
      }
    }

    if (eligibleDonors.length > 0) {
      for (const donor of eligibleDonors) {
        if (donor.latitude && donor.longitude) {
          const marker = new google.maps.Marker({
            position: { lat: donor.latitude, lng: donor.longitude },
            map,
            title: `${donor.firstName} ${donor.lastName} (${donor.bloodType})`,
            icon: {
              url: "https://maps.google.com/mapfiles/ms/icons/red-dot.png", // Red for donors
              scaledSize: new google.maps.Size(32, 32),
            },
          })
          const infoWindow = new google.maps.InfoWindow({
            content: `
              <div>
                <h6>${donor.firstName} ${donor.lastName}</h6>
                <p>Blood Type: ${donor.bloodType}</p>
                <p>Phone: ${donor.phone}</p>
              </div>
            `,
          })
          marker.addListener("click", () => {
            infoWindow.open(map, marker)
          })
        }
      }
    }

    // Add markers for blood banks from the last search results
    if (lastDonorSearchResults.length > 0) {
      for (const result of lastDonorSearchResults) {
        const bank = result.bank
        // Ensure the bank has coordinates (from initial data or inferred)
        const bankCoords = inferLatLngFromAddress(bank.address)
        if (bankCoords) {
          const marker = new google.maps.Marker({
            position: { lat: bankCoords.lat, lng: bankCoords.lng },
            map,
            title: `${bank.name} - Blood Bank`,
            icon: {
              url: "https://maps.google.com/mapfiles/ms/icons/green-dot.png", // Green for blood banks
              scaledSize: new google.maps.Size(32, 32),
            },
          })
          const stockDisplay = Object.entries(bank.stock || {})
            .map(([type, qty]) => {
              let badgeClass = "out-of-stock"
              if (qty > 10) badgeClass = "available"
              else if (qty > 0) badgeClass = "low-stock"
              return `<span class="badge bg-${badgeClass.replace('out-of-stock','danger').replace('low-stock','warning').replace('available','success')}">${type}: ${qty}</span>`
            })
            .join("")

          const infoWindow = new google.maps.InfoWindow({
            content: `
              <div>
                <h6>${bank.name}</h6>
                <p>${bank.address}</p>
                <p>Phone: ${bank.phone}</p>
                <div>Stock: ${stockDisplay}</div>
              </div>
            `,
          })
          marker.addListener("click", () => {
            infoWindow.open(map, marker)
          })
        }
      }
    }

    // Add a marker for the current user's location if available
    if (currentDonorData?.latitude && currentDonorData?.longitude && currentUser?.type === "donor") {
      new google.maps.Marker({
        position: { lat: currentDonorData.latitude, lng: currentDonorData.longitude },
        map,
        title: "My Location",
        icon: {
          url: "https://maps.google.com/mapfiles/ms/icons/blue-dot.png",
          scaledSize: new google.maps.Size(32, 32),
        },
      })
    }

    if (eligibleDonors.length === 0 && lastDonorSearchResults.length === 0) {
      showAlert("No nearby compatible donors or blood banks found to display on the map.", "info")
    }
  }, 200) // Delay to ensure modal is visible before map initialization
}

// Re-add initializeEventListeners, debounce, animateCounter, searchBloodBanks, inferLatLngFromAddress, displaySearchResults
// These were mistakenly removed or commented out in prior turns when trying to remove backend.
// They are essential for client-side functionality.

function initializeEventListeners() {
  // Add enter key support for login forms
  document.querySelectorAll(".login-form input").forEach((input) => {
    input.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        const form = input.closest("form")
        if (form) {
          form.dispatchEvent(new Event("submit"))
        }
      }
    })
  })

  // Add real-time search for blood banks
  const searchInputs = ["searchBloodType", "searchLocation"]
  searchInputs.forEach((id) => {
    const element = document.getElementById(id)
    if (element) {
      element.addEventListener("input", debounce(searchBloodBanks, 500))
    }
  })

  // Event listener for showing/hiding staff/admin specific form fields when adding new user
  const newUserTypeSelect = document.getElementById("newUserType")
  if (newUserTypeSelect) {
    newUserTypeSelect.addEventListener("change", (e) => {
      const selectedType = e.target.value
      const donorForm = document.getElementById("newUserForm")?.querySelector("form[onsubmit*='donor']")
      const staffForm = document.getElementById("newUserForm")?.querySelector("form[onsubmit*='staff']")

      if (donorForm) donorForm.style.display = selectedType === "donor" ? "block" : "none"
      if (staffForm) staffForm.style.display = selectedType === "staff" ? "block" : "none"
    })
  }
}

function debounce(func, wait) {
  let timeout
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout)
      func(...args)
    }
    clearTimeout(timeout)
    timeout = setTimeout(later, wait)
  }
}

function animateCounter(elementId, start, end, duration) {
  const element = document.getElementById(elementId)
  if (!element) return

  const startTime = performance.now()
  const difference = end - start

  function updateCounter(currentTime) {
    const elapsed = currentTime - startTime
    const progress = Math.min(elapsed / duration, 1)

    // Easing function for smooth animation
    const easeOutQuart = 1 - Math.pow(1 - progress, 4)
    const current = Math.floor(start + difference * easeOutQuart)

    element.textContent = current

    if (progress < 1) {
      requestAnimationFrame(updateCounter)
    } else {
      element.textContent = end
    }
  }

  requestAnimationFrame(updateCounter)
}

function searchBloodBanks() {
  const resultsContainer = document.getElementById("searchResults")
  if (!resultsContainer) return

  // Show loading state
  resultsContainer.innerHTML =
    '<div class="text-center py-4"><div class="loading"></div> Searching blood banks...</div>'

  setTimeout(async () => {
    // Always read the latest blood banks from localStorage to stay in sync across tabs
    try {
      const storedBanks = JSON.parse(localStorage.getItem("bloodBanks"))
      if (Array.isArray(storedBanks)) bloodBanks = storedBanks
    } catch (_) {}

    const bloodType = document.getElementById("searchBloodType")?.value || ""
    const locationText = document.getElementById("searchLocation")?.value || ""
    const nearMe = document.getElementById("nearMeToggle")?.checked || false
    const nearRadiusKm = Number.parseFloat(document.getElementById("nearMeRadius")?.value || "5")

    let results = bloodBanks

    // Filter by blood type if specified
    if (bloodType) {
      results = results.filter((bank) => bank.stock[bloodType] > 0)
    }

    // If near-me is enabled, determine origin lat/lng from user or typed location
    /** @type {{ lat: number, lng: number } | null} */
    let origin = null

    try {
      if (nearMe) {
        // Prefer logged-in donor's geocoded coordinates
        if (currentUser?.type === "donor" && currentUser.latitude && currentUser.longitude) {
          origin = { lat: currentUser.latitude, lng: currentUser.longitude }
        } else if (locationText) {
          // Use client-side inference for typed location
          origin = inferLatLngFromAddress(locationText)
        } else {
          // Attempt browser geolocation as last resort
          try {
            const pos = await new Promise((resolve, reject) => {
              if (!navigator.geolocation)
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 })
            })
            origin = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          } catch (_) {}
        }
      }
    } catch (_) {}

    // If a location text is entered and near-me is off, just text-match filter
    if (!origin && locationText) {
      results = results.filter(
        (bank) =>
          bank.address.toLowerCase().includes(locationText.toLowerCase()) ||
          bank.name.toLowerCase().includes(locationText.toLowerCase()),
      )
    }

    // If we have an origin, compute distances and filter/sort by radius
    /** @type {Array<{ bank: any, distanceKm?: number }>} */
    let withDistances = results.map((bank) => ({ bank }))
    if (origin) {
      withDistances = results.map((bank) => {
        // Very simple lookup table for demo: assign rough coordinates to known locality strings in bank.address
        const inferred = inferLatLngFromAddress(bank.address)
        if (inferred) {
          const meters = haversineDistanceMeters(origin, inferred)
          return { bank, distanceKm: Math.round((meters / 1000) * 10) / 10 }
        }
        return { bank, distanceKm: undefined }
      })

      // Filter by radius where distance known
      withDistances = withDistances.filter((r) => r.distanceKm === undefined || r.distanceKm <= nearRadiusKm)

      // Sort: known distances ascending first, then unknowns
      withDistances.sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) return 0
        if (a.distanceKm == null) return 1
        if (b.distanceKm == null) return -1
        return a.distanceKm - b.distanceKm
      })
    }

    displaySearchResults(withDistances.map((r) => r.bank), bloodType, withDistances)

    // Store the search results for the map function, including distance info
    lastDonorSearchResults = withDistances
    const mapBtn = document.getElementById("viewDonorsMapBtn")
    if (mapBtn) {
      mapBtn.style.display = withDistances.length > 0 ? "inline-block" : "none"
    }
  }, 800) // Simulate search delay
}

function inferLatLngFromAddress(address) {
  const a = (address || "").toLowerCase()
  // Approximate coordinates for demo purposes
  const map = {
    nungambakkam: { lat: 13.0613, lng: 80.2436 },
    egmore: { lat: 13.0721, lng: 80.2592 },
    chromepet: { lat: 12.9527, lng: 80.1417 },
    t_nagar: { lat: 13.0418, lng: 80.2337 },
    tnagar: { lat: 13.0418, lng: 80.2337 },
    guindy: { lat: 13.0108, lng: 80.2120 },
    saidapet: { lat: 13.0213, lng: 80.2209 },
    anna_nagar: { lat: 13.0878, lng: 80.2103 },
    annanagar: { lat: 13.0878, lng: 80.2103 },
    adyar: { lat: 13.0050, lng: 80.2550 },
  }
  for (const key of Object.keys(map)) {
    if (a.includes(key.replace(/_/g, " "))) return map[key]
  }
  return null
}

// Load admin dashboard
function loadAdminDashboard() {
  const users = JSON.parse(localStorage.getItem("users"))
  const donorCount = users?.donors?.length || 0
  const staffCount = users?.staff?.length || 0
  const adminCount = users?.admins?.length || 0
  const totalUsers = donorCount + staffCount + adminCount

  const totalBanks = bloodBanks.length
  const totalDonations = (users?.donors || []).reduce((sum, d) => sum + (d.totalDonations || 0), 0)
  const totalEmergencies = emergencyRequests.length

  animateCounter("totalUsers", 0, totalUsers, 800)
  animateCounter("totalBloodBanks", 0, totalBanks, 900)
  animateCounter("totalDonationsAdmin", 0, totalDonations, 1000)
  animateCounter("emergencyRequestsAdmin", 0, totalEmergencies, 1100)

  // Populate Admin Donor List
  displayDonorListAdmin()
}

function displayDonorListAdmin() {
  const container = document.getElementById("donorListAdmin")
  if (!container) return

  const users = JSON.parse(localStorage.getItem("users"))
  const list = users?.donors || []

  if (list.length === 0) {
    container.innerHTML = '<div class="alert alert-info">No donors registered yet.</div>'
    return
  }

  container.innerHTML = list
    .map(
      (d) => `
      <div class="blood-bank-item">
        <div class="d-flex justify-content-between align-items-center">
          <div>
            <h6>${d.firstName} ${d.lastName}</h6>
            <p class="mb-1"><strong>Blood Type:</strong> ${d.bloodType}</p>
            <p class="mb-1"><i class="fas fa-envelope me-2"></i>${d.email}</p>
            <p class="mb-0"><i class="fas fa-phone me-2"></i>${d.phone}</p>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-outline-primary btn-sm" onclick="showDonorDashboard(${d.id})"><i class="fas fa-eye me-1"></i>View</button>
            <button class="btn btn-outline-success btn-sm" onclick="sendSmsToNumber('${d.phone || ""}' )"><i class="fas fa-sms me-1"></i>SMS</button>
          </div>
        </div>
      </div>
    `,
    )
    .join("")
}

function searchUsers() {
  const query = (document.getElementById("adminSearchUsers")?.value || "").toLowerCase().trim()
  const container = document.getElementById("userManagementResults")
  if (!container) return

  const users = JSON.parse(localStorage.getItem("users"))
  const donors = (users?.donors || []).filter((d) =>
    `${d.firstName} ${d.lastName}`.toLowerCase().includes(query) ||
    d.email.toLowerCase().includes(query) ||
    d.phone.toLowerCase().includes(query),
  )
  const staff = (users?.staff || []).filter((s) =>
    s.username.toLowerCase().includes(query) ||
    (s.email || "").toLowerCase().includes(query) ||
    (s.licenseNumber || "").toLowerCase().includes(query) ||
    (s.bankName || "").toLowerCase().includes(query),
  )
  const admins = (users?.admins || []).filter((a) => a.username.toLowerCase().includes(query) || (a.name || "").toLowerCase().includes(query))

  const renderSection = (title, items, renderItem) =>
    items.length
      ? `
        <div class="mb-3">
          <h6>${title} (${items.length})</h6>
          ${items.map(renderItem).join("")}
        </div>
      `
      : ""

  const donorHtml = renderSection(
    "Donors",
    donors,
    (d) => `
      <div class="blood-bank-item d-flex justify-content-between align-items-center">
        <div>
          <div><strong>${d.firstName} ${d.lastName}</strong> · ${d.bloodType}</div>
          <div class="text-muted small">${d.email} · ${d.phone}</div>
        </div>
        <button class="btn btn-sm btn-outline-primary" onclick="showDonorDashboard(${d.id})">View</button>
      </div>
    `,
  )

  const staffHtml = renderSection(
    "Staff",
    staff,
    (s) => `
      <div class="blood-bank-item">
        <div><strong>${s.username}</strong> · ${s.bankName || "-"}</div>
        <div class="text-muted small">${s.email || "-"} · ${s.licenseNumber || "-"}</div>
      </div>
    `,
  )

  const adminHtml = renderSection(
    "Admins",
    admins,
    (a) => `
      <div class="blood-bank-item">
        <div><strong>${a.username}</strong> · ${a.name || "-"}</div>
      </div>
    `,
  )

  container.innerHTML = donorHtml + staffHtml + adminHtml || '<div class="alert alert-info mt-3">No users found.</div>'
}

function searchBloodBanksAdmin() {
  const query = (document.getElementById("adminSearchBanks")?.value || "").toLowerCase().trim()
  const container = document.getElementById("bankManagementResults")
  if (!container) return

  const results = bloodBanks.filter((b) =>
    b.name.toLowerCase().includes(query) ||
    (b.address || "").toLowerCase().includes(query) ||
    (b.phone || "").toLowerCase().includes(query) ||
    (b.email || "").toLowerCase().includes(query),
  )

  if (results.length === 0) {
    container.innerHTML = '<div class="alert alert-warning mt-3">No blood banks match your search.</div>'
    return
  }

  const stockBadge = (qty) => (qty > 10 ? "available" : qty > 0 ? "low-stock" : "out-of-stock")

  container.innerHTML = results
    .map((bank) => {
      const stockDisplay = Object.entries(bank.stock || {})
        .map(([type, qty]) => `<span class="blood-type-badge ${stockBadge(qty)}">${type}: ${qty}</span>`)
        .join("")
      return `
        <div class="blood-bank-item">
          <h6>${bank.name}</h6>
          <div class="text-muted small mb-1"><i class="fas fa-map-marker-alt me-2"></i>${bank.address || "-"}</div>
          <div class="text-muted small mb-2"><i class="fas fa-phone me-2"></i>${bank.phone || "-"}</div>
          <div class="mb-2">${stockDisplay}</div>
          <button class="btn btn-sm btn-primary" onclick="callBloodBank('${bank.phone}')">
            <i class="fas fa-phone"></i> Call Now
          </button>
        </div>
      `
    })
    .join("")
}

function displayStock() {
  const container = document.getElementById("stockDisplay")
  if (!container) return

  // Determine which bank to show
  let bankId = currentUser && currentUser.bankId
  const selectEl = document.getElementById("stockBankSelect")
  if (selectEl && selectEl.value) bankId = Number.parseInt(selectEl.value)

  const bank = bloodBanks.find((b) => b.id === bankId) || bloodBanks[0]
  if (!bank) {
    container.innerHTML = '<div class="alert alert-info">No blood bank selected.</div>'
    return
  }

  const bloodTypesOrder = ["A+","A-","B+","B-","AB+","AB-","O+","O-"]
  const maxCapacity = 50 // assumed visual cap for progress calculation

  const toProgress = (qty) => {
    const pct = Math.min(100, Math.round((qty / maxCapacity) * 100))
    let cls = "bg-danger"
    if (qty > 10) cls = "bg-success"
    else if (qty > 0) cls = "bg-warning"
    return { pct, cls }
  }

  container.innerHTML = bloodTypesOrder
    .map((type) => {
      const qty = (bank.stock && typeof bank.stock[type] === "number") ? bank.stock[type] : 0
      const { pct, cls } = toProgress(qty)
      return `
        <div class="col-md-3 mb-3">
          <div class="card h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h6 class="mb-0">${type}</h6>
                <span class="badge ${qty > 10 ? "bg-success" : qty > 0 ? "bg-warning text-dark" : "bg-danger"}">${qty} units</span>
              </div>
              <div class="progress" style="height: 8px;">
                <div class="progress-bar ${cls}" role="progressbar" style="width: ${pct}%" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"></div>
              </div>
            </div>
          </div>
        </div>
      `
    })
    .join("")
}

function resetAppData() {
  if (!confirm("This will reset demo data and log you out. Continue?")) return

  try {
    const keysToRemove = ["bloodBanks", "users", "emergencyRequests", "currentUser"]
    keysToRemove.forEach((k) => localStorage.removeItem(k))

    // Reinitialize defaults
    initializeData()

    // Return to login UI immediately
    const mainApp = document.getElementById("mainApp")
    const loginPage = document.getElementById("loginPage")
    if (mainApp && loginPage) {
      mainApp.style.display = "none"
      loginPage.style.display = "block"
      loginPage.style.opacity = "1"
    }

    showAlert("🔄 Data reset to defaults. Redirecting to login...", "success")

    // Short delay to allow alert to show, then reload for a clean state
    setTimeout(() => {
      try { if (updateInterval) clearInterval(updateInterval) } catch (_) {}
      location.reload()
    }, 600)
  } catch (error) {
    console.error("Reset error:", error)
    showAlert("Failed to reset data. Please refresh the page.", "danger")
  }
}
