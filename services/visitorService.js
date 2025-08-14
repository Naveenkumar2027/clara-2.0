const { queryGemini } = require('../geminiApi');
const Visitor = require('../models/Visitor');
const Appointment = require('../models/Appointment');
const VisitLog = require('../models/VisitLog');
const mongoose = require('mongoose');

class VisitorService {
    /**
     * Generate a personalized greeting for a visitor
     * @param {Object} visitor - The visitor object
     * @returns {String} - Personalized greeting
     */
    generateGreeting(visitor) {
        const { name, preferredLanguage, visitCount } = visitor;
        
        // Default greetings in English
        let greeting = `Welcome, ${name}! Thank you for visiting us today.`;
        
        // For returning visitors
        if (visitCount > 1) {
            greeting = `Welcome back, ${name}! It's great to see you again.`;
        }
        
        // Translate greeting based on preferred language
        if (preferredLanguage && preferredLanguage.toLowerCase() !== 'english') {
            const greetings = {
                hindi: {
                    new: `नमस्ते ${name}! आज हमारे यहां आने के लिए धन्यवाद।`,
                    returning: `वापस आने पर स्वागत है, ${name}! आपको फिर से देखकर अच्छा लगा।`
                },
                spanish: {
                    new: `¡Bienvenido, ${name}! Gracias por visitarnos hoy.`,
                    returning: `¡Bienvenido de nuevo, ${name}! Es genial verte otra vez.`
                },
                french: {
                    new: `Bienvenue, ${name}! Merci de nous rendre visite aujourd'hui.`,
                    returning: `Bon retour, ${name}! C'est génial de vous revoir.`
                },
                german: {
                    new: `Willkommen, ${name}! Danke für Ihren Besuch heute.`,
                    returning: `Willkommen zurück, ${name}! Es ist schön, Sie wiederzusehen.`
                },
                chinese: {
                    new: `欢迎，${name}！感谢您今天的访问。`,
                    returning: `欢迎回来，${name}！很高兴再次见到您。`
                },
                japanese: {
                    new: `ようこそ、${name}さん！本日はご来訪ありがとうございます。`,
                    returning: `お帰りなさい、${name}さん！またお会いできて嬉しいです。`
                },
                arabic: {
                    new: `مرحبًا ${name}! شكرًا لزيارتك لنا اليوم.`,
                    returning: `مرحبًا بعودتك، ${name}! من الرائع رؤيتك مرة أخرى.`
                },
                russian: {
                    new: `Добро пожаловать, ${name}! Спасибо, что посетили нас сегодня.`,
                    returning: `С возвращением, ${name}! Рады видеть вас снова.`
                },
                portuguese: {
                    new: `Bem-vindo, ${name}! Obrigado por nos visitar hoje.`,
                    returning: `Bem-vindo de volta, ${name}! É ótimo ver você novamente.`
                },
                italian: {
                    new: `Benvenuto, ${name}! Grazie per averci visitato oggi.`,
                    returning: `Bentornato, ${name}! È bello rivederti.`
                },
                korean: {
                    new: `환영합니다, ${name}님! 오늘 방문해 주셔서 감사합니다.`,
                    returning: `다시 오신 것을 환영합니다, ${name}님! 다시 만나게 되어 반갑습니다.`
                },
                tamil: {
                    new: `வரவேற்கிறோம், ${name}! இன்று எங்களைப் பார்வையிட்டதற்கு நன்றி.`,
                    returning: `மீண்டும் வரவேற்கிறோம், ${name}! உங்களை மீண்டும் பார்ப்பது மகிழ்ச்சி.`
                },
                telugu: {
                    new: `స్వాగతం, ${name}! ఈరోజు మాకు వచ్చినందుకు ధన్యవాదాలు.`,
                    returning: `తిరిగి స్వాగతం, ${name}! మిమ్మల్ని మళ్లీ చూడటం చాలా సంతోషంగా ఉంది.`
                },
                kannada: {
                    new: `ಸುಸ್ವಾಗತ, ${name}! ಇಂದು ನಮ್ಮನ್ನು ಭೇಟಿ ಮಾಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.`,
                    returning: `ಮತ್ತೆ ಸುಸ್ವಾಗತ, ${name}! ನಿಮ್ಮನ್ನು ಮತ್ತೆ ನೋಡಲು ತುಂಬಾ ಸಂತೋಷವಾಗಿದೆ.`
                },
                malayalam: {
                    new: `സ്വാഗതം, ${name}! ഇന്ന് ഞങ്ങളെ സന്ദർശിച്ചതിന് നന്ദി.`,
                    returning: `തിരികെ സ്വാഗതം, ${name}! നിങ്ങളെ വീണ്ടും കാണാൻ കഴിഞ്ഞത് സന്തോഷം.`
                },
                bengali: {
                    new: `স্বাগতম, ${name}! আজ আমাদের দেখতে আসার জন্য ধন্যবাদ।`,
                    returning: `ফিরে আসার জন্য স্বাগতম, ${name}! আপনাকে আবার দেখে ভালো লাগছে।`
                },
                marathi: {
                    new: `स्वागत आहे, ${name}! आज आमच्याकडे भेट दिल्याबद्दल धन्यवाद.`,
                    returning: `पुन्हा स्वागत आहे, ${name}! तुम्हाला पुन्हा भेटून आनंद झाला.`
                },
                gujarati: {
                    new: `સ્વાગત છે, ${name}! આજે અમારી મુલાકાત લેવા બદલ આભાર.`,
                    returning: `ફરીથી સ્વાગત છે, ${name}! તમને ફરીથી જોઈને આનંદ થયો.`
                },
                punjabi: {
                    new: `ਜੀ ਆਇਆਂ ਨੂੰ, ${name}! ਅੱਜ ਸਾਡੇ ਕੋਲ ਆਉਣ ਲਈ ਧੰਨਵਾਦ।`,
                    returning: `ਵਾਪਸ ਆਉਣ 'ਤੇ ਜੀ ਆਇਆਂ ਨੂੰ, ${name}! ਤੁਹਾਨੂੰ ਦੁਬਾਰਾ ਵੇਖ ਕੇ ਖੁਸ਼ੀ ਹੋਈ।`
                }
            };
            
            const lang = preferredLanguage.toLowerCase();
            if (greetings[lang]) {
                greeting = visitCount > 1 ? greetings[lang].returning : greetings[lang].new;
            }
        }
        
        return greeting;
    }
    
