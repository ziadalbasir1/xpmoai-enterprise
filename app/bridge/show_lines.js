const fs = require('fs');
const path = 'C:/Projects/xpmoai/bridge/bridge.js';
let c = fs.readFileSync(path, 'utf8');
let count = 0;

const lines = c.split('\n');

// Show exact content around line 309 and 423
console.log('=== Lines 305-320 ===');
for (let i = 304; i <= 319; i++) console.log(`L${i+1}: [${JSON.stringify(lines[i])}]`);
console.log('=== Lines 419-435 ===');
for (let i = 418; i <= 434; i++) console.log(`L${i+1}: [${JSON.stringify(lines[i])}]`);
