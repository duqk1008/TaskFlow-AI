/**
 * Tests the EXACT data flow the app uses:
 * 1. Create AI config via service (store API key)
 * 2. Read it back via getConfig
 * 3. Call DeepSeek API with the stored key
 */
import { initDatabase, getDb, closeDatabase } from '../src/main/database/index.js';
import { createConfig, getConfig, deleteConfig } from '../src/main/services/ai.service.js';

async function testAppFlow() {
  console.log('=== Simulating EXACT app data flow ===\n');

  // Step 1: Init database
  console.log('[1/5] Initializing database...');
  try {
    const sqlite = await initDatabase();
    console.log(`  ✅ Database ready`);
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
    process.exit(1);
  }

  const API_KEY = 'sk-db8fe8687fb946f5946528ceea5cd9be';

  // Step 2: Create AI config (exactly what the app does)
  console.log('\n[2/5] Creating AI config via service...');
  let configId;
  try {
    const config = await createConfig({
      provider: 'deepseek',
      apiKey: API_KEY,
      model: 'deepseek-chat',
      isPreferred: true,
    });
    configId = config.id;
    console.log(`  ✅ Config created: id=${config.id.substring(0,8)}...`);
    console.log(`  ✅ Stored key length: ${config.apiKey.length} chars`);
    console.log(`  ✅ Stored key matches original: ${config.apiKey === API_KEY}`);

    if (config.apiKey !== API_KEY) {
      console.log(`  ❌ MISMATCH! Stored="${config.apiKey.substring(0,15)}..." vs Original="${API_KEY.substring(0,15)}..."`);
    }
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
    process.exit(1);
  }

  // Step 3: Read config back from DB (exactly what testConnection does)
  console.log('\n[3/5] Reading config back from DB...');
  try {
    const config = await getConfig(configId);
    if (config) {
      console.log(`  ✅ Config found: provider=${config.provider}, model=${config.model}`);
      console.log(`  ✅ Key length: ${config.apiKey.length} chars`);
      console.log(`  ✅ Key matches original: ${config.apiKey === API_KEY}`);
    } else {
      console.log(`  ❌ Config not found!`);
    }
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
  }

  // Step 4: Call DeepSeek API with stored key (exactly what aiChat does)
  console.log('\n[4/5] Calling DeepSeek API with stored key...');
  try {
    const config = await getConfig(configId);
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: '回复"连接成功"（仅回复这4个字）' }],
        max_tokens: 20,
        temperature: 0.7,
      }),
    });

    console.log(`  HTTP Status: ${response.status}`);
    if (response.ok) {
      const data = await response.json();
      console.log(`  ✅ API call SUCCESS! Response: ${data.choices?.[0]?.message?.content}`);
    } else {
      const err = await response.text();
      console.log(`  ❌ API call FAILED: ${err.substring(0, 200)}`);
    }
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
  }

  // Step 5: Cleanup
  console.log('\n[5/5] Cleaning up...');
  try {
    await deleteConfig(configId);
    console.log(`  ✅ Config deleted`);
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
  }

  closeDatabase();
  console.log('\n=== Test Complete ===');
}

testAppFlow().catch(e => {
  console.error('FATAL:', e.message);
  process.exit(1);
});
