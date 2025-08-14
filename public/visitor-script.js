// DOM Elements
const registrationForm = document.getElementById('registrationForm');
const verificationForm = document.getElementById('verificationForm');
const checkinForm = document.getElementById('checkinForm');
const backToStep1 = document.getElementById('backToStep1');
const backToStep2 = document.getElementById('backToStep2');
const finishBtn = document.getElementById('finishBtn');
const sendCodeBtn = document.getElementById('sendCodeBtn');
const verificationMethod = document.getElementById('verificationMethod');
const verificationCodeGroup = document.querySelector('.verification-code-group');
const purpose = document.getElementById('purpose');
const otherPurposeGroup = document.getElementById('otherPurposeGroup');
const chatInput = document.getElementById('chatInput');
const sendMessageBtn = document.getElementById('sendMessageBtn');
const chatMessages = document.getElementById('chatMessages');
const micBtn = document.getElementById('micBtn');
const notificationModal = document.getElementById('notificationModal');
const closeModal = document.querySelector('.close-modal');
const modalOkBtn = document.getElementById('modalOkBtn');
const modalTitle = document.getElementById('modalTitle');
const modalMessage = document.getElementById('modalMessage');
const modalIcon = document.getElementById('modalIcon');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

// State
let currentStep = 1;
let visitorData = {};
let visitLogData = {};
let staffMembers = [];
let appointments = [];
let recognition;

// Initialize the page
document.addEventListener('DOMContentLoaded', () => {
    initializeSpeechRecognition();
    loadStaffMembers();
    setupEventListeners();
});

// Initialize Speech Recognition
function initializeSpeechRecognition() {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            chatInput.value = transcript;
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error', event.error);
            showNotification('error', 'Speech Recognition Error', 'There was an error with speech recognition. Please try again or type your message.');
        };
    } else {
        micBtn.style.display = 'none';
    }
}

// Setup Event Listeners
function setupEventListeners() {
    // Form submissions
    registrationForm.addEventListener('submit', handleRegistration);
    verificationForm.addEventListener('submit', handleVerification);
    checkinForm.addEventListener('submit', handleCheckin);

    // Navigation buttons
    backToStep1.addEventListener('click', () => goToStep(1));
    backToStep2.addEventListener('click', () => goToStep(2));
    finishBtn.addEventListener('click', handleFinish);

    // Other interactions
    sendCodeBtn.addEventListener('click', sendVerificationCode);
    verificationMethod.addEventListener('change', toggleVerificationCodeInput);
    purpose.addEventListener('change', toggleOtherPurposeInput);
    
    // Chat functionality
    sendMessageBtn.addEventListener('click', sendChatMessage);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendChatMessage();
    });
    micBtn.addEventListener('click', toggleSpeechRecognition);

    // Modal
    closeModal.addEventListener('click', closeNotificationModal);
    modalOkBtn.addEventListener('click', closeNotificationModal);
}

