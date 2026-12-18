fetch('http://127.0.0.1:3000/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'valeria@darwin.radio', password: 'demo1234' })
}).then(r => r.json()).then(data => {
  console.log('Login result:', data);
  if (data && data.token) {
    localStorage.setItem('emisora.auth.token', data.token);
    localStorage.setItem('emisora.auth.user', JSON.stringify(data.user));
    console.log('Credentials stored in localStorage');
  }
}).catch(err => console.error('Login error:', err));