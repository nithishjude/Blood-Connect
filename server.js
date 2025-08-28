const express = require('express')
const cors = require('cors')
require('dotenv').config()

const app = express()

// Enable CORS for all routes
app.use(cors({
  origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5500', 'http://127.0.0.1:5500', 'http://127.0.0.1:5504', 'file://'],
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}))

app.use(express.json())

// Debug middleware to see all requests
app.use((req, res, next) => {
  console.log(`📥 ${new Date().toISOString()} - ${req.method} ${req.url}`)
  next()
})

// Initialize Twilio
const accountSid = process.env.TWILIO_ACCOUNT_SID
const authToken = process.env.TWILIO_AUTH_TOKEN
const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID

console.log('Twilio Config:')
console.log('Account SID:', accountSid)
console.log('Auth Token:', authToken ? '***' : 'NOT SET')
console.log('Messaging Service SID:', messagingServiceSid)

// Only initialize Twilio client if credentials exist
let client = null
if (accountSid && authToken) {
  try {
    client = require('twilio')(accountSid, authToken)
    console.log('✅ Twilio client initialized successfully')
  } catch (error) {
    console.error('❌ Failed to initialize Twilio client:', error.message)
  }
} else {
  console.log('⚠️  Twilio credentials missing - SMS functionality disabled')
}

// Test endpoint - MUST be registered after middleware
console.log('📝 Registering /test route...')
app.get('/test', (req, res) => {
  console.log('✅ /test endpoint accessed successfully')
  res.json({ 
    message: 'Server is running!', 
    timestamp: new Date().toISOString(),
    twilioConfigured: !!client
  })
})

console.log('📝 Registering /send-alert route...')
// SMS alert endpoint
app.post('/send-alert', async (req, res) => {
  try {
    console.log('📱 SMS alert request received:', {
      donorCount: req.body.donors?.length || 0,
      messageLength: req.body.message?.length || 0
    })

    if (!client) {
      return res.status(500).json({ 
        error: 'Twilio client not initialized. Check your environment variables.' 
      })
    }

    const { message, donors } = req.body

    if (!message || !Array.isArray(donors)) {
      return res.status(400).json({ 
        error: 'Invalid request data: missing message or donors array' 
      })
    }

    if (donors.length === 0) {
      return res.status(400).json({ error: 'No donors provided' })
    }

    const results = []

    for (const donor of donors) {
      try {
        if (!donor.phone) {
          results.push({
            phone: 'N/A',
            status: 'failed',
            error: 'No phone number provided'
          })
          continue
        }

        console.log(`📤 Sending SMS to ${donor.phone}`)

        // Send SMS using Twilio
        const twilioMessage = await client.messages.create({
          body: message,
          messagingServiceSid: messagingServiceSid,
          to: donor.phone
        })

        console.log(`✅ SMS sent successfully to ${donor.phone}, SID: ${twilioMessage.sid}`)

        results.push({
          phone: donor.phone,
          status: 'sent',
          messageId: twilioMessage.sid
        })
      } catch (error) {
        console.error(`❌ Failed to send SMS to ${donor.phone}:`, error.message)
        results.push({
          phone: donor.phone,
          status: 'failed',
          error: error.message
        })
      }
    }

    const successCount = results.filter(r => r.status === 'sent').length
    console.log(`📊 SMS sending completed: ${successCount}/${donors.length} successful`)

    res.json({
      results,
      summary: {
        total: donors.length,
        sent: successCount,
        failed: donors.length - successCount
      }
    })
  } catch (error) {
    console.error('💥 SMS alert error:', error)
    res.status(500).json({ error: error.message })
  }
})

// Handle 404s for undefined routes
app.use((req, res) => {
  console.log(`❌ 404 - Route not found: ${req.method} ${req.url}`)
  res.status(404).json({ 
    error: `Cannot ${req.method} ${req.url}`,
    availableRoutes: ['GET /test', 'POST /send-alert'],
    message: 'Route not found'
  })
})

const PORT = process.env.PORT || 3000

app.listen(PORT, (err) => {
  if (err) {
    console.error('❌ Failed to start server:', err)
    process.exit(1)
  }
  
  console.log(`🚀 SMS alert server running on port ${PORT}`)
  console.log(`🔗 Test the server: http://localhost:${PORT}/test`)
  console.log(`📋 Available endpoints:`)
  console.log(`   GET  /test`)
  console.log(`   POST /send-alert`)
  
  // Verify routes are registered
  const routes = []
  if (app._router && app._router.stack) {
    app._router.stack.forEach(layer => {
      if (layer.route) {
        const methods = Object.keys(layer.route.methods).join(', ').toUpperCase()
        routes.push(`${methods} ${layer.route.path}`)
      }
    })
    console.log('✅ Registered routes:', routes.length > 0 ? routes : 'None found!')
  }
})