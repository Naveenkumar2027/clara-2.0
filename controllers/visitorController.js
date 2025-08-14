const Visitor = require('../models/Visitor');
const Appointment = require('../models/Appointment');
const VisitLog = require('../models/VisitLog');
const User = require('../models/User');
const visitorService = require('../services/visitorService');
const mongoose = require('mongoose');

// Helper to check DB connectivity
const isDbConnected = () => mongoose.connection.readyState === 1;

// Demo data for when DB is not connected
const demoVisitors = new Map();
const demoAppointments = new Map();
const demoVisitLogs = new Map();

/**
 * Register a new visitor or update existing visitor
 */
exports.registerVisitor = async (req, res) => {
    try {
        const { name, email, phone, purpose, preferredLanguage } = req.body;
        
        // Validate required fields
        if (!name || !email || !phone) {
            return res.status(400).json({ success: false, message: 'Name, email, and phone are required' });
        }
        
        let visitor;
        let isReturning = false;
        
        if (isDbConnected()) {
            // Check if visitor already exists
            visitor = await visitorService.findVisitor(email, phone);
            
            if (visitor) {
                // Update existing visitor
                isReturning = true;
                visitor.name = name;
                visitor.email = email;
                visitor.phone = phone;
                visitor.purpose = purpose || visitor.purpose;
                visitor.preferredLanguage = preferredLanguage || visitor.preferredLanguage;
                visitor.visitCount = (visitor.visitCount || 0) + 1;
                visitor.lastVisit = new Date();
                
                await visitor.save();
            } else {
                // Create new visitor
                visitor = new Visitor({
                    name,
                    email,
                    phone,
                    purpose,
                    preferredLanguage: preferredLanguage || 'english',
                    visitCount: 1,
                    lastVisit: new Date(),
                    status: 'active'
                });
                
                await visitor.save();
            }
        } else {
            // Demo mode - create in-memory visitor
            const visitorId = `demo_${Date.now()}`;
            
            // Check if visitor already exists in demo data
            for (const [id, v] of demoVisitors.entries()) {
                if (v.email === email || v.phone === phone) {
                    visitor = v;
                    visitor.name = name;
                    visitor.email = email;
                    visitor.phone = phone;
                    visitor.purpose = purpose || visitor.purpose;
                    visitor.preferredLanguage = preferredLanguage || visitor.preferredLanguage;
                    visitor.visitCount = (visitor.visitCount || 0) + 1;
                    visitor.lastVisit = new Date();
                    isReturning = true;
                    break;
                }
            }
            
            if (!visitor) {
                visitor = {
                    _id: visitorId,
                    name,
                    email,
                    phone,
                    purpose,
                    preferredLanguage: preferredLanguage || 'english',
                    visitCount: 1,
                    lastVisit: new Date(),
                    status: 'active'
                };
                
                demoVisitors.set(visitorId, visitor);
            }
        }
        
        // Generate personalized greeting
        const greeting = visitorService.generateGreeting(visitor);
        
        return res.status(200).json({
            success: true,
            visitor,
            isReturning,
            message: greeting
        });
    } catch (error) {
        console.error('❌ Error registering visitor:', error);
        return res.status(500).json({ success: false, message: 'Failed to register visitor' });
    }
};

/**
 * Verify visitor identity
 */
exports.verifyVisitor = async (req, res) => {
    try {
        const { visitorId, verificationMethod, verificationCode, idType, idNumber } = req.body;
        
        // Validate required fields
        if (!visitorId || !verificationMethod) {
            return res.status(400).json({ success: false, message: 'Visitor ID and verification method are required' });
        }
        
        let visitor;
        
        if (isDbConnected()) {
            visitor = await Visitor.findById(visitorId);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            // Update verification information
            visitor.verified = true;
            visitor.verificationMethod = verificationMethod;
            
            if (idType && idNumber) {
                visitor.idType = idType;
                visitor.idNumber = idNumber;
            }
            
            await visitor.save();
        } else {
            // Demo mode - update in-memory visitor
            visitor = demoVisitors.get(visitorId);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            visitor.verified = true;
            visitor.verificationMethod = verificationMethod;
            
            if (idType && idNumber) {
                visitor.idType = idType;
                visitor.idNumber = idNumber;
            }
            
            demoVisitors.set(visitorId, visitor);
        }
        
        return res.status(200).json({
            success: true,
            verified: true,
            message: 'Visitor identity verified successfully'
        });
    } catch (error) {
        console.error('❌ Error verifying visitor:', error);
        return res.status(500).json({ success: false, message: 'Failed to verify visitor identity' });
    }
};