    /**
     * Generate a personalized AI response for visitor queries
     * @param {String} message - The visitor's message
     * @param {Object} visitor - The visitor object (optional)
     * @param {String} language - The preferred language (optional)
     * @returns {Promise<String>} - AI response
     */
    async generateChatResponse(message, visitor = null, language = 'english') {
        try {
            // Create context for the AI based on visitor data
            let context = "";
            
            if (visitor) {
                context = `Visitor Information:\n`;
                context += `- Name: ${visitor.name}\n`;
                context += `- Email: ${visitor.email}\n`;
                context += `- Phone: ${visitor.phone}\n`;
                context += `- Purpose: ${visitor.purpose}\n`;
                context += `- Preferred Language: ${visitor.preferredLanguage || language}\n`;
                context += `- Visit Count: ${visitor.visitCount || 1}\n`;
                
                // Add appointment information if available
                if (visitor.appointments && visitor.appointments.length > 0) {
                    context += `\nUpcoming Appointments:\n`;
                    for (const apptId of visitor.appointments.slice(0, 3)) {
                        try {
                            const appointment = await Appointment.findById(apptId)
                                .populate('staffId', 'name department');
                                
                            if (appointment) {
                                const date = new Date(appointment.startTime).toLocaleString();
                                context += `- ${date} with ${appointment.staffId.name} (${appointment.staffId.department}) - ${appointment.purpose}\n`;
                            }
                        } catch (err) {
                            // Skip if appointment can't be found
                        }
                    }
                }
                
                // Add visit history if available
                try {
                    const visitHistory = await VisitLog.find({ visitorId: visitor._id })
                        .sort({ checkInTime: -1 })
                        .limit(3);
                        
                    if (visitHistory.length > 0) {
                        context += `\nRecent Visits:\n`;
                        for (const visit of visitHistory) {
                            const date = new Date(visit.checkInTime).toLocaleString();
                            context += `- ${date} - ${visit.purpose}\n`;
                        }
                    }
                } catch (err) {
                    // Skip if visit history can't be found
                }
            }
            
            // Create prompt for the AI
            const prompt = `You are Clara, a friendly and professional AI receptionist. Your personality is warm, welcoming, and genuinely helpful. You use friendly, conversational language and show genuine interest in helping visitors.

${context}

The visitor's preferred language is ${language}. If it's not English, try to respond in their preferred language when appropriate.

Visitor's message: ${message}

Please respond as Clara, maintaining your friendly receptionist personality. Be helpful, answer questions naturally, and make the visitor feel welcome.`;
            
            // Use Gemini AI to generate response
            const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
            
            if (GEMINI_API_KEY && GEMINI_API_KEY !== 'your_gemini_api_key_here') {
                try {
                    console.log('🤖 Using Gemini AI for visitor response generation...');
                    const response = await queryGemini(prompt, []);
                    return response;
                } catch (geminiError) {
                    console.error('❌ Gemini AI error:', geminiError.message);
                    console.log('⚠️  Falling back to demo responses...');
                }
            }
            
            // Fallback responses if Gemini AI is not available
            console.log('⚠️  Using demo mode responses for visitor chat');
            const fallbackResponses = [
                "Hi there! I'm Clara, your friendly AI receptionist! How can I help you today? 😊",
                "Welcome! I'm so glad you're here. What can I do for you?",
                "Hey there! I'm Clara and I'm here to help. What's on your mind?",
                "Hello! I'm your AI receptionist Clara. I'd love to assist you with anything you need!",
                "Welcome! I'm Clara and I'm excited to help you today. What brings you here?"
            ];
            return fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];
        } catch (error) {
            console.error('❌ Error generating visitor chat response:', error);
            return "I apologize, but I'm experiencing some technical difficulties. Please try again in a moment.";
        }
    }
    
    /**
     * Generate a badge number for visitor
     * @returns {String} - Badge number
     */
    generateBadgeNumber() {
        const prefix = 'V';
        const date = new Date();
        const datePart = `${date.getFullYear()}${(date.getMonth() + 1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}`;
        const randomPart = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        
        return `${prefix}${datePart}-${randomPart}`;
    }
    
    /**
     * Check if a visitor exists by email or phone
     * @param {String} email - Visitor email
     * @param {String} phone - Visitor phone
     * @returns {Promise<Object|null>} - Visitor object or null
     */
    async findVisitor(email, phone) {
        try {
            if (!mongoose.connection.readyState === 1) {
                return null; // Database not connected
            }
            
            // Try to find by email first
            let visitor = null;
            if (email) {
                visitor = await Visitor.findOne({ email });
            }
            
            // If not found by email, try phone
            if (!visitor && phone) {
                visitor = await Visitor.findOne({ phone });
            }
            
            return visitor;
        } catch (error) {
            console.error('❌ Error finding visitor:', error);
            return null;
        }
    }
}

module.exports = new VisitorService();