// Load Staff Members
async function loadStaffMembers() {
    try {
        const response = await fetch('/api/staff/available');
        if (!response.ok) throw new Error('Failed to load staff members');
        
        staffMembers = await response.json();
        const meetingWithSelect = document.getElementById('meetingWith');
        
        // Clear existing options except the first one
        while (meetingWithSelect.options.length > 1) {
            meetingWithSelect.remove(1);
        }
        
        // Add staff members to select
        staffMembers.forEach(staff => {
            const option = document.createElement('option');
            option.value = staff._id;
            option.textContent = `${staff.name} (${staff.department})`;
            meetingWithSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading staff members:', error);
        // Add some default options for demo purposes
        const meetingWithSelect = document.getElementById('meetingWith');
        const demoStaff = [
            { _id: 'staff1', name: 'Dr. Sharma', department: 'Administration' },
            { _id: 'staff2', name: 'Prof. Patel', department: 'Computer Science' },
            { _id: 'staff3', name: 'Ms. Reddy', department: 'Reception' },
            { _id: 'staff4', name: 'Mr. Kumar', department: 'Security' }
        ];
        
        demoStaff.forEach(staff => {
            const option = document.createElement('option');
            option.value = staff._id;
            option.textContent = `${staff.name} (${staff.department})`;
            meetingWithSelect.appendChild(option);
        });
        
        staffMembers = demoStaff;
    }
}

// Handle Registration Form Submission
async function handleRegistration(e) {
    e.preventDefault();
    
    // Get form data
    const formData = new FormData(registrationForm);
    let purpose = formData.get('purpose');
    
    // If purpose is 'other', use the specified value
    if (purpose === 'other') {
        purpose = formData.get('otherPurpose');
    }
    
    // Create visitor data object
    visitorData = {
        name: formData.get('name'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        purpose: purpose,
        preferredLanguage: formData.get('preferredLanguage')
    };
    
    try {
        // Send registration data to server
        const response = await fetch('/api/visitor/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(visitorData)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Registration failed');
        }
        
        const data = await response.json();
        
        // Update visitor data with server response
        visitorData = data.visitor;
        
        // If returning visitor, show welcome back message
        if (data.isReturning) {
            showNotification('success', 'Welcome Back!', data.message);
            
            // Check if visitor has upcoming appointments
            loadVisitorAppointments(visitorData._id);
        }
        
        // Move to next step
        goToStep(2);
    } catch (error) {
        console.error('Registration error:', error);
        showNotification('error', 'Registration Error', error.message || 'There was an error registering. Please try again.');
        
        // For demo purposes, still proceed to next step
        if (!visitorData._id) {
            visitorData._id = 'demo_visitor_id';
        }
        goToStep(2);
    }
}

// Load Visitor Appointments
async function loadVisitorAppointments(visitorId) {
    try {
        const response = await fetch(`/api/visitor/${visitorId}/appointments`);
        if (!response.ok) throw new Error('Failed to load appointments');
        
        appointments = await response.json();
        const appointmentSelect = document.getElementById('appointmentId');
        
        // Clear existing options except the first one
        while (appointmentSelect.options.length > 1) {
            appointmentSelect.remove(1);
        }
        
        // Add appointments to select
        appointments.forEach(appt => {
            const option = document.createElement('option');
            option.value = appt._id;
            const date = new Date(appt.startTime).toLocaleString();
            const staffName = appt.staffId ? appt.staffId.name : 'Unknown';
            option.textContent = `${date} with ${staffName} - ${appt.purpose}`;
            appointmentSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading appointments:', error);
        // For demo purposes, add some sample appointments
        const appointmentSelect = document.getElementById('appointmentId');
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        
        const demoAppointments = [
            { 
                _id: 'appt1', 
                startTime: today.toISOString(), 
                staffId: { name: 'Dr. Sharma' },
                purpose: 'Initial Consultation'
            },
            { 
                _id: 'appt2', 
                startTime: tomorrow.toISOString(), 
                staffId: { name: 'Prof. Patel' },
                purpose: 'Project Discussion'
            }
        ];
        
        demoAppointments.forEach(appt => {
            const option = document.createElement('option');
            option.value = appt._id;
            const date = new Date(appt.startTime).toLocaleString();
            option.textContent = `${date} with ${appt.staffId.name} - ${appt.purpose}`;
            appointmentSelect.appendChild(option);
        });
        
        appointments = demoAppointments;
    }
}

// Handle Verification Form Submission
async function handleVerification(e) {
    e.preventDefault();
    
    // Get form data
    const formData = new FormData(verificationForm);
    const verificationData = {
        visitorId: visitorData._id,
        verificationMethod: formData.get('verificationMethod'),
        verificationCode: formData.get('verificationCode'),
        idType: formData.get('idType'),
        idNumber: formData.get('idNumber')
    };
    
    try {
        // Send verification data to server
        const response = await fetch('/api/visitor/verify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(verificationData)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Verification failed');
        }
        
        const data = await response.json();
        
        // Update visitor data with verification status
        visitorData.verified = data.verified;
        visitorData.verificationMethod = verificationData.verificationMethod;
        visitorData.idType = verificationData.idType;
        visitorData.idNumber = verificationData.idNumber;
        
        // Show success message
        showNotification('success', 'Verification Successful', 'Your identity has been verified. You can now proceed to check-in.');
        
        // Move to next step
        goToStep(3);
    } catch (error) {
        console.error('Verification error:', error);
        showNotification('error', 'Verification Error', error.message || 'There was an error verifying your identity. Please try again.');
        
        // For demo purposes, still proceed to next step
        visitorData.verified = true;
        visitorData.verificationMethod = verificationData.verificationMethod;
        visitorData.idType = verificationData.idType;
        visitorData.idNumber = verificationData.idNumber;
        goToStep(3);
    }
}

// Handle Check-in Form Submission
async function handleCheckin(e) {
    e.preventDefault();
    
    // Get form data
    const formData = new FormData(checkinForm);
    const checkinData = {
        visitorId: visitorData._id,
        purpose: visitorData.purpose,
        appointmentId: formData.get('appointmentId') || null,
        meetingWith: formData.get('meetingWith') || null,
        badgeNumber: formData.get('badgeNumber') || generateBadgeNumber(),
        itemsCarried: formData.get('itemsCarried') || 'None'
    };
    
    try {
        // Send check-in data to server
        const response = await fetch('/api/visitor/checkin', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(checkinData)
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Check-in failed');
        }
        
        const data = await response.json();
        
        // Update visit log data
        visitLogData = data.visitLog;
        
        // Update confirmation screen
        document.getElementById('visitorGreeting').textContent = data.greeting || `Welcome, ${visitorData.name}!`;
        document.getElementById('confirmName').textContent = visitorData.name;
        document.getElementById('confirmBadge').textContent = checkinData.badgeNumber;
        document.getElementById('confirmTime').textContent = new Date().toLocaleString();
        
        // Get staff name for meeting with
        let meetingWithName = 'Not specified';
        if (checkinData.meetingWith) {
            const staff = staffMembers.find(s => s._id === checkinData.meetingWith);
            if (staff) meetingWithName = `${staff.name} (${staff.department})`;
        }
        document.getElementById('confirmMeeting').textContent = meetingWithName;
        
        // Generate QR code for check-out
        generateQRCode(visitLogData._id || 'demo_visit_id');
        
        // Move to next step
        goToStep(4);
    } catch (error) {
        console.error('Check-in error:', error);
        showNotification('error', 'Check-in Error', error.message || 'There was an error checking in. Please try again.');
        
        // For demo purposes, still proceed to next step with mock data
        visitLogData = {
            _id: 'demo_visit_id',
            checkInTime: new Date().toISOString(),
            badgeNumber: checkinData.badgeNumber
        };
        
        // Update confirmation screen with mock data
        const greeting = visitorData.visitCount > 1 ?
            `Welcome back, ${visitorData.name}! It's great to see you again.` :
            `Welcome, ${visitorData.name}! Thank you for visiting us today.`;
            
        document.getElementById('visitorGreeting').textContent = greeting;
        document.getElementById('confirmName').textContent = visitorData.name;
        document.getElementById('confirmBadge').textContent = checkinData.badgeNumber;
        document.getElementById('confirmTime').textContent = new Date().toLocaleString();
        
        // Get staff name for meeting with
        let meetingWithName = 'Not specified';
        if (checkinData.meetingWith) {
            const staff = staffMembers.find(s => s._id === checkinData.meetingWith);
            if (staff) meetingWithName = `${staff.name} (${staff.department})`;
        }
        document.getElementById('confirmMeeting').textContent = meetingWithName;
        
        // Generate QR code for check-out
        generateQRCode('demo_visit_id');
        
        goToStep(4);
    }
}

// Handle Finish Button Click
function handleFinish() {
    // Reset forms and go back to step 1
    registrationForm.reset();
    verificationForm.reset();
    checkinForm.reset();
    
    // Reset state
    visitorData = {};
    visitLogData = {};
    
    // Go back to step 1
    goToStep(1);
    
    // Show thank you message
    showNotification('success', 'Check-in Complete', 'Thank you for checking in. Please proceed to the reception desk to collect your badge.');
}

// Navigation between steps
function goToStep(step) {
    // Update current step
    currentStep = step;
    
    // Hide all step content
    document.querySelectorAll('.step-content').forEach(el => {
        el.classList.remove('active');
    });
    
    // Show current step content
    document.getElementById(`step${step}`).classList.add('active');
    
    // Update step indicators
    document.querySelectorAll('.step').forEach(el => {
        const stepNumber = parseInt(el.dataset.step);
        el.classList.remove('active', 'completed');
        
        if (stepNumber === currentStep) {
            el.classList.add('active');
        } else if (stepNumber < currentStep) {
            el.classList.add('completed');
        }
    });
}

// Toggle verification code input based on verification method
function toggleVerificationCodeInput() {
    const method = verificationMethod.value;
    
    if (method === 'email' || method === 'phone') {
        verificationCodeGroup.style.display = 'block';
    } else {
        verificationCodeGroup.style.display = 'none';
    }
}

// Toggle other purpose input based on purpose selection
function toggleOtherPurposeInput() {
    if (purpose.value === 'other') {
        otherPurposeGroup.style.display = 'block';
    } else {
        otherPurposeGroup.style.display = 'none';
    }
}

// Send verification code
function sendVerificationCode() {
    const method = verificationMethod.value;
    
    if (!method || (method !== 'email' && method !== 'phone')) {
        showNotification('error', 'Verification Error', 'Please select a valid verification method (email or phone).');
        return;
    }
    
    // In a real application, this would send a request to the server to send a verification code
    // For demo purposes, we'll just show a success message
    showNotification('info', 'Verification Code Sent', `A verification code has been sent to your ${method}. Please check and enter the code.`);
    
    // Disable the button temporarily
    sendCodeBtn.disabled = true;
    sendCodeBtn.textContent = 'Sent';
    
    setTimeout(() => {
        sendCodeBtn.disabled = false;
        sendCodeBtn.textContent = 'Send Code';
    }, 30000); // Re-enable after 30 seconds
}

// Generate a random badge number
function generateBadgeNumber() {
    const prefix = 'V';
    const date = new Date();
    const datePart = `${date.getFullYear()}${(date.getMonth() + 1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}`;
    const randomPart = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    
    return `${prefix}${datePart}-${randomPart}`;
}

// Generate QR code for check-out
function generateQRCode(visitId) {
    const qrCodeContainer = document.getElementById('qrCode');
    qrCodeContainer.innerHTML = '';
    
    // Create QR code data
    const qrData = {
        type: 'visitor_checkout',
        visitId: visitId,
        timestamp: new Date().toISOString()
    };
    
    try {
        // Generate QR code
        if (typeof QRCode !== 'undefined') {
            new QRCode(qrCodeContainer, {
                text: JSON.stringify(qrData),
                width: 128,
                height: 128
            });
        } else {
            // Fallback if QR code library is not available
            qrCodeContainer.innerHTML = '<div class="qr-fallback">Check-out ID: ' + visitId + '</div>';
        }
    } catch (error) {
        console.error('Error generating QR code:', error);
        qrCodeContainer.innerHTML = '<div class="qr-fallback">Check-out ID: ' + visitId + '</div>';
    }
}

// Send chat message
async function sendChatMessage() {
    const message = chatInput.value.trim();
    
    if (!message) return;
    
    // Add user message to chat
    addMessageToChat('user', message);
    
    // Clear input
    chatInput.value = '';
    
    // Update status
    updateStatus('thinking', 'Clara is thinking...');
    
    try {
        // Send message to server
        const response = await fetch('/api/visitor/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                message,
                visitorId: visitorData._id || null,
                language: visitorData.preferredLanguage || 'english'
            })
        });
        
        if (!response.ok) {
            throw new Error('Failed to get response from Clara');
        }
        
        const data = await response.json();
        
        // Add bot response to chat
        addMessageToChat('bot', data.response);
    } catch (error) {
        console.error('Chat error:', error);
        
        // For demo purposes, generate a simple response
        const demoResponses = [
            "I'm Clara, your AI receptionist. How can I help you today?",
            "Thank you for your question. Let me assist you with that.",
            "I can help you with check-in, appointments, and general information about our facilities.",
            "If you need to meet someone specific, I can help you schedule an appointment.",
            "Our office hours are from 9 AM to 5 PM, Monday through Friday.",
            "Please let me know if you need any assistance during your visit."
        ];
        
        const randomResponse = demoResponses[Math.floor(Math.random() * demoResponses.length)];
        addMessageToChat('bot', randomResponse);
    }
    
    // Update status back to ready
    updateStatus('ready', 'Ready');
}