/**
 * Check-in visitor
 */
exports.checkInVisitor = async (req, res) => {
    try {
        const { visitorId, appointmentId, meetingWith, badgeNumber, itemsCarried } = req.body;
        
        // Validate required fields
        if (!visitorId) {
            return res.status(400).json({ success: false, message: 'Visitor ID is required' });
        }
        
        let visitor;
        let appointment = null;
        let staff = null;
        
        if (isDbConnected()) {
            visitor = await Visitor.findById(visitorId);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            // Get appointment if provided
            if (appointmentId) {
                appointment = await Appointment.findById(appointmentId);
                if (appointment) {
                    appointment.status = 'in-progress';
                    await appointment.save();
                }
            }
            
            // Get staff if provided
            if (meetingWith) {
                staff = await User.findById(meetingWith);
            }
            
            // Create visit log
            const visitLog = new VisitLog({
                visitorId: visitor._id,
                appointmentId: appointment ? appointment._id : null,
                checkInTime: new Date(),
                purpose: visitor.purpose,
                meetingWith: meetingWith || null,
                badgeNumber: badgeNumber || visitorService.generateBadgeNumber(),
                itemsCarried: itemsCarried || 'None',
                status: 'active',
                location: 'Reception'
            });
            
            await visitLog.save();
            
            // Update visitor status
            visitor.status = 'checked-in';
            await visitor.save();
            
            return res.status(200).json({
                success: true,
                visitLog,
                greeting: visitorService.generateGreeting(visitor)
            });
        } else {
            // Demo mode - create in-memory visit log
            visitor = demoVisitors.get(visitorId);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            // Get appointment if provided
            if (appointmentId) {
                appointment = demoAppointments.get(appointmentId);
                if (appointment) {
                    appointment.status = 'in-progress';
                    demoAppointments.set(appointmentId, appointment);
                }
            }
            
            // Create visit log
            const visitLogId = `visit_${Date.now()}`;
            const visitLog = {
                _id: visitLogId,
                visitorId: visitor._id,
                appointmentId: appointment ? appointment._id : null,
                checkInTime: new Date(),
                purpose: visitor.purpose,
                meetingWith: meetingWith || null,
                badgeNumber: badgeNumber || visitorService.generateBadgeNumber(),
                itemsCarried: itemsCarried || 'None',
                status: 'active',
                location: 'Reception'
            };
            
            demoVisitLogs.set(visitLogId, visitLog);
            
            // Update visitor status
            visitor.status = 'checked-in';
            demoVisitors.set(visitorId, visitor);
            
            return res.status(200).json({
                success: true,
                visitLog,
                greeting: visitorService.generateGreeting(visitor)
            });
        }
    } catch (error) {
        console.error('❌ Error checking in visitor:', error);
        return res.status(500).json({ success: false, message: 'Failed to check in visitor' });
    }
};

/**
 * Check-out visitor
 */
exports.checkOutVisitor = async (req, res) => {
    try {
        const { visitId, feedback } = req.body;
        
        // Validate required fields
        if (!visitId) {
            return res.status(400).json({ success: false, message: 'Visit ID is required' });
        }
        
        let visitLog;
        
        if (isDbConnected()) {
            visitLog = await VisitLog.findById(visitId);
            
            if (!visitLog) {
                return res.status(404).json({ success: false, message: 'Visit log not found' });
            }
            
            // Update visit log
            visitLog.checkOutTime = new Date();
            visitLog.status = 'checked-out';
            visitLog.feedback = feedback || '';
            
            // Calculate duration
            if (visitLog.checkInTime) {
                const duration = (new Date() - new Date(visitLog.checkInTime)) / (1000 * 60); // in minutes
                visitLog.duration = Math.round(duration);
            }
            
            await visitLog.save();
            
            // Update visitor status
            const visitor = await Visitor.findById(visitLog.visitorId);
            if (visitor) {
                visitor.status = 'checked-out';
                await visitor.save();
            }
            
            // Update appointment status if applicable
            if (visitLog.appointmentId) {
                const appointment = await Appointment.findById(visitLog.appointmentId);
                if (appointment) {
                    appointment.status = 'completed';
                    appointment.feedbackProvided = !!feedback;
                    appointment.feedback = feedback || '';
                    await appointment.save();
                }
            }
        } else {
            // Demo mode - update in-memory visit log
            visitLog = demoVisitLogs.get(visitId);
            
            if (!visitLog) {
                return res.status(404).json({ success: false, message: 'Visit log not found' });
            }
            
            // Update visit log
            visitLog.checkOutTime = new Date();
            visitLog.status = 'checked-out';
            visitLog.feedback = feedback || '';
            
            // Calculate duration
            if (visitLog.checkInTime) {
                const duration = (new Date() - new Date(visitLog.checkInTime)) / (1000 * 60); // in minutes
                visitLog.duration = Math.round(duration);
            }
            
            demoVisitLogs.set(visitId, visitLog);
            
            // Update visitor status
            const visitor = demoVisitors.get(visitLog.visitorId);
            if (visitor) {
                visitor.status = 'checked-out';
                demoVisitors.set(visitLog.visitorId, visitor);
            }
            
            // Update appointment status if applicable
            if (visitLog.appointmentId) {
                const appointment = demoAppointments.get(visitLog.appointmentId);
                if (appointment) {
                    appointment.status = 'completed';
                    appointment.feedbackProvided = !!feedback;
                    appointment.feedback = feedback || '';
                    demoAppointments.set(visitLog.appointmentId, appointment);
                }
            }
        }
        
        return res.status(200).json({
            success: true,
            visitLog,
            message: 'Visitor checked out successfully'
        });
    } catch (error) {
        console.error('❌ Error checking out visitor:', error);
        return res.status(500).json({ success: false, message: 'Failed to check out visitor' });
    }
};

