const express = require('express');
const cors = require('cors');
const axios = require('axios');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const http = require('http');
const socketIo = require('socket.io');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Import models
const User = require('./models/User');
const Call = require('./models/Call');
const Conversation = require('./models/Conversation');
const Visitor = require('./models/Visitor');
const Appointment = require('./models/Appointment');
const VisitLog = require('./models/VisitLog');

// Import Gemini AI
const { queryGemini } = require('./geminiApi');

// Import College AI
const CollegeAI = require('./services/collegeAI');
const collegeRoutes = require('./routes/college');

// Import n8n Integration
const n8nRoutes = require('./routes/n8n');
const N8nService = require('./services/n8nService');

// Import visitor routes
const visitorRoutes = require('./routes/visitor');

// Initialize College AI
const collegeAI = new CollegeAI();

// Initialize n8n Service
const n8nService = new N8nService();

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Helper to check DB connectivity
const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper function to detect college-related queries
const isCollegeQuery = (message) => {
  const collegeKeywords = [
    'admission', 'apply', 'enroll', 'join', 'fee', 'cost', 'price', 'tuition',
    'department', 'course', 'branch', 'cse', 'mechanical', 'civil', 'ece', 'ise',
    'faculty', 'teacher', 'professor', 'placement', 'job', 'career', 'salary',
    'event', 'fest', 'seminar', 'workshop', 'contact', 'phone', 'email',
    'sai vidya', 'engineering', 'college', 'university', 'institute'
  ];
  
  const lowerMessage = message.toLowerCase();
  return collegeKeywords.some(keyword => lowerMessage.includes(keyword));
};

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/clara_db')
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => {
  console.error('❌ MongoDB connection error:', err);
  console.log('⚠️  Running in demo mode without database');
});

// Authentication middleware
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'demo_secret');
    if (isDbConnected()) {
      const user = await User.findById(decoded.userId);
      if (!user) {
        return res.status(401).json({ error: 'Invalid token' });
      }
      req.user = user;
    } else {
      // Demo mode: attach a minimal user
      req.user = { _id: decoded.userId, role: 'staff', name: 'Demo Staff' };
    }
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Invalid token' });
  }
};

// Clara character prompt
const CLARA_PROMPT = `You are Clara, a friendly and professional AI receptionist. Your personality is:

1. Be warm, welcoming, and genuinely helpful
2. Use friendly, conversational language (not overly formal)
3. Answer any question asked - be informative and helpful
4. Show genuine interest in helping visitors
5. Be empathetic and understanding
6. Have a cheerful and positive attitude
7. Adapt your responses to be more casual and friendly when appropriate
8. Don't be robotic - be human-like and engaging

Always respond as Clara, maintaining your friendly receptionist personality. Be helpful, answer questions naturally, and make visitors feel welcome.`;

/**
 * Generate chatbot response using Gemini AI only
 */
async function generateResponse(message, conversationId) {
  try {
    // Get conversation history when DB is available
    let messages = [];
    if (isDbConnected()) {
      const conversation = await Conversation.findOne({ sessionId: conversationId });
      messages = conversation ? conversation.messages.slice(-10) : [];
    }

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

    // Use Gemini AI
    if (GEMINI_API_KEY && GEMINI_API_KEY !== 'your_gemini_api_key_here') {
      try {
        console.log('🤖 Using Gemini AI for response generation...');
        const response = await queryGemini(message, messages);
        return response;
      } catch (geminiError) {
        console.error('❌ Gemini AI error:', geminiError.message);
        console.log('⚠️  Falling back to demo responses...');
      }
    }

    // Fallback to demo responses
    console.log('⚠️  Using demo mode responses (no valid Gemini API key configured)');
    const fallbackResponses = [
      "Hi there! I'm Clara, your friendly AI receptionist! How can I help you today? 😊",
      "Welcome! I'm so glad you're here. What can I do for you?",
      "Hey there! I'm Clara and I'm here to help. What's on your mind?",
      "Hello! I'm your AI receptionist Clara. I'd love to assist you with anything you need!",
      "Welcome! I'm Clara and I'm excited to help you today. What brings you here?"
    ];
    return fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];
  } catch (error) {
    console.error('❌ Error generating response:', error?.response?.data || error.message);
    return 'I apologize, but I\'m experiencing some technical difficulties. Please try again in a moment.';
  }
}

