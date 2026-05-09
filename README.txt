Women Safety Alert System - Final Simple Version

Visible pages:
- Home
- Register
- User Login / Dashboard

Hidden admin page:
- Open index.html#admin
- Demo admin password: admin123

Important:
1. Direct file:/// path may show the design, but GPS and backend notification will not work reliably.
2. Use VS Code Live Server for local testing.
3. For real automatic SMS/WhatsApp, deploy this project on Netlify and configure Twilio environment variables.

Required Netlify environment variables for automatic SMS:
- TWILIO_ACCOUNT_SID
- TWILIO_AUTH_TOKEN
- TWILIO_SMS_FROM

Optional WhatsApp variables:
- ENABLE_WHATSAPP=true
- TWILIO_WHATSAPP_FROM=whatsapp:+14155238886

Note:
A normal frontend website cannot silently send WhatsApp/SMS by itself. Real automatic sending requires a backend API such as Netlify Functions + Twilio / WhatsApp Business API.
