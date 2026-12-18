console.log('Testing Darwin playlist...');

const response = await fetch('http://127.0.0.1:3000/stations/darwin/playlist', {
  headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJlbWFpbCI6InZhbGVyaWFAZGFyd2luLnJhZGlvIiwicm9sZSI6IlVTRVIiLCJuYW1lIjoiVmFsZXJpYSBOw7rDsWV6Iiwic3ViIjoidXNyX3ZhbGVyaWEiLCJpYXQiOjE3OTc2MDgzNTcsImV4cCI6MTc5NzYzNzE1N30.keX3nU1NyGbiEc0l6Tdxli5frTn-O3269oUqSOJi7W0' }
});
const data = await response.json();
console.log('Playlist for darwin:', JSON.stringify(data, null, 2));