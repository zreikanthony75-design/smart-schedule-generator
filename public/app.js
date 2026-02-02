// Smart Schedule Generator - Frontend Application
const API_URL = window.location.origin;

class ScheduleGenerator {
    constructor() {
        this.token = localStorage.getItem('auth_token');
        this.user = JSON.parse(localStorage.getItem('user') || 'null');
        this.schedule = [];
        this.remindersEnabled = false;
        this.reminderTimeouts = [];
        this.deferredPrompt = null;
        
        this.init();
    }

    init() {
        // DOM Elements
        this.plansInput = document.getElementById('plansInput');
        this.startTimeInput = document.getElementById('startTime');
        this.endTimeInput = document.getElementById('endTime');
        this.breakFrequencySelect = document.getElementById('breakFrequency');
        this.generateBtn = document.getElementById('generateBtn');
        this.loadingSection = document.getElementById('loadingSection');
        this.scheduleSection = document.getElementById('scheduleSection');
        this.scheduleTimeline = document.getElementById('scheduleTimeline');
        this.scheduleSummary = document.getElementById('scheduleSummary');
        this.enableRemindersBtn = document.getElementById('enableReminders');
        this.exportPdfBtn = document.getElementById('exportPdf');
        this.exportCalendarBtn = document.getElementById('exportCalendar');
        
        // Auth elements
        this.authButtons = document.getElementById('authButtons');
        this.userMenu = document.getElementById('userMenu');
        this.authModal = document.getElementById('authModal');
        this.loginForm = document.getElementById('loginForm');
        this.signupForm = document.getElementById('signupForm');
        this.upgradeBanner = document.getElementById('upgradeBanner');

        // Event Listeners
        this.generateBtn.addEventListener('click', () => this.generateSchedule());
        this.enableRemindersBtn.addEventListener('click', () => this.toggleReminders());
        this.exportPdfBtn.addEventListener('click', () => this.exportToPdf());
        this.exportCalendarBtn.addEventListener('click', () => this.exportToCalendar());

        // Auth event listeners
        document.getElementById('loginBtn').addEventListener('click', () => this.showAuthModal('login'));
        document.getElementById('signupBtn').addEventListener('click', () => this.showAuthModal('signup'));
        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
        document.getElementById('closeModal').addEventListener('click', () => this.hideAuthModal());
        document.getElementById('showSignup').addEventListener('click', (e) => { e.preventDefault(); this.showAuthModal('signup'); });
        document.getElementById('showLogin').addEventListener('click', (e) => { e.preventDefault(); this.showAuthModal('login'); });
        document.getElementById('loginSubmit').addEventListener('click', () => this.login());
        document.getElementById('signupSubmit').addEventListener('click', () => this.signup());
        document.getElementById('upgradeBtn')?.addEventListener('click', () => this.upgrade());

        // Close modal on outside click
        this.authModal.addEventListener('click', (e) => {
            if (e.target === this.authModal) this.hideAuthModal();
        });

        // Enter key on forms
        document.getElementById('loginPassword').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.login();
        });
        document.getElementById('signupPassword').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.signup();
        });

        // PWA Install prompt
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
            this.showInstallPrompt();
        });

        document.getElementById('installBtn')?.addEventListener('click', () => this.installPWA());
        document.getElementById('dismissInstall')?.addEventListener('click', () => this.hideInstallPrompt());

        // Check URL for payment status
        this.checkPaymentStatus();

        // Update UI based on auth state
        this.updateAuthUI();

        // Register service worker
        this.registerServiceWorker();

        // Request notification permission
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }

    // ============ AUTH METHODS ============

    async login() {
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!email || !password) {
            this.showToast('Please enter email and password', true);
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Login failed');
            }

            this.token = data.token;
            this.user = data.user;
            localStorage.setItem('auth_token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));

            this.hideAuthModal();
            this.updateAuthUI();
            this.showToast('Welcome back!');
        } catch (error) {
            this.showToast(error.message, true);
        }
    }

    async signup() {
        const name = document.getElementById('signupName').value.trim();
        const email = document.getElementById('signupEmail').value.trim();
        const password = document.getElementById('signupPassword').value;

        if (!email || !password) {
            this.showToast('Please enter email and password', true);
            return;
        }

        if (password.length < 6) {
            this.showToast('Password must be at least 6 characters', true);
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Registration failed');
            }

            this.token = data.token;
            this.user = data.user;
            localStorage.setItem('auth_token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));

            this.hideAuthModal();
            this.updateAuthUI();
            this.showToast('Account created! Welcome!');
        } catch (error) {
            this.showToast(error.message, true);
        }
    }

    logout() {
        this.token = null;
        this.user = null;
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
        this.updateAuthUI();
        this.showToast('Logged out successfully');
    }

    showAuthModal(mode = 'login') {
        this.authModal.classList.remove('hidden');
        if (mode === 'login') {
            this.loginForm.classList.remove('hidden');
            this.signupForm.classList.add('hidden');
        } else {
            this.loginForm.classList.add('hidden');
            this.signupForm.classList.remove('hidden');
        }
    }

    hideAuthModal() {
        this.authModal.classList.add('hidden');
    }

    updateAuthUI() {
        if (this.user) {
            this.authButtons.classList.add('hidden');
            this.userMenu.classList.remove('hidden');
            document.getElementById('userName').textContent = this.user.name || this.user.email;
            
            const planEl = document.getElementById('userPlan');
            planEl.textContent = this.user.subscription_status === 'premium' ? 'Premium' : 'Free';
            planEl.classList.toggle('premium', this.user.subscription_status === 'premium');

            // Show/hide upgrade banner
            if (this.user.subscription_status !== 'premium') {
                this.upgradeBanner.classList.remove('hidden');
                this.fetchPaymentStatus();
            } else {
                this.upgradeBanner.classList.add('hidden');
            }
        } else {
            this.authButtons.classList.remove('hidden');
            this.userMenu.classList.add('hidden');
            this.upgradeBanner.classList.add('hidden');
        }
    }

    async fetchPaymentStatus() {
        if (!this.token) return;

        try {
            const response = await fetch(`${API_URL}/api/payment/status`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (response.ok) {
                const data = await response.json();
                document.getElementById('schedulesRemaining').textContent = data.schedules_remaining;
            }
        } catch (error) {
            console.error('Failed to fetch payment status:', error);
        }
    }

    // ============ PAYMENT METHODS ============

    async upgrade() {
        if (!this.token) {
            this.showAuthModal('signup');
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/payment/create-checkout`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.token}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to create checkout');
            }

            // Redirect to Stripe checkout
            window.location.href = data.url;
        } catch (error) {
            this.showToast(error.message, true);
        }
    }

    checkPaymentStatus() {
        const urlParams = new URLSearchParams(window.location.search);
        const payment = urlParams.get('payment');

        if (payment === 'success') {
            this.showToast('Payment successful! Welcome to Premium!');
            // Refresh user data
            this.refreshUserData();
            // Clean URL
            window.history.replaceState({}, document.title, window.location.pathname);
        } else if (payment === 'cancelled') {
            this.showToast('Payment cancelled', true);
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    async refreshUserData() {
        if (!this.token) return;

        try {
            const response = await fetch(`${API_URL}/api/auth/me`, {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (response.ok) {
                const data = await response.json();
                this.user = data.user;
                localStorage.setItem('user', JSON.stringify(data.user));
                this.updateAuthUI();
            }
        } catch (error) {
            console.error('Failed to refresh user data:', error);
        }
    }

    // ============ SCHEDULE METHODS ============

    async generateSchedule() {
        const plans = this.plansInput.value.trim();
        
        if (!plans) {
            this.showToast('Please enter your plans for today', true);
            return;
        }

        // Show loading
        this.loadingSection.classList.remove('hidden');
        this.scheduleSection.classList.add('hidden');
        this.generateBtn.disabled = true;

        try {
            const headers = { 'Content-Type': 'application/json' };
            if (this.token) {
                headers['Authorization'] = `Bearer ${this.token}`;
            }

            const response = await fetch(`${API_URL}/api/schedule/generate`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    plans,
                    startTime: this.startTimeInput.value,
                    endTime: this.endTimeInput.value,
                    breakFrequency: this.breakFrequencySelect.value
                })
            });

            const data = await response.json();

            if (!response.ok) {
                if (data.upgrade_required) {
                    this.showToast('Free limit reached. Please upgrade to continue!', true);
                    this.upgradeBanner.classList.remove('hidden');
                    return;
                }
                throw new Error(data.error || 'Failed to generate schedule');
            }

            this.schedule = data.schedule;
            this.renderSchedule(data.schedule);
            this.scheduleSection.classList.remove('hidden');

            // Refresh user data to update remaining count
            if (this.token) {
                this.fetchPaymentStatus();
            }
        } catch (error) {
            console.error('Error generating schedule:', error);
            this.showToast(error.message, true);
        } finally {
            this.loadingSection.classList.add('hidden');
            this.generateBtn.disabled = false;
        }
    }

    renderSchedule(schedule) {
        // Clear existing
        this.scheduleTimeline.innerHTML = '';

        // Render each item
        schedule.forEach((item, index) => {
            const itemEl = document.createElement('div');
            itemEl.className = `timeline-item ${item.isBreak ? 'break' : ''} ${item.priority ? item.priority + '-priority' : ''}`;
            
            const priorityClass = item.priority ? `priority-${item.priority}` : '';
            const priorityEmoji = item.priority === 'high' ? '🔴' : item.priority === 'medium' ? '🟡' : '🟢';
            
            itemEl.innerHTML = `
                <div class="timeline-time">${this.formatTime(item.time)} - ${this.formatTime(item.endTime)}</div>
                <div class="timeline-task">${item.isBreak ? '☕ ' : ''}${item.task}</div>
                <div class="timeline-details">
                    <span class="timeline-tag">⏱️ ${item.duration} min</span>
                    ${!item.isBreak ? `<span class="timeline-tag ${priorityClass}">${priorityEmoji} ${item.priority} priority</span>` : ''}
                    ${item.notes ? `<span class="timeline-tag">💡 ${item.notes}</span>` : ''}
                </div>
            `;
            
            this.scheduleTimeline.appendChild(itemEl);
        });

        // Render summary
        this.renderSummary(schedule);
    }

    renderSummary(schedule) {
        const tasks = schedule.filter(item => !item.isBreak);
        const breaks = schedule.filter(item => item.isBreak);
        const totalWorkMinutes = tasks.reduce((sum, item) => sum + item.duration, 0);
        const totalBreakMinutes = breaks.reduce((sum, item) => sum + item.duration, 0);
        const highPriority = tasks.filter(item => item.priority === 'high').length;

        this.scheduleSummary.innerHTML = `
            <h3>📊 Schedule Summary</h3>
            <div class="summary-stats">
                <div class="stat">
                    <div class="stat-value">${tasks.length}</div>
                    <div class="stat-label">Tasks</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${this.formatDuration(totalWorkMinutes)}</div>
                    <div class="stat-label">Work Time</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${breaks.length}</div>
                    <div class="stat-label">Breaks</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${this.formatDuration(totalBreakMinutes)}</div>
                    <div class="stat-label">Break Time</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${highPriority}</div>
                    <div class="stat-label">High Priority</div>
                </div>
            </div>
        `;
    }

    formatTime(time24) {
        const [hours, minutes] = time24.split(':');
        const h = parseInt(hours);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12}:${minutes} ${ampm}`;
    }

    formatDuration(minutes) {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        if (hours === 0) return `${mins}m`;
        if (mins === 0) return `${hours}h`;
        return `${hours}h ${mins}m`;
    }

    // ============ REMINDERS ============

    toggleReminders() {
        if (!('Notification' in window)) {
            this.showToast('Notifications not supported in this browser', true);
            return;
        }

        if (Notification.permission === 'denied') {
            this.showToast('Notifications are blocked. Please enable them in browser settings.', true);
            return;
        }

        if (Notification.permission === 'default') {
            Notification.requestPermission().then(permission => {
                if (permission === 'granted') {
                    this.enableReminders();
                }
            });
            return;
        }

        if (this.remindersEnabled) {
            this.disableReminders();
        } else {
            this.enableReminders();
        }
    }

    enableReminders() {
        this.remindersEnabled = true;
        this.enableRemindersBtn.innerHTML = '<span>🔕</span> Disable Reminders';
        this.enableRemindersBtn.style.background = '#fef2f2';
        
        // Clear existing timeouts
        this.reminderTimeouts.forEach(timeout => clearTimeout(timeout));
        this.reminderTimeouts = [];

        // Set up reminders for each task
        const now = new Date();
        
        this.schedule.forEach(item => {
            const [hours, minutes] = item.time.split(':').map(Number);
            const taskTime = new Date();
            taskTime.setHours(hours, minutes, 0, 0);

            // Reminder 5 minutes before
            const reminderTime = new Date(taskTime.getTime() - 5 * 60 * 1000);
            
            if (reminderTime > now) {
                const timeout = setTimeout(() => {
                    this.showNotification(item);
                }, reminderTime.getTime() - now.getTime());
                
                this.reminderTimeouts.push(timeout);
            }
        });

        this.showToast(`Reminders enabled for ${this.reminderTimeouts.length} upcoming tasks!`);
    }

    disableReminders() {
        this.remindersEnabled = false;
        this.enableRemindersBtn.innerHTML = '<span>🔔</span> Enable Reminders';
        this.enableRemindersBtn.style.background = '';
        
        this.reminderTimeouts.forEach(timeout => clearTimeout(timeout));
        this.reminderTimeouts = [];
        
        this.showToast('Reminders disabled');
    }

    showNotification(item) {
        if (Notification.permission === 'granted') {
            const notification = new Notification('⏰ Upcoming Task', {
                body: `${item.task} starts in 5 minutes!\nDuration: ${item.duration} minutes`,
                icon: '/icons/icon-192x192.png',
                tag: item.time,
                requireInteraction: true
            });

            notification.onclick = () => {
                window.focus();
                notification.close();
            };

            setTimeout(() => notification.close(), 30000);
        }
    }

    // ============ EXPORT METHODS ============

    exportToPdf() {
        const printWindow = window.open('', '_blank');
        const today = new Date().toLocaleDateString('en-US', { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        });

        const scheduleHtml = this.schedule.map(item => `
            <tr class="${item.isBreak ? 'break' : ''} ${item.priority}-priority">
                <td>${this.formatTime(item.time)}</td>
                <td>${this.formatTime(item.endTime)}</td>
                <td>${item.isBreak ? '☕ ' : ''}${item.task}</td>
                <td>${item.duration} min</td>
                <td>${item.isBreak ? '-' : item.priority}</td>
            </tr>
        `).join('');

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>My Schedule - ${today}</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 40px; }
                    h1 { color: #6366f1; }
                    h2 { color: #64748b; font-weight: normal; }
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
                    th { background: #f8fafc; font-weight: 600; }
                    .break { background: #f0fdf4; }
                    .high-priority td:first-child { border-left: 4px solid #ef4444; }
                    .medium-priority td:first-child { border-left: 4px solid #f59e0b; }
                    .low-priority td:first-child { border-left: 4px solid #22c55e; }
                    @media print { body { padding: 20px; } }
                </style>
            </head>
            <body>
                <h1>📅 My Schedule</h1>
                <h2>${today}</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Start</th>
                            <th>End</th>
                            <th>Task</th>
                            <th>Duration</th>
                            <th>Priority</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${scheduleHtml}
                    </tbody>
                </table>
                <script>window.onload = () => { window.print(); }</script>
            </body>
            </html>
        `);

        this.showToast('PDF export opened in new tab');
    }

    exportToCalendar() {
        const today = new Date();
        const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
        
        let icsContent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Smart Schedule Generator//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH'
        ];

        this.schedule.forEach((item, index) => {
            const [startHours, startMinutes] = item.time.split(':').map(Number);
            const [endHours, endMinutes] = item.endTime.split(':').map(Number);
            
            const startTime = `${dateStr}T${String(startHours).padStart(2, '0')}${String(startMinutes).padStart(2, '0')}00`;
            const endTime = `${dateStr}T${String(endHours).padStart(2, '0')}${String(endMinutes).padStart(2, '0')}00`;
            
            icsContent.push(
                'BEGIN:VEVENT',
                `DTSTART:${startTime}`,
                `DTEND:${endTime}`,
                `SUMMARY:${item.task}`,
                `DESCRIPTION:Priority: ${item.priority}${item.notes ? '\\n' + item.notes : ''}`,
                `UID:${dateStr}-${index}@smartschedule`,
                'BEGIN:VALARM',
                'TRIGGER:-PT5M',
                'ACTION:DISPLAY',
                `DESCRIPTION:${item.task} starts in 5 minutes`,
                'END:VALARM',
                'END:VEVENT'
            );
        });

        icsContent.push('END:VCALENDAR');

        const blob = new Blob([icsContent.join('\r\n')], { type: 'text/calendar' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `schedule-${dateStr}.ics`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        this.showToast('Calendar file downloaded! Import it into your calendar app.');
    }

    // ============ PWA METHODS ============

    async registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                const registration = await navigator.serviceWorker.register('/service-worker.js');
                console.log('Service Worker registered:', registration.scope);
            } catch (error) {
                console.error('Service Worker registration failed:', error);
            }
        }
    }

    showInstallPrompt() {
        const prompt = document.getElementById('installPrompt');
        if (prompt) {
            prompt.classList.remove('hidden');
        }
    }

    hideInstallPrompt() {
        const prompt = document.getElementById('installPrompt');
        if (prompt) {
            prompt.classList.add('hidden');
        }
    }

    async installPWA() {
        if (!this.deferredPrompt) return;

        this.deferredPrompt.prompt();
        const { outcome } = await this.deferredPrompt.userChoice;
        
        if (outcome === 'accepted') {
            this.showToast('App installed successfully!');
        }
        
        this.deferredPrompt = null;
        this.hideInstallPrompt();
    }

    // ============ UTILITY METHODS ============

    showToast(message, isError = false) {
        const toast = document.getElementById('toast');
        const toastMessage = toast.querySelector('.toast-message');
        
        toastMessage.textContent = message;
        toast.classList.remove('hidden', 'error');
        if (isError) toast.classList.add('error');
        toast.classList.add('show');

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.classList.add('hidden'), 300);
        }, 3000);
    }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    window.app = new ScheduleGenerator();
});
