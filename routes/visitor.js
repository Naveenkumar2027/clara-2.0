const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { check, validationResult } = require('express-validator');

// Import models
const Visitor = require('../models/Visitor');
const Appointment = require('../models/Appointment');
const VisitLog = require('../models/VisitLog');
const User = require('../models/User');

// Import middleware
const authenticateToken = require('../middleware/auth');

// Import services
const { queryGemini } = require('../geminiApi');

// @route   POST /api/visitor/register
// @desc    Register a new visitor
// @access  Public
router.post('/register', [
  check('name', 'Name is required').not().isEmpty(),
  check('email', 'Please include a valid email').isEmail(),
  check('phone', 'Please include a valid phone number').not().isEmpty(),
  check('purpose', 'Purpose is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { name, email, phone, purpose, preferredLanguage, idType, idNumber, photo } = req.body;

  try {
    // Check if visitor already exists
    let visitor = await Visitor.findOne({ email });

    if (visitor) {
      // Update existing visitor
      visitor.lastVisit = Date.now();
      visitor.visitCount += 1;
      visitor.purpose = purpose;
      
      if (preferredLanguage) visitor.preferredLanguage = preferredLanguage;
      if (idType) visitor.idType = idType;
      if (idNumber) visitor.idNumber = idNumber;
      if (photo) visitor.photo = photo;
      
      await visitor.save();
      
      return res.json({
        visitor,
        isReturning: true,
        message: `Welcome back, ${visitor.name}! This is your visit #${visitor.visitCount}.`
      });
    }

    // Create new visitor
    visitor = new Visitor({
      name,
      email,
      phone,
      purpose,
      preferredLanguage: preferredLanguage || 'english',
      idType: idType || 'none',
      idNumber,
      photo,
      status: 'waiting'
    });

    await visitor.save();

    res.json({
      visitor,
      isReturning: false,
      message: `Welcome, ${visitor.name}! Thank you for registering.`
    });
  } catch (err) {
    console.error('Error in visitor registration:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/visitor/verify
// @desc    Verify a visitor's identity
// @access  Public
router.post('/verify', [
  check('visitorId', 'Visitor ID is required').not().isEmpty(),
  check('verificationMethod', 'Verification method is required').isIn(['email', 'phone', 'id'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { visitorId, verificationMethod, verificationCode } = req.body;

  try {
    const visitor = await Visitor.findById(visitorId);
    
    if (!visitor) {
      return res.status(404).json({ msg: 'Visitor not found' });
    }

    // In a real application, you would verify the code against what was sent
    // For demo purposes, we'll just mark as verified
    visitor.verified = true;
    visitor.verificationMethod = verificationMethod;
    await visitor.save();

    res.json({
      verified: true,
      visitor,
      message: 'Verification successful'
    });
  } catch (err) {
    console.error('Error in visitor verification:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/visitor/checkin
// @desc    Check in a visitor
// @access  Public
router.post('/checkin', [
  check('visitorId', 'Visitor ID is required').not().isEmpty(),
  check('purpose', 'Purpose is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { visitorId, purpose, appointmentId, meetingWith, badgeNumber, temperature, itemsCarried } = req.body;

  try {
    const visitor = await Visitor.findById(visitorId);
    
    if (!visitor) {
      return res.status(404).json({ msg: 'Visitor not found' });
    }

    // Update visitor status
    visitor.status = 'checked_in';
    await visitor.save();

    // Create visit log
    const visitLog = new VisitLog({
      visitorId,
      appointmentId,
      purpose,
      meetingWith,
      badgeNumber,
      temperature,
      itemsCarried,
      status: 'active'
    });

    await visitLog.save();

    // If there's an appointment, update its status
    if (appointmentId) {
      const appointment = await Appointment.findById(appointmentId);
      if (appointment) {
        appointment.status = 'confirmed';
        await appointment.save();
      }
    }

    // Generate personalized greeting based on visitor data
    let greeting = '';
    
    if (visitor.visitCount > 1) {
      // Returning visitor
      greeting = `Welcome back, ${visitor.name}! It's great to see you again. This is your visit #${visitor.visitCount}.`;
    } else {
      // First-time visitor
      greeting = `Welcome, ${visitor.name}! Thank you for visiting us today. We're glad to have you here.`;
    }

    // Add language-specific greeting if preferred language is set
    if (visitor.preferredLanguage && visitor.preferredLanguage !== 'english') {
      // In a real app, you would use a translation service or predefined translations
      // For demo, we'll use some common greetings
      const languageGreetings = {
        hindi: 'नमस्ते',
        spanish: '¡Hola!',
        french: 'Bonjour!',
        german: 'Guten Tag!',
        chinese: '你好!',
        japanese: 'こんにちは!',
        kannada: 'ನಮಸ್ಕಾರ',
        tamil: 'வணக்கம்',
        telugu: 'నమస్కారం'
      };
      
      if (languageGreetings[visitor.preferredLanguage]) {
        greeting = `${languageGreetings[visitor.preferredLanguage]} ${greeting}`;
      }
    }

    res.json({
      success: true,
      visitor,
      visitLog,
      greeting,
      message: 'Check-in successful'
    });
  } catch (err) {
    console.error('Error in visitor check-in:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/visitor/checkout
// @desc    Check out a visitor
// @access  Public
router.post('/checkout', [
  check('visitLogId', 'Visit log ID is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { visitLogId, feedback } = req.body;

  try {
    const visitLog = await VisitLog.findById(visitLogId);
    
    if (!visitLog) {
      return res.status(404).json({ msg: 'Visit log not found' });
    }

    // Check out the visitor
    visitLog.checkOutTime = Date.now();
    visitLog.status = 'completed';
    await visitLog.save();

    // Update visitor status
    const visitor = await Visitor.findById(visitLog.visitorId);
    if (visitor) {
      visitor.status = 'checked_out';
      await visitor.save();
    }

    // If there was an appointment, mark it as completed
    if (visitLog.appointmentId) {
      const appointment = await Appointment.findById(visitLog.appointmentId);
      if (appointment) {
        appointment.status = 'completed';
        
        // Save feedback if provided
        if (feedback) {
          appointment.feedbackProvided = true;
          appointment.feedback = feedback;
        }
        
        await appointment.save();
      }
    }

    res.json({
      success: true,
      visitLog,
      message: 'Check-out successful',
      duration: visitLog.duration ? `${visitLog.duration} minutes` : 'Unknown'
    });
  } catch (err) {
    console.error('Error in visitor check-out:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/visitor/appointment
// @desc    Schedule an appointment
// @access  Public
router.post('/appointment', [
  check('visitorId', 'Visitor ID is required').not().isEmpty(),
  check('staffId', 'Staff ID is required').not().isEmpty(),
  check('purpose', 'Purpose is required').not().isEmpty(),
  check('date', 'Date is required').isISO8601(),
  check('startTime', 'Start time is required').isISO8601(),
  check('endTime', 'End time is required').isISO8601(),
  check('duration', 'Duration is required').isNumeric()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { 
    visitorId, 
    staffId, 
    purpose, 
    description, 
    date, 
    startTime, 
    endTime, 
    duration, 
    location 
  } = req.body;

  try {
    // Verify visitor exists
    const visitor = await Visitor.findById(visitorId);
    if (!visitor) {
      return res.status(404).json({ msg: 'Visitor not found' });
    }

    // Verify staff exists
    const staff = await User.findById(staffId);
    if (!staff || staff.role !== 'staff') {
      return res.status(404).json({ msg: 'Staff member not found' });
    }

    // Create appointment
    const appointment = new Appointment({
      visitorId,
      staffId,
      purpose,
      description,
      date: new Date(date),
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      duration,
      location: location || 'Main Office',
      status: 'scheduled'
    });

    await appointment.save();

    // Add appointment to visitor's appointments array
    visitor.appointments.push(appointment._id);
    await visitor.save();

    res.json({
      success: true,
      appointment,
      message: 'Appointment scheduled successfully'
    });
  } catch (err) {
    console.error('Error in scheduling appointment:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET /api/visitor/:id
// @desc    Get visitor by ID
// @access  Private
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const visitor = await Visitor.findById(req.params.id);
    
    if (!visitor) {
      return res.status(404).json({ msg: 'Visitor not found' });
    }

    res.json(visitor);
  } catch (err) {
    console.error('Error fetching visitor:', err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ msg: 'Visitor not found' });
    }
    res.status(500).send('Server error');
  }
});

// @route   GET /api/visitor/:id/visits
// @desc    Get all visits for a visitor
// @access  Private
router.get('/:id/visits', authenticateToken, async (req, res) => {
  try {
    const visits = await VisitLog.find({ visitorId: req.params.id })
      .sort({ checkInTime: -1 })
      .populate('meetingWith', 'name department');
    
    res.json(visits);
  } catch (err) {
    console.error('Error fetching visitor visits:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET /api/visitor/:id/appointments
// @desc    Get all appointments for a visitor
// @access  Private
router.get('/:id/appointments', authenticateToken, async (req, res) => {
  try {
    const appointments = await Appointment.find({ visitorId: req.params.id })
      .sort({ startTime: -1 })
      .populate('staffId', 'name department');
    
    res.json(appointments);
  } catch (err) {
    console.error('Error fetching visitor appointments:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET /api/visitor/search
// @desc    Search for visitors
// @access  Private
router.get('/search', authenticateToken, async (req, res) => {
  const { name, email, phone, status } = req.query;
  
  // Build query object
  const queryObj = {};
  if (name) queryObj.name = { $regex: name, $options: 'i' };
  if (email) queryObj.email = { $regex: email, $options: 'i' };
  if (phone) queryObj.phone = { $regex: phone, $options: 'i' };
  if (status) queryObj.status = status;

  try {
    const visitors = await Visitor.find(queryObj).sort({ lastVisit: -1 });
    res.json(visitors);
  } catch (err) {
    console.error('Error searching visitors:', err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/visitor/chat
// @desc    Chat with AI about visitor-related queries
// @access  Public
router.post('/chat', async (req, res) => {
  const { message, visitorId, language } = req.body;

  if (!message) {
    return res.status(400).json({ msg: 'Message is required' });
  }

  try {
    let visitorContext = '';
    let preferredLanguage = language || 'english';

    // If visitor ID is provided, get visitor info for context
    if (visitorId) {
      const visitor = await Visitor.findById(visitorId);
      if (visitor) {
        preferredLanguage = visitor.preferredLanguage || preferredLanguage;
        visitorContext = `\nVisitor Name: ${visitor.name}\nVisit Count: ${visitor.visitCount}\nLast Visit: ${visitor.lastVisit}\nPreferred Language: ${visitor.preferredLanguage}`;
        
        // Get upcoming appointments
        const appointments = await Appointment.find({
          visitorId: visitor._id,
          startTime: { $gte: new Date() }
        }).sort({ startTime: 1 }).limit(1).populate('staffId', 'name department');
        
        if (appointments.length > 0) {
          const appt = appointments[0];
          visitorContext += `\nUpcoming Appointment: ${new Date(appt.startTime).toLocaleString()} with ${appt.staffId ? appt.staffId.name : 'Unknown'}`;
        }
      }
    }

    // Prepare prompt for AI
    const prompt = `You are Clara, an AI receptionist. Respond to the following visitor query in a warm, professional manner. ${visitorContext ? 'Here is some context about the visitor:' + visitorContext : ''}\n\nVisitor Query: ${message}\n\nRespond in ${preferredLanguage} language.`;

    // Query Gemini AI
    const aiResponse = await queryGemini(prompt);

    res.json({
      response: aiResponse,
      language: preferredLanguage
    });
  } catch (err) {
    console.error('Error in visitor chat:', err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;