import fetch from 'node-fetch';
const BASE = 'http://127.0.0.1:3000';

async function test1() {
  try {
    const res = await fetch(`${BASE}/stations/stn_darwin/tracks`);
    const data = await res.json();
    console.log('Test 1 - GET /stations/stn_darwin/tracks:');
    console.log('  Status:', res.status);
    console.log('  Tracks count:', data.tracks ? data.tracks.length : 0);
    console.log('  First track:', data.tracks?.[0]?.title);
  } catch (e) {
    console.error('Test 1 error:', e.message);
  }
}

test1();