#!/usr/bin/env node

/**
 * Platform Distribution Helper
 * Detects the current platform and runs appropriate build commands
 */

const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Platform detection
const platform = os.platform();
const arch = os.arch();

// Configuration
const BUILD_TARGETS = {
  win32: {
    name: 'Windows',
    commands: [
      'npm run build:win:nsis',
      'npm run build:win:portable',
      'npm run build:win:zip'
    ],
    script: 'scripts/build-windows.bat'
  },
  darwin: {
    name: 'macOS',
    commands: [
      'npm run build:mac:dmg',
      'npm run build:mac:zip'
    ],
    script: 'scripts/release.sh mac'
  },
  linux: {
    name: 'Linux',
    commands: [
      'npm run build:linux:appimage',
      'npm run build:linux:deb',
      'npm run build:linux:rpm',
      'npm run build:linux:tar'
    ],
    script: 'scripts/release.sh linux'
  }
};

// Utility functions
function log(level, message) {
  const timestamp = new Date().toISOString();
  const colors = {
    info: '\x1b[36m',    // Cyan
    success: '\x1b[32m', // Green
    warning: '\x1b[33m', // Yellow
    error: '\x1b[31m',   // Red
    reset: '\x1b[0m'     // Reset
  };
  
  console.log(`${colors[level]}[${level.toUpperCase()}]${colors.reset} ${timestamp} - ${message}`);
}

function executeCommand(command, options = {}) {
  log('info', `Executing: ${command}`);
  
  try {
    const result = execSync(command, {
      stdio: 'inherit',
      cwd: process.cwd(),
      ...options
    });
    
    log('success', `Command completed: ${command}`);
    return result;
  } catch (error) {
    log('error', `Command failed: ${command}`);
    log('error', error.message);
    throw error;
  }
}

function checkPrerequisites() {
  log('info', 'Checking prerequisites...');
  
  // Check Node.js version
  const nodeVersion = process.version;
  const requiredNodeVersion = '18.0.0';
  
  if (!nodeVersion.startsWith('v18') && !nodeVersion.startsWith('v20')) {
    log('warning', `Node.js version ${nodeVersion} may not be fully supported. Recommended: v18.x or v20.x`);
  }
  
  // Check npm
  try {
    executeCommand('npm --version', { stdio: 'pipe' });
  } catch (error) {
    log('error', 'npm is not available');
    process.exit(1);
  }
  
  // Check if package.json exists
  if (!fs.existsSync('package.json')) {
    log('error', 'package.json not found. Make sure you are in the project root directory.');
    process.exit(1);
  }
  
  // Check if electron-builder is installed
  try {
    executeCommand('npx electron-builder --version', { stdio: 'pipe' });
  } catch (error) {
    log('error', 'electron-builder is not installed. Run: npm install');
    process.exit(1);
  }
  
  log('success', 'Prerequisites check passed');
}

function detectPlatform() {
  const target = BUILD_TARGETS[platform];
  
  if (!target) {
    log('error', `Unsupported platform: ${platform}`);
    log('info', `Supported platforms: ${Object.keys(BUILD_TARGETS).join(', ')}`);
    process.exit(1);
  }
  
  log('info', `Detected platform: ${target.name} (${platform}) ${arch}`);
  return target;
}

function buildForPlatform(target, buildType = 'all') {
  log('info', `Building for ${target.name}...`);
  
  try {
    // Clean previous builds
    log('info', 'Cleaning previous builds...');
    executeCommand('npm run clean:builds');
    
    // Build application
    log('info', 'Building application...');
    executeCommand('npm run build');
    
    // Execute platform-specific builds
    if (buildType === 'all') {
      target.commands.forEach(command => {
        executeCommand(command);
      });
    } else if (buildType === 'quick') {
      // Quick build - just the first target
      executeCommand(target.commands[0]);
    } else {
      // Custom build type
      const command = `npm run build:${platform}:${buildType}`;
      executeCommand(command);
    }
    
    log('success', `Build completed for ${target.name}`);
    
  } catch (error) {
    log('error', `Build failed for ${target.name}: ${error.message}`);
    process.exit(1);
  }
}