// Add message to chat
function addMessageToChat(sender, message) {
    const messageDiv = document.createElement('div');
    messageDiv.classList.add('message', `${sender}-message`);
    
    messageDiv.innerHTML = `
        <div class="message-content">
            <div class="message-text">${message}</div>
        </div>
    `;
    
    chatMessages.appendChild(messageDiv);
    
    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Toggle speech recognition
function toggleSpeechRecognition() {
    if (!recognition) return;
    
    if (micBtn.classList.contains('active')) {
        // Stop listening
        recognition.stop();
        micBtn.classList.remove('active');
        micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    } else {
        // Start listening
        recognition.start();
        micBtn.classList.add('active');
        micBtn.innerHTML = '<i class="fas fa-microphone-slash"></i>';
    }
}

// Show notification modal
function showNotification(type, title, message) {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    
    // Set icon based on type
    modalIcon.className = 'modal-icon';
    modalIcon.classList.add(type);
    
    switch (type) {
        case 'success':
            modalIcon.innerHTML = '<i class="fas fa-check-circle"></i>';
            break;
        case 'error':
            modalIcon.innerHTML = '<i class="fas fa-exclamation-circle"></i>';
            break;
        case 'warning':
            modalIcon.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
            break;
        case 'info':
        default:
            modalIcon.innerHTML = '<i class="fas fa-info-circle"></i>';
            break;
    }
    
    // Show modal
    notificationModal.classList.add('active');
}

// Close notification modal
function closeNotificationModal() {
    notificationModal.classList.remove('active');
}

// Update status indicator
function updateStatus(status, text) {
    statusText.textContent = text;
    
    // Update status dot
    statusDot.className = 'status-dot';
    statusDot.classList.add(status);
    
    switch (status) {
        case 'ready':
            statusDot.style.backgroundColor = 'var(--success-color)';
            break;
        case 'thinking':
            statusDot.style.backgroundColor = 'var(--warning-color)';
            break;
        case 'error':
            statusDot.style.backgroundColor = 'var(--danger-color)';
            break;
        default:
            statusDot.style.backgroundColor = 'var(--gray-500)';
            break;
    }
}