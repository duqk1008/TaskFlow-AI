/**
 * Test script to verify DeepSeek API key works.
 * Simulates exactly what the app does internally.
 */

const API_KEY = 'sk-db8fe8687fb946f5946528ceea5cd9be';
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';

async function testDeepSeek() {
  console.log('=== Testing DeepSeek API Key ===');
  console.log(`Key: ${API_KEY.substring(0, 12)}...${API_KEY.substring(API_KEY.length - 4)}`);
  console.log(`Key length: ${API_KEY.length} chars`);
  console.log(`URL: ${DEEPSEEK_URL}`);
  console.log('');

  // Test 1: Basic connectivity
  console.log('--- Test 1: Direct fetch (no proxy) ---');
  try {
    const response = await fetch(DEEPSEEK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: 'test' }],
        max_tokens: 10,
        temperature: 0.7,
      }),
    });

    console.log(`HTTP Status: ${response.status}`);

    if (!response.ok) {
      const errText = await response.text();
      console.log(`Error response: ${errText.substring(0, 300)}`);
    } else {
      const data = await response.json();
      console.log('✅ SUCCESS!');
      console.log(`Response: ${data.choices?.[0]?.message?.content?.substring(0, 100)}`);
    }
  } catch (err) {
    console.log(`❌ FETCH ERROR: ${err.message}`);
  }

  // Test 2: Test with proxy bypass (like curl --proxy "")
  console.log('');
  console.log('--- Test 2: Using http module (bypass proxy) ---');
  try {
    const https = await import('https');
    const { URL } = await import('url');

    const url = new URL(DEEPSEEK_URL);
    const body = JSON.stringify({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: 'test' }],
      max_tokens: 10,
      temperature: 0.7,
    });

    await new Promise((resolve, reject) => {
      const options = {
        hostname: url.hostname,
        port: 443,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Length': Buffer.byteLength(body),
        },
        rejectUnauthorized: true,
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => {
          console.log(`HTTP Status: ${res.statusCode}`);
          if (res.statusCode === 200) {
            console.log(`✅ SUCCESS: ${data.substring(0, 200)}`);
          } else {
            console.log(`❌ ERROR: ${data.substring(0, 300)}`);
          }
          resolve();
        });
      });
      req.on('error', (err) => {
        console.log(`❌ REQUEST ERROR: ${err.message}`);
        reject(err);
      });
      req.write(body);
      req.end();
    });
  } catch (err) {
    console.log(`❌ HTTP ERROR: ${err.message}`);
  }
}

testDeepSeek().catch(console.error);