function generateDistributionInfo() {
  const distPath = 'dist/builds';
  
  if (!fs.existsSync(distPath)) {
    log('warning', 'No build artifacts found');
    return;
  }
  
  const files = fs.readdirSync(distPath);
  const artifacts = files.filter(file => {
    const ext = path.extname(file).toLowerCase();
    return ['.exe', '.dmg', '.pkg', '.deb', '.rpm', '.AppImage', '.tar.gz', '.zip'].includes(ext);
  });
  
  if (artifacts.length === 0) {
    log('warning', 'No distribution artifacts found');
    return;
  }
  
  log('info', 'Distribution artifacts:');
  artifacts.forEach(artifact => {
    const fullPath = path.join(distPath, artifact);
    const stats = fs.statSync(fullPath);
    const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
    log('info', `  - ${artifact} (${sizeInMB} MB)`);
  });
  
  // Generate distribution summary
  const summaryPath = path.join(distPath, 'DISTRIBUTION_SUMMARY.md');
  const summary = `# Distribution Summary

Generated on: ${new Date().toISOString()}
Platform: ${platform} (${arch})
Node.js: ${process.version}

## Artifacts

${artifacts.map(artifact => {
  const fullPath = path.join(distPath, artifact);
  const stats = fs.statSync(fullPath);
  const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
  return `- **${artifact}**: ${sizeInMB} MB`;
}).join('\n')}

## Installation Instructions

### Windows
- **NSIS Installer**: Run the .exe file and follow the installation wizard
- **Portable**: Extract the portable .exe and run directly
- **ZIP**: Extract and run the executable from the extracted folder

### macOS
- **DMG**: Mount the .dmg file and drag the app to Applications
- **ZIP**: Extract and move the .app to Applications folder

### Linux
- **AppImage**: Make executable and run directly
- **DEB**: Install with \`sudo dpkg -i filename.deb\`
- **RPM**: Install with \`sudo rpm -i filename.rpm\`
- **TAR.GZ**: Extract and run the executable

## Notes

- All packages include the complete application with all dependencies
- No additional installation of Node.js or other runtime dependencies required
- See README.md for detailed usage instructions
`;

  fs.writeFileSync(summaryPath, summary);
  log('success', `Distribution summary written to: ${summaryPath}`);
}

function showUsage() {
  console.log(`
Usage: node ${path.basename(__filename)} [options] [build-type]

Build the Project Inventory Voice App for the current platform.

Build Types:
  all     Build all package types for the platform (default)
  quick   Build only the primary package type
  nsis    Windows: Build NSIS installer only
  portable Windows: Build portable version only
  dmg     macOS: Build DMG only
  deb     Linux: Build DEB package only
  rpm     Linux: Build RPM package only
  appimage Linux: Build AppImage only

Options:
  -h, --help     Show this help message
  -v, --verbose  Enable verbose logging
  --skip-tests   Skip running tests before build
  --clean        Clean all artifacts before building

Examples:
  node ${path.basename(__filename)}           # Build all package types
  node ${path.basename(__filename)} quick     # Quick build
  node ${path.basename(__filename)} nsis      # Windows NSIS installer only
  node ${path.basename(__filename)} --clean all  # Clean and build all
`);
}

// Main function
function main() {
  const args = process.argv.slice(2);
  let buildType = 'all';
  let verbose = false;
  let skipTests = false;
  let clean = false;
  
  // Parse arguments
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    switch (arg) {
      case '-h':
      case '--help':
        showUsage();
        process.exit(0);
        break;
      case '-v':
      case '--verbose':
        verbose = true;
        break;
      case '--skip-tests':
        skipTests = true;
        break;
      case '--clean':
        clean = true;
        break;
      default:
        if (!arg.startsWith('-')) {
          buildType = arg;
        } else {
          log('error', `Unknown option: ${arg}`);
          showUsage();
          process.exit(1);
        }
        break;
    }
  }
  
  // Set verbose logging
  if (verbose) {
    process.env.DEBUG = '*';
  }
  
  log('info', 'Starting platform distribution build...');
  log('info', `Build type: ${buildType}`);
  log('info', `Skip tests: ${skipTests}`);
  log('info', `Clean: ${clean}`);
  
  try {
    // Run build steps
    checkPrerequisites();
    
    const target = detectPlatform();
    
    if (clean) {
      log('info', 'Cleaning all artifacts...');
      executeCommand('npm run clean:all');
      executeCommand('npm install');
    }
    
    if (!skipTests) {
      log('info', 'Running tests...');
      executeCommand('npm run lint');
      executeCommand('npm run type-check');
      executeCommand('npm run test:unit');
    }
    
    buildForPlatform(target, buildType);
    generateDistributionInfo();
    
    log('success', 'Platform distribution build completed successfully!');
    log('info', 'Build artifacts are available in: dist/builds/');
    
  } catch (error) {
    log('error', `Build failed: ${error.message}`);
    process.exit(1);
  }
}

// Run main function if this script is executed directly
if (require.main === module) {
  main();
}

module.exports = {
  detectPlatform,
  buildForPlatform,
  generateDistributionInfo,
  BUILD_TARGETS
};