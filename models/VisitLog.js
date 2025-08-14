const mongoose = require('mongoose');

const visitLogSchema = new mongoose.Schema({
  visitorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Visitor',
    required: true
  },
  appointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment'
  },
  checkInTime: {
    type: Date,
    default: Date.now,
    required: true
  },
  checkOutTime: {
    type: Date
  },
  duration: {
    type: Number // in minutes, calculated on checkout
  },
  purpose: {
    type: String,
    required: true
  },
  meetingWith: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  badgeNumber: {
    type: String
  },
  temperature: { // For health screening if needed
    type: Number
  },
  healthScreeningPassed: {
    type: Boolean,
    default: true
  },
  itemsCarried: {
    type: String
  },
  securityNotes: {
    type: String
  },
  status: {
    type: String,
    enum: ['active', 'completed', 'flagged'],
    default: 'active'
  },
  location: {
    type: String,
    default: 'Main Reception'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update the updatedAt field on save
visitLogSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Calculate duration if checking out
  if (this.checkOutTime && this.checkInTime) {
    const durationMs = this.checkOutTime - this.checkInTime;
    this.duration = Math.round(durationMs / (1000 * 60)); // Convert to minutes
  }
  
  next();
});

// Method to check out visitor
visitLogSchema.methods.checkOut = function(userId) {
  this.checkOutTime = Date.now();
  this.status = 'completed';
  if (userId) {
    this.updatedBy = userId;
  }
  return this.save();
};

// Method to flag a visit for security concerns
visitLogSchema.methods.flag = function(reason, userId) {
  this.status = 'flagged';
  if (reason) {
    this.securityNotes = this.securityNotes ? 
      `${this.securityNotes}\nFlagged: ${reason}` : 
      `Flagged: ${reason}`;
  }
  if (userId) {
    this.updatedBy = userId;
  }
  return this.save();
};

module.exports = mongoose.model('VisitLog', visitLogSchema);