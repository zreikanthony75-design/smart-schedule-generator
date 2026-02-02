// Smart Schedule Generator - Backend Server
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const OpenAI = require('openai');
const Stripe = require('stripe');

const app = express();
const PORT = process.env.PORT || 3000;

// Simple JSON file database
const DB_FILE = path.join(__dirname, 'database.json');

// Initialize database
function loadDB() {
    try {
        if (fs.existsSync(DB_FILE)) {
            return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        }
    } catch (error) {
        console.error('Error loading database:', error);
    }
    return { users: [], schedules: [] };
}

function saveDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

let db = loadDB();

// Initialize OpenAI
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

// Initialize Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Middleware
app.use(helmet({
    contentSecurityPolicy: false
}));
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use('/api/', limiter);

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Auth middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Optional auth middleware
const optionalAuth = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
        jwt.verify(token, JWT_SECRET, (err, user) => {
            if (!err) {
                req.user = user;
            }
        });
    }
    next();
};

// ============ AUTH ROUTES ============

// Register
app.post('/api/auth/register', async (req, res) => {
    try {
        const { email, password, name } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Check if user exists
        const existingUser = db.users.find(u => u.email === email);
        if (existingUser) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const user = {
            id: uuidv4(),
            email,
            password: hashedPassword,
            name: name || null,
            subscription_status: 'free',
            stripe_customer_id: null,
            schedules_generated: 0,
            created_at: new Date().toISOString()
        };

        db.users.push(user);
        saveDB(db);

        // Generate token
        const token = jwt.sign({ id: user.id, email }, JWT_SECRET, { expiresIn: '7d' });

        res.json({
            message: 'Registration successful',
            token,
            user: { id: user.id, email, name: user.name, subscription_status: 'free' }
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find user
        const user = db.users.find(u => u.email === email);
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Check password
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Generate token
        const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                subscription_status: user.subscription_status,
                schedules_generated: user.schedules_generated
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
    const user = db.users.find(u => u.id === req.user.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    res.json({
        user: {
            id: user.id,
            email: user.email,
            name: user.name,
            subscription_status: user.subscription_status,
            schedules_generated: user.schedules_generated,
            created_at: user.created_at
        }
    });
});

// ============ SCHEDULE ROUTES ============

// Generate schedule
app.post('/api/schedule/generate', optionalAuth, async (req, res) => {
    try {
        const { plans, startTime, endTime, breakFrequency } = req.body;

        if (!plans) {
            return res.status(400).json({ error: 'Plans are required' });
        }

        // Check user limits
        let user = null;
        if (req.user) {
            user = db.users.find(u => u.id === req.user.id);

            if (user && user.subscription_status === 'free' && user.schedules_generated >= 5) {
                return res.status(403).json({
                    error: 'Free limit reached. Please upgrade to premium for unlimited schedule generations.',
                    upgrade_required: true
                });
            }
        }

        // Generate schedule using OpenAI
        const prompt = `You are a smart scheduling assistant. Create an optimized daily schedule based on the user's plans.

User's plans: "${plans}"

Schedule constraints:
- Day starts at: ${startTime || '08:00'}
- Day ends at: ${endTime || '22:00'}
- Include a short break (10-15 min) every ${breakFrequency || 90} minutes of work
- Prioritize tasks intelligently (consider deadlines, importance, and optimal timing)
- Estimate realistic durations for each task
- Consider energy levels (harder tasks in the morning, lighter tasks in the afternoon)

Return ONLY a valid JSON array with this exact structure (no markdown, no explanation):
[
  {
    "time": "HH:MM",
    "endTime": "HH:MM",
    "task": "Task description",
    "duration": 30,
    "priority": "high|medium|low",
    "isBreak": false,
    "notes": "Optional helpful notes"
  }
]

Rules:
- Times must be in 24-hour format (e.g., "09:00", "14:30")
- Duration is in minutes
- Priority must be exactly "high", "medium", or "low"
- isBreak should be true only for break periods
- Sort by time ascending
- Be realistic with time estimates
- Include meal breaks if the schedule spans meal times`;

        const completion = await openai.chat.completions.create({
            model: 'gpt-3.5-turbo',
            messages: [
                {
                    role: 'system',
                    content: 'You are a scheduling assistant. Always respond with valid JSON only, no markdown formatting or explanation.'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.7,
            max_tokens: 2000
        });

        let scheduleData = completion.choices[0].message.content.trim();

        // Parse JSON (handle potential markdown code blocks)
        if (scheduleData.includes('```')) {
            scheduleData = scheduleData.replace(/```json?\n?/g, '').replace(/```/g, '').trim();
        }

        const schedule = JSON.parse(scheduleData);

        // Save schedule and update user count if authenticated
        if (user) {
            const scheduleRecord = {
                id: uuidv4(),
                user_id: user.id,
                plans,
                schedule_data: schedule,
                created_at: new Date().toISOString()
            };
            db.schedules.push(scheduleRecord);

            // Update user
            const userIndex = db.users.findIndex(u => u.id === user.id);
            db.users[userIndex].schedules_generated += 1;
            saveDB(db);
        }

        res.json({ schedule });
    } catch (error) {
        console.error('Schedule generation error:', error);
        res.status(500).json({ error: 'Failed to generate schedule. Please try again.' });
    }
});

// Get user's schedule history
app.get('/api/schedule/history', authenticateToken, (req, res) => {
    const schedules = db.schedules
        .filter(s => s.user_id === req.user.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 20);

    res.json({ schedules });
});

// ============ PAYMENT ROUTES ============

// Create checkout session
app.post('/api/payment/create-checkout', authenticateToken, async (req, res) => {
    try {
        const user = db.users.find(u => u.id === req.user.id);

        // Create or get Stripe customer
        let customerId = user.stripe_customer_id;
        if (!customerId) {
            const customer = await stripe.customers.create({
                email: user.email,
                metadata: { userId: user.id }
            });
            customerId = customer.id;

            // Update user
            const userIndex = db.users.findIndex(u => u.id === user.id);
            db.users[userIndex].stripe_customer_id = customerId;
            saveDB(db);
        }

        // Create checkout session
        const session = await stripe.checkout.sessions.create({
            customer: customerId,
            payment_method_types: ['card'],
            line_items: [
                {
                    price_data: {
                        currency: 'usd',
                        product_data: {
                            name: 'Smart Schedule Premium',
                            description: 'Unlimited AI schedule generations, priority support, and more!'
                        },
                        unit_amount: 499, // $4.99
                        recurring: {
                            interval: 'month'
                        }
                    },
                    quantity: 1
                }
            ],
            mode: 'subscription',
            success_url: `${req.headers.origin || 'http://localhost:3000'}/?payment=success`,
            cancel_url: `${req.headers.origin || 'http://localhost:3000'}/?payment=cancelled`
        });

        res.json({ url: session.url });
    } catch (error) {
        console.error('Checkout error:', error);
        res.status(500).json({ error: 'Failed to create checkout session' });
    }
});

// Stripe webhook
app.post('/api/webhook/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    switch (event.type) {
        case 'checkout.session.completed': {
            const session = event.data.object;
            const customerId = session.customer;

            // Update user subscription status
            const userIndex = db.users.findIndex(u => u.stripe_customer_id === customerId);
            if (userIndex !== -1) {
                db.users[userIndex].subscription_status = 'premium';
                saveDB(db);
            }
            break;
        }
        case 'customer.subscription.deleted': {
            const subscription = event.data.object;
            const customerId = subscription.customer;

            // Downgrade user
            const userIndex = db.users.findIndex(u => u.stripe_customer_id === customerId);
            if (userIndex !== -1) {
                db.users[userIndex].subscription_status = 'free';
                saveDB(db);
            }
            break;
        }
    }

    res.json({ received: true });
});

// Get subscription status
app.get('/api/payment/status', authenticateToken, async (req, res) => {
    const user = db.users.find(u => u.id === req.user.id);

    res.json({
        subscription_status: user.subscription_status,
        schedules_generated: user.schedules_generated,
        schedules_remaining: user.subscription_status === 'premium' ? 'unlimited' : Math.max(0, 5 - user.schedules_generated)
    });
});

// Cancel subscription
app.post('/api/payment/cancel', authenticateToken, async (req, res) => {
    try {
        const user = db.users.find(u => u.id === req.user.id);

        if (!user.stripe_customer_id) {
            return res.status(400).json({ error: 'No active subscription' });
        }

        // Get active subscriptions
        const subscriptions = await stripe.subscriptions.list({
            customer: user.stripe_customer_id,
            status: 'active'
        });

        // Cancel all active subscriptions
        for (const subscription of subscriptions.data) {
            await stripe.subscriptions.cancel(subscription.id);
        }

        // Update user
        const userIndex = db.users.findIndex(u => u.id === user.id);
        db.users[userIndex].subscription_status = 'free';
        saveDB(db);

        res.json({ message: 'Subscription cancelled' });
    } catch (error) {
        console.error('Cancel subscription error:', error);
        res.status(500).json({ error: 'Failed to cancel subscription' });
    }
});

// ============ SERVE FRONTEND ============

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`
========================================
  Smart Schedule Generator is Running!
========================================
  Local: http://localhost:${PORT}
  
  Open this URL in your browser to use the app!
========================================
    `);
});
