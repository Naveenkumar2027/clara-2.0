const mongoose = require('mongoose');

const visitorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  purpose: {
    type: String,
    required: true,
    trim: true
  },
  preferredLanguage: {
    type: String,
    enum: ['english', 'hindi', 'kannada', 'tamil', 'telugu', 'spanish', 'french', 'german', 'chinese', 'japanese'],
    default: 'english'
  },
  visitCount: {
    type: Number,
    default: 1
  },
  lastVisit: {
    type: Date,
    default: Date.now
  },
  verified: {
    type: Boolean,
    default: false
  },
  verificationMethod: {
    type: String,
    enum: ['email', 'phone', 'id', 'none'],
    default: 'none'
  },
  idType: {
    type: String,
    enum: ['aadhar', 'pan', 'driving_license', 'passport', 'voter_id', 'other', 'none'],
    default: 'none'
  },
  idNumber: {
    type: String
  },
  photo: {
    type: String // URL to stored photo
  },
  status: {
    type: String,
    enum: ['checked_in', 'checked_out', 'waiting', 'in_meeting'],
    default: 'waiting'
  },
  appointments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment'
  }],
  notes: {
    type: String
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
visitorSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Method to increment visit count
visitorSchema.methods.recordVisit = function() {
  this.visitCount += 1;
  this.lastVisit = Date.now();
  return this.save();
};

module.exports = mongoose.model('Visitor', visitorSchema);