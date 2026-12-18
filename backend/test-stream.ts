const response = await fetch('http://127.0.0.1:3000/stations/darwin/tracks/trk_8bf956fa-6102-42de-ad88-393d3fe71ae8/stream', {
  headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJlbWFpbCI6InZhbGVyaWFAZGFyd2luLnJhZGlvIiwicm9sZSI6IlVTRVIiLCJuYW1lIjoiVmFsZXJpYSBOw7rDsWV6Iiwic3ViIjoidXNyX3ZhbGVyaWEiLCJpYXQiOjE3OTc2MDg0MzUsImV4cCI6MTc5NzYzNzIzNX0.Fxapy8_XysYGXiZJ6ta-0I-iiESpGw2WjfIuJKWLuYo' }
});
console.log('Status:', response.status);
console.log('Headers:', Object.fromEntries([...response.headers.entries()]));
const contentLength = response.headers.get('content-length');
console.log('Content-Length:', contentLength);
const buffer = Buffer.alloc(1024);
const reader = response.body?.getReader();
if (reader) {
  const { done, value } = await reader.read();
  console.log('First chunk read, done:', done, 'value length:', value?.length);
}