/**
 * Schedule an appointment
 */
exports.scheduleAppointment = async (req, res) => {
    try {
        const { visitorId, staffId, purpose, description, date, startTime, endTime, location } = req.body;
        
        // Validate required fields
        if (!visitorId || !staffId || !purpose || !date || !startTime) {
            return res.status(400).json({ 
                success: false, 
                message: 'Visitor ID, staff ID, purpose, date, and start time are required' 
            });
        }
        
        let visitor;
        let staff;
        
        if (isDbConnected()) {
            visitor = await Visitor.findById(visitorId);
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            staff = await User.findById(staffId);
            if (!staff) {
                return res.status(404).json({ success: false, message: 'Staff member not found' });
            }
            
            // Create appointment
            const startDateTime = new Date(`${date}T${startTime}`);
            const endDateTime = endTime ? new Date(`${date}T${endTime}`) : new Date(startDateTime.getTime() + 30 * 60000); // Default 30 min
            
            const appointment = new Appointment({
                visitorId,
                staffId,
                purpose,
                description: description || '',
                date: new Date(date),
                startTime: startDateTime,
                endTime: endDateTime,
                duration: Math.round((endDateTime - startDateTime) / (1000 * 60)), // in minutes
                status: 'scheduled',
                location: location || 'Main Office'
            });
            
            await appointment.save();
            
            // Add appointment to visitor's appointments
            if (!visitor.appointments) {
                visitor.appointments = [];
            }
            visitor.appointments.push(appointment._id);
            await visitor.save();
            
            return res.status(201).json({
                success: true,
                appointment,
                message: 'Appointment scheduled successfully'
            });
        } else {
            // Demo mode - create in-memory appointment
            visitor = demoVisitors.get(visitorId);
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            // Create appointment
            const appointmentId = `appt_${Date.now()}`;
            const startDateTime = new Date(`${date}T${startTime}`);
            const endDateTime = endTime ? new Date(`${date}T${endTime}`) : new Date(startDateTime.getTime() + 30 * 60000); // Default 30 min
            
            const appointment = {
                _id: appointmentId,
                visitorId,
                staffId,
                purpose,
                description: description || '',
                date: new Date(date),
                startTime: startDateTime,
                endTime: endDateTime,
                duration: Math.round((endDateTime - startDateTime) / (1000 * 60)), // in minutes
                status: 'scheduled',
                location: location || 'Main Office',
                createdAt: new Date()
            };
            
            demoAppointments.set(appointmentId, appointment);
            
            // Add appointment to visitor's appointments
            if (!visitor.appointments) {
                visitor.appointments = [];
            }
            visitor.appointments.push(appointmentId);
            demoVisitors.set(visitorId, visitor);
            
            return res.status(201).json({
                success: true,
                appointment,
                message: 'Appointment scheduled successfully'
            });
        }
    } catch (error) {
        console.error('❌ Error scheduling appointment:', error);
        return res.status(500).json({ success: false, message: 'Failed to schedule appointment' });
    }
};

/**
 * Get visitor by ID
 */
