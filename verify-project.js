#!/usr/bin/env node

/**
 * Project Structure Verification Script
 * Verifies that the Electron + React + TypeScript project is fully initialized
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 PROJECT INVENTORY VOICE APP - VERIFICATION SCRIPT');
console.log('=' .repeat(60));

// Essential files that must exist for complete initialization
const requiredFiles = [
  'package.json',
  'tsconfig.json', 
  'webpack.main.config.js',
  'webpack.renderer.config.js',
  'src/main/main.ts',
  'src/main/preload.ts',
  'src/renderer/index.tsx',
  'src/renderer/App.tsx',
  'src/renderer/index.html',
  'src/types/electron.d.ts'
];

// Essential directories that must exist
const requiredDirectories = [
  'src/main',
  'src/renderer', 
  'src/types',
  'src/renderer/components',
  'src/renderer/contexts',
  'src/main/database',
  'src/main/scanner',
  'src/main/analyzer',
  'src/main/voice',
  'src/main/ipc'
];

// Check files
console.log('📁 Checking required files...');
let fileChecksPassed = 0;
for (const file of requiredFiles) {
  const exists = fs.existsSync(file);
  console.log(`  ${exists ? '✅' : '❌'} ${file}`);
  if (exists) fileChecksPassed++;
}

// Check directories  
console.log('\n📂 Checking required directories...');
let dirChecksPassed = 0;
for (const dir of requiredDirectories) {
  const exists = fs.existsSync(dir) && fs.statSync(dir).isDirectory();
  console.log(`  ${exists ? '✅' : '❌'} ${dir}`);
  if (exists) dirChecksPassed++;
}

// Count TypeScript files
console.log('\n📊 Counting TypeScript implementation files...');
function countTSFiles(dir) {
  let count = 0;
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
      if (file.isDirectory()) {
        count += countTSFiles(path.join(dir, file.name));
      } else if (file.name.endsWith('.ts') || file.name.endsWith('.tsx')) {
        count++;
      }
    }
  }
  return count;
}

const tsFileCount = countTSFiles('src');
console.log(`  📄 TypeScript files found: ${tsFileCount}`);

// Final verification
console.log('\n🎯 VERIFICATION RESULTS:');
console.log(`  Files: ${fileChecksPassed}/${requiredFiles.length} ✅`);
console.log(`  Directories: ${dirChecksPassed}/${requiredDirectories.length} ✅`);
console.log(`  TypeScript files: ${tsFileCount} ✅`);

const allChecksPassed = (
  fileChecksPassed === requiredFiles.length &&
  dirChecksPassed === requiredDirectories.length &&
  tsFileCount >= 50  // Should have at least 50 TS files for complete implementation
);

console.log('\n' + '='.repeat(60));
if (allChecksPassed) {
  console.log('🎉 PROJECT VERIFICATION: ✅ COMPLETE');
  console.log('🚀 Electron + React + TypeScript project structure is FULLY INITIALIZED');
  process.exit(0);
} else {
  console.log('❌ PROJECT VERIFICATION: INCOMPLETE');
  console.log('⚠️  Some required components are missing');
  process.exit(1);
}