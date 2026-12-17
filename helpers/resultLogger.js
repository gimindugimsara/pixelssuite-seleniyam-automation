const fs = require('fs');

function pass(id, message) {
  return { id, status: 'PASS', message };
}

function fail(id, message) {
  return { id, status: 'FAIL', message };
}

function printSummary(results) {
  console.log('\n===== TEST RESULTS =====');
  for (const result of results) {
    console.log(`${result.id} | ${result.status} | ${result.message}`);
  }
}

function writeSummary(results, filePath) {
  const output = results.map(r => `${r.id} | ${r.status} | ${r.message}`).join('\n');
  fs.writeFileSync(filePath, output, 'utf8');
  console.log(`\nResults saved to: ${filePath}`);
}

module.exports = {
  pass,
  fail,
  printSummary,
  writeSummary,
};