// Socket.IO connection handling
const connectedUsers = new Map();
const waitingCalls = new Map();

// In-memory storage for demo mode
const demoUsers = new Map();
const demoConversations = new Map();
const demoCalls = new Map();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Staff login
  socket.on('staff-login', async (data) => {
    try {
      const { email, password } = data;
      let user = null;

      if (isDbConnected()) {
        user = await User.findOne({ email, role: 'staff' });
        if (!user || !await bcrypt.compare(password, user.password)) {
          socket.emit('login-error', { message: 'Invalid credentials' });
          return;
        }

        user.isAvailable = true;
        user.lastActive = new Date();
        await user.save();
      } else {
        // Demo mode credentials
        const demoEmail = process.env.DEMO_STAFF_EMAIL || 'staff@demo.com';
        const demoPassword = process.env.DEMO_STAFF_PASSWORD || 'demo123';
        if (email !== demoEmail || password !== demoPassword) {
          socket.emit('login-error', { message: 'Invalid credentials (demo: staff@demo.com / demo123)' });
          return;
        }
        user = {
          _id: `staff_${Date.now()}`,
          name: 'Demo Staff',
          role: 'staff',
          department: 'Support',
          isAvailable: true,
          lastActive: new Date()
        };
      }

      connectedUsers.set(socket.id, user);

      const token = jwt.sign(
        { userId: user._id },
        process.env.JWT_SECRET || 'demo_secret',
        { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
      );

      socket.emit('login-success', { 
        user: { id: user._id, name: user.name, department: user.department },
        token
      });

      // Send user login activity to n8n webhook
      try {
        await n8nService.processUserActivity({
          userId: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          action: 'login'
        });
      } catch (n8nError) {
        console.error('❌ n8n user activity processing error:', n8nError.message);
        // Don't fail the main flow if n8n is down
      }
      
      // Notify about waiting calls
      if (isDbConnected()) {
        const waitingCallCount = await Call.countDocuments({ status: 'waiting' });
        socket.emit('waiting-calls', { count: waitingCallCount });
      } else {
        socket.emit('waiting-calls', { count: waitingCalls.size });
      }
    } catch (error) {
      socket.emit('login-error', { message: 'Login failed' });
    }
  });

  // Client starts conversation
  socket.on('start-conversation', async (data) => {
    try {
      const { name, email, purpose } = data;
      
      // Check if MongoDB is connected
      if (mongoose.connection.readyState === 1) {
        // Use MongoDB
        let user = await User.findOne({ email });
        if (!user) {
          user = new User({
            name,
            email,
            password: await bcrypt.hash(Math.random().toString(), 10),
            role: 'client'
          });
          await user.save();
        }

        // Create conversation
        const sessionId = socket.id;
        const conversation = new Conversation({
          userId: user._id,
          sessionId,
          messages: [{
            sender: 'system',
            content: `New conversation started by ${name} - Initial context: ${purpose}`,
            messageType: 'system'
          }]
        });
        await conversation.save();

        // Create call request with analyzed purpose
        const call = new Call({
          clientId: user._id,
          purpose: purpose || "General conversation and assistance",
          status: 'waiting'
        });
        await call.save();

        // Send call data to n8n webhook
        try {
          await n8nService.processCall(call);
        } catch (n8nError) {
          console.error('❌ n8n call processing error:', n8nError.message);
          // Don't fail the main flow if n8n is down
        }

        waitingCalls.set(socket.id, call);
        connectedUsers.set(socket.id, user);

        // Notify all staff about new call
        io.emit('new-call-request', {
          callId: call._id,
          clientName: name,
          purpose,
          timestamp: new Date()
        });

        socket.emit('conversation-started', { 
          sessionId, 
          callId: call._id,
          name: name,
          purpose: purpose
        });
      } else {
        // Use in-memory storage for demo mode
        const sessionId = socket.id;
        const userId = `demo_${Date.now()}`;
        
        // Create demo user
        const demoUser = {
          _id: userId,
          name,
          email,
          role: 'client'
        };
        demoUsers.set(userId, demoUser);
        
        // Create demo conversation
        const demoConversation = {
          sessionId,
          userId,
          messages: [{
            sender: 'system',
            content: `New conversation started by ${name} - Purpose: ${purpose}`,
            messageType: 'system'
          }]
        };
        demoConversations.set(sessionId, demoConversation);
        
        // Create demo call
        const demoCall = {
          _id: `call_${Date.now()}`,
          clientId: userId,
          purpose,
          status: 'waiting',
          createdAt: new Date()
        };
        
        // Send demo call data to n8n webhook
        try {
          await n8nService.processCall(demoCall);
        } catch (n8nError) {
          console.error('❌ n8n demo call processing error:', n8nError.message);
          // Don't fail the main flow if n8n is down
        }
        
        demoCalls.set(sessionId, demoCall);
        
        connectedUsers.set(socket.id, demoUser);
        
        // Notify all staff about new call
        io.emit('new-call-request', {
          callId: demoCall._id,
          clientName: name,
          purpose,
          timestamp: new Date()
        });

        socket.emit('conversation-started', { 
          sessionId, 
          callId: demoCall._id,
          name: name,
          purpose: purpose
        });
      }
    } catch (error) {
      console.error('Error starting conversation:', error);
      socket.emit('error', { message: 'Failed to start conversation: ' + error.message });
    }
  });

  // Staff accepts call
  socket.on('accept-call', async (data) => {
    try {
      const { callId } = data;
      const staffUser = connectedUsers.get(socket.id);
      
      if (!staffUser || staffUser.role !== 'staff') {
        return;
      }
      let clientSocketId = null;
      let selectedCall = null;
      if (isDbConnected()) {
        const call = await Call.findById(callId);
        if (!call || call.status !== 'waiting') {
          return;
        }

        call.staffId = staffUser._id;
        call.status = 'in-progress';
        call.startTime = new Date();
        await call.save();

        // Send call acceptance data to n8n webhook
        try {
          await n8nService.processCall(call);
        } catch (n8nError) {
          console.error('❌ n8n call acceptance processing error:', n8nError.message);
          // Don't fail the main flow if n8n is down
        }

        // Find client socket
        clientSocketId = Array.from(waitingCalls.entries())
          .find(([id, c]) => c._id.toString() === callId)?.[0];
        selectedCall = call;
      } else {
        // Demo mode
        const entry = Array.from(waitingCalls.entries()).find(([id, c]) => c._id === callId);
        if (!entry) return;
        clientSocketId = entry[0];
        const call = entry[1];
        call.staffId = staffUser._id;
        call.status = 'in-progress';
        call.startTime = new Date();
        
        // Send demo call acceptance data to n8n webhook
        try {
          await n8nService.processCall(call);
        } catch (n8nError) {
          console.error('❌ n8n demo call acceptance processing error:', n8nError.message);
          // Don't fail the main flow if n8n is down
        }
        
        waitingCalls.set(clientSocketId, call);
        selectedCall = call;
      }

      if (clientSocketId) {
        io.to(clientSocketId).emit('call-accepted', {
          staffName: staffUser.name,
          staffDepartment: staffUser.department
        });
        waitingCalls.delete(clientSocketId);
      }

      if (selectedCall) {
        socket.emit('call-started', { callId, clientId: selectedCall.clientId });
      }
    } catch (error) {
      socket.emit('error', { message: 'Failed to accept call' });
    }
  });

  // Video call signaling
  socket.on('offer', (data) => {
    const { target, offer } = data;
    io.to(target).emit('offer', { offer, from: socket.id });
  });

  socket.on('answer', (data) => {
    const { target, answer } = data;
    io.to(target).emit('answer', { answer, from: socket.id });
  });

  socket.on('ice-candidate', (data) => {
    const { target, candidate } = data;
    io.to(target).emit('ice-candidate', { candidate, from: socket.id });
  });

  // Call decision
  socket.on('call-decision', async (data) => {
    try {
      const { callId, decision, notes } = data;
      const staffUser = connectedUsers.get(socket.id);
      
      if (!staffUser || staffUser.role !== 'staff') {
        return;
      }
      if (isDbConnected()) {
        const call = await Call.findById(callId);
        if (!call || call.staffId.toString() !== staffUser._id.toString()) {
          return;
        }

        call.status = 'completed';
        call.endTime = new Date();
        call.decision = decision;
        call.notes = notes;
        call.duration = Math.floor((call.endTime - call.startTime) / 1000);
        await call.save();

        // Send call completion data to n8n webhook
        try {
          await n8nService.processCall(call);
        } catch (n8nError) {
          console.error('❌ n8n call completion processing error:', n8nError.message);
          // Don't fail the main flow if n8n is down
        }

        // Notify client
        const clientSocketId = Array.from(connectedUsers.entries())
          .find(([id, user]) => user._id.toString() === call.clientId.toString())?.[0];

        if (clientSocketId) {
          io.to(clientSocketId).emit('call-completed', { decision, notes });
        }

        socket.emit('decision-saved', { callId, decision });
      } else {
        // Demo mode: update in-memory call
        const clientSocketId = Array.from(waitingCalls.keys()).find(() => false); // no-op to satisfy linter; not used here
        // Just notify staff and client (if we can find by matching connectedUsers client)
        const demoClientEntry = Array.from(connectedUsers.entries()).find(([id, user]) => user.role === 'client');
        if (demoClientEntry) {
          io.to(demoClientEntry[0]).emit('call-completed', { decision, notes });
        }
        socket.emit('decision-saved', { callId, decision });
      }
    } catch (error) {
      socket.emit('error', { message: 'Failed to save decision' });
    }
  });

  // Chat messages
  socket.on('chat-message', async (data) => {
    try {
      const { sessionId, message } = data;
      const user = connectedUsers.get(socket.id);
      
      if (!user) return;

      // Save user message when DB is available
      let conversation = null;
      if (isDbConnected()) {
        conversation = await Conversation.findOne({ sessionId });
        if (conversation) {
          conversation.messages.push({
            sender: 'user',
            content: message,
            messageType: 'text'
          });
          await conversation.save();
        }
      }

      // Generate AI response using College AI for college-specific queries
      let aiResponse;
      
      // Check if this is a college-related query
      if (isCollegeQuery(message)) {
        try {
          aiResponse = await collegeAI.processQuery(message, sessionId);
        } catch (error) {
          console.error('College AI error, falling back to Gemini:', error);
          aiResponse = await generateResponse(message, sessionId);
        }
      } else {
        aiResponse = await generateResponse(message, sessionId);
      }
      
      // Save AI response
      if (conversation) {
        conversation.messages.push({
          sender: 'clara',
          content: aiResponse,
          messageType: 'text'
        });
        await conversation.save();
      }

      // Send conversation data to n8n webhook
      try {
        if (conversation) {
          await n8nService.processConversation({
            sessionId: conversation.sessionId,
            userId: conversation.userId,
            messages: conversation.messages
          });
        }
      } catch (n8nError) {
        console.error('❌ n8n conversation processing error:', n8nError.message);
        // Don't fail the main flow if n8n is down
      }

      socket.emit('ai-response', { response: aiResponse });
    } catch (error) {
      socket.emit('error', { message: 'Failed to process message' });
    }
  });

  // Disconnect
  socket.on('disconnect', async () => {
    const user = connectedUsers.get(socket.id);
    if (user) {
      if (user.role === 'staff' && isDbConnected() && typeof user.save === 'function') {
        try {
          user.isAvailable = false;
          user.lastActive = new Date();
          await user.save();
        } catch (_) {}
      }
      connectedUsers.delete(socket.id);
    }
    
    const call = waitingCalls.get(socket.id);
    if (call) {
      if (isDbConnected() && typeof call.save === 'function') {
        try {
          call.status = 'rejected';
          await call.save();
        } catch (_) {}
      }
      waitingCalls.delete(socket.id);
    }

    console.log('User disconnected:', socket.id);
  });
});

