/* ============================================
   EDUSPHERE - MAIN JAVASCRIPT
   ============================================ */
// Auto-clear localStorage if dashboard not ready
if (window.location.pathname === '/' && localStorage.getItem('user')) {
    localStorage.removeItem('user');
}
// API Base URL
const API_BASE = 'http://localhost:3000';

// Show popup notification
function showPopup(message, type = 'success') {
    const popup = document.createElement('div');
    popup.className = `popup popup-${type}`;
    const icons = { success: '✓', error: '✗', warning: '⚠', info: 'ℹ' };
    popup.innerHTML = `
        <span style="font-size: 18px;">${icons[type] || icons.success}</span>
        <span>${message}</span>
    `;
    document.body.appendChild(popup);
    setTimeout(() => popup.remove(), 3000);
}

// Show/hide loading
function showLoading(show) {
    let loader = document.getElementById('globalLoader');
    if (show) {
        if (!loader) {
            loader = document.createElement('div');
            loader.id = 'globalLoader';
            loader.className = 'loader';
            loader.innerHTML = '<div class="spinner"></div>';
            document.body.appendChild(loader);
        }
    } else if (loader) {
        loader.remove();
    }
}

// Fetch API wrapper
async function fetchAPI(endpoint) {
    try {
        const response = await fetch(`${API_BASE}${endpoint}`);
        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        return { success: false, error: error.message };
    }
}

// Load dashboard statistics
async function loadStatistics() {
    try {
        const students = await fetchAPI('/api/students');
        const teachers = await fetchAPI('/api/teachers');
        const classes = await fetchAPI('/api/classes');
        const subjects = await fetchAPI('/api/subjects');
        
        if (students.success) {
            document.querySelectorAll('.stat-students').forEach(el => el.textContent = students.students.length);
        }
        if (teachers.success) {
            document.querySelectorAll('.stat-teachers').forEach(el => el.textContent = teachers.teachers.length);
        }
        if (classes.success) {
            document.querySelectorAll('.stat-classes').forEach(el => el.textContent = classes.classes.length);
        }
        if (subjects.success) {
            document.querySelectorAll('.stat-subjects').forEach(el => el.textContent = subjects.subjects.length);
        }
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

// Check if user is logged in
function checkAuth() {
    const user = localStorage.getItem('user');
    if (user) {
        const userData = JSON.parse(user);
        const redirectMap = {
            'Admin': '/admin-dashboard',
            'Teacher': '/teacher-dashboard',
            'Student': '/student-dashboard'
        };
        if (redirectMap[userData.role] && window.location.pathname === '/') {
            setTimeout(() => {
                window.location.href = redirectMap[userData.role];
            }, 500);
        }
    }
}

// Logout function
function logout() {
    localStorage.removeItem('user');
    showPopup('Logged out successfully', 'success');
    setTimeout(() => window.location.href = '/', 1000);
}

// Sticky navbar
function initStickyNav() {
    const navbar = document.getElementById('mainNavbar');
    if (!navbar) return;
    window.addEventListener('scroll', () => {
        navbar.classList.toggle('scrolled', window.scrollY > 50);
    });
}

// Smooth scroll for anchor links
function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });
}

// Login button handler
function initLoginButton() {
    const loginBtns = document.querySelectorAll('#loginBtn, .btn-login');
    loginBtns.forEach(btn => {
        btn.addEventListener('click', () => window.location.href = '/login');
    });
}

// Initialize everything
document.addEventListener('DOMContentLoaded', () => {
    initStickyNav();
    initSmoothScroll();
    initLoginButton();
    loadStatistics();
    checkAuth();
});