exports.getVisitorById = async (req, res) => {
    try {
        const { id } = req.params;
        
        let visitor;
        
        if (isDbConnected()) {
            visitor = await Visitor.findById(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
        } else {
            // Demo mode - get from in-memory data
            visitor = demoVisitors.get(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
        }
        
        return res.status(200).json({
            success: true,
            visitor
        });
    } catch (error) {
        console.error('❌ Error getting visitor:', error);
        return res.status(500).json({ success: false, message: 'Failed to get visitor' });
    }
};

/**
 * Get visitor appointments
 */
exports.getVisitorAppointments = async (req, res) => {
    try {
        const { id } = req.params;
        
        let appointments = [];
        
        if (isDbConnected()) {
            const visitor = await Visitor.findById(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            if (visitor.appointments && visitor.appointments.length > 0) {
                appointments = await Appointment.find({
                    _id: { $in: visitor.appointments },
                    status: { $in: ['scheduled', 'in-progress'] }
                }).populate('staffId', 'name department');
            }
        } else {
            // Demo mode - get from in-memory data
            const visitor = demoVisitors.get(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            if (visitor.appointments && visitor.appointments.length > 0) {
                appointments = visitor.appointments
                    .map(apptId => demoAppointments.get(apptId))
                    .filter(appt => appt && ['scheduled', 'in-progress'].includes(appt.status));
            }
        }
        
        return res.status(200).json(appointments);
    } catch (error) {
        console.error('❌ Error getting visitor appointments:', error);
        return res.status(500).json({ success: false, message: 'Failed to get visitor appointments' });
    }
};

/**
 * Get visitor visit history
 */
exports.getVisitorVisitHistory = async (req, res) => {
    try {
        const { id } = req.params;
        
        let visitHistory = [];
        
        if (isDbConnected()) {
            const visitor = await Visitor.findById(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            visitHistory = await VisitLog.find({ visitorId: id })
                .sort({ checkInTime: -1 });
        } else {
            // Demo mode - get from in-memory data
            const visitor = demoVisitors.get(id);
            
            if (!visitor) {
                return res.status(404).json({ success: false, message: 'Visitor not found' });
            }
            
            visitHistory = Array.from(demoVisitLogs.values())
                .filter(log => log.visitorId === id)
                .sort((a, b) => new Date(b.checkInTime) - new Date(a.checkInTime));
        }
        
        return res.status(200).json(visitHistory);
    } catch (error) {
        console.error('❌ Error getting visitor visit history:', error);
        return res.status(500).json({ success: false, message: 'Failed to get visitor visit history' });
    }
};

/**
 * Search visitors
 */
exports.searchVisitors = async (req, res) => {
    try {
        const { query } = req.query;
        
        if (!query) {
            return res.status(400).json({ success: false, message: 'Search query is required' });
        }
        
        let visitors = [];
        
        if (isDbConnected()) {
            visitors = await Visitor.find({
                $or: [
                    { name: { $regex: query, $options: 'i' } },
                    { email: { $regex: query, $options: 'i' } },
                    { phone: { $regex: query, $options: 'i' } },
                    { idNumber: { $regex: query, $options: 'i' } }
                ]
            }).limit(10);
        } else {
            // Demo mode - search in-memory data
            visitors = Array.from(demoVisitors.values())
                .filter(v => {
                    const searchRegex = new RegExp(query, 'i');
                    return searchRegex.test(v.name) || 
                           searchRegex.test(v.email) || 
                           searchRegex.test(v.phone) || 
                           (v.idNumber && searchRegex.test(v.idNumber));
                })
                .slice(0, 10);
        }
        
        return res.status(200).json(visitors);
    } catch (error) {
        console.error('❌ Error searching visitors:', error);
        return res.status(500).json({ success: false, message: 'Failed to search visitors' });
    }
};

/**
 * Handle visitor chat
 */
exports.handleVisitorChat = async (req, res) => {
    try {
        const { message, visitorId, language } = req.body;
        
        if (!message) {
            return res.status(400).json({ success: false, message: 'Message is required' });
        }
        
        let visitor = null;
        
        // Get visitor data if ID is provided
        if (visitorId && isDbConnected()) {
            visitor = await Visitor.findById(visitorId);
        } else if (visitorId) {
            visitor = demoVisitors.get(visitorId);
        }
        
        // Generate AI response
        const response = await visitorService.generateChatResponse(
            message,
            visitor,
            language || (visitor ? visitor.preferredLanguage : 'english')
        );
        
        return res.status(200).json({
            success: true,
            response
        });
    } catch (error) {
        console.error('❌ Error handling visitor chat:', error);
        return res.status(500).json({ success: false, message: 'Failed to process chat message' });
    }
};