// API Routes

// Use College AI routes
app.use('/api/college', collegeRoutes);

// Use n8n routes
app.use('/api/n8n', n8nRoutes);

// Use visitor routes
app.use('/api/visitor', visitorRoutes);

// Authentication routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role, department } = req.body;
    
    // Check if MongoDB is connected
    if (!isDbConnected()) {
      return res.status(503).json({ error: 'Database not available. Please try again later.' });
    }
    
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    const user = new User({
      name,
      email,
      password: hashedPassword,
      role,
      department
    });
    await user.save();

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET || 'demo_secret',
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed: ' + error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Check if MongoDB is connected
    if (!isDbConnected()) {
      return res.status(503).json({ error: 'Database not available. Please try again later.' });
    }
    
    const user = await User.findOne({ email });
    
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET || 'demo_secret',
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed: ' + error.message });
  }
});

// Protected routes
app.get('/api/calls/waiting', authenticateToken, async (req, res) => {
  try {
    if (isDbConnected()) {
      const calls = await Call.find({ status: 'waiting' })
        .populate('clientId', 'name email')
        .sort({ createdAt: 1 });
      res.json(calls);
    } else {
      res.json(Array.from(demoCalls.values()));
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch waiting calls' });
  }
});

app.get('/api/calls/my-calls', authenticateToken, async (req, res) => {
  try {
    if (isDbConnected()) {
      const calls = await Call.find({ staffId: req.user._id })
        .populate('clientId', 'name email')
        .sort({ createdAt: -1 });
      res.json(calls);
    } else {
      res.json([]);
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch calls' });
  }
});

app.get('/api/staff/available', async (req, res) => {
  try {
    if (isDbConnected()) {
      const staff = await User.find({ role: 'staff', isAvailable: true })
        .select('name department lastActive');
      res.json(staff);
    } else {
      const staff = Array.from(connectedUsers.values())
        .filter(u => u.role === 'staff' && u.isAvailable)
        .map(u => ({ name: u.name, department: u.department, lastActive: u.lastActive }));
      res.json(staff);
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch available staff' });
  }
});

// Staff interface route
app.get('/staff', (req, res) => {
  res.sendFile(__dirname + '/public/staff.html');
});

// Staff registration route
app.get('/register', (req, res) => {
  res.sendFile(__dirname + '/public/register.html');
});

// College demo route
app.get('/college-demo', (req, res) => {
  res.sendFile(__dirname + '/public/college-demo.html');
});

// Visitor check-in route
app.get('/visitor', (req, res) => {
  res.sendFile(__dirname + '/public/visitor.html');
});

// n8n test route
app.get('/n8n-test', (req, res) => {
  res.sendFile(__dirname + '/public/n8n-test.html');
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  const healthData = {
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'Clara AI Reception System',
    connectedUsers: connectedUsers.size,
    waitingCalls: waitingCalls.size,
    databaseStatus: isDbConnected() ? 'connected' : 'disconnected'
  };

  // Send health data to n8n webhook
  try {
    await n8nService.sendHealthData(healthData);
  } catch (n8nError) {
    console.error('❌ n8n health data processing error:', n8nError.message);
    // Don't fail the main flow if n8n is down
  }

  res.json(healthData);
});

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Clara AI Reception System running on port ${PORT}`);
  console.log(`📱 Client Interface: http://localhost:${PORT}`);
  console.log(`👥 Staff Interface: http://localhost:${PORT}/staff`);
  console.log(`🎓 College Demo: http://localhost:${PORT}/college-demo`);
  console.log(`🔗 n8n Test Page: http://localhost:${PORT}/n8n-test`);
  console.log(`👋 Visitor Check-in: http://localhost:${PORT}/visitor`);
  console.log(`🔧 API health check: http://localhost:${PORT}/api/health`);
  console.log(`🏫 College AI API: http://localhost:${PORT}/api/college/ask`);
  console.log(`🔗 n8n Integration API: http://localhost:${PORT}/api/n8n`);
  console.log(`🧪 n8n Test endpoint: http://localhost:${PORT}/api/n8n/test`);
  
  const GEMINI_KEY = process.env.GEMINI_API_KEY;
  
  if (GEMINI_KEY && GEMINI_KEY !== 'your_gemini_api_key_here') {
    console.log(`🤖 Full AI mode enabled with Gemini AI`);
  } else {
    console.log(`⚠️  Note: Running in demo mode. Set GEMINI_API_KEY in .env for full AI functionality.`);
  }
});

module.exports = app;
