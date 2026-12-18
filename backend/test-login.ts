import fetch from 'node-fetch'

const res = await fetch('http://127.0.0.1:3000/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'valeria@darwin.radio', password: 'demo1234' })
})

const data = await res.json()
console.log('Status:', res.status)
console.log('Response:', JSON.stringify(data, null, 2))