@echo off
REM Project Inventory Voice App - Windows Build Script
REM This script builds the application for Windows platforms

setlocal enabledelayedexpansion

REM Configuration
set PROJECT_NAME=Project Inventory Voice App
set BUILDS_DIR=dist\builds
set LOG_FILE=build.log

REM Colors (limited in Windows CMD)
set INFO=[INFO]
set SUCCESS=[SUCCESS]
set WARNING=[WARNING]
set ERROR=[ERROR]

REM Functions (implemented as labels and subroutines)

:log_info
echo %INFO% %~1
echo %INFO% %~1 >> %LOG_FILE%
exit /b

:log_success
echo %SUCCESS% %~1
echo %SUCCESS% %~1 >> %LOG_FILE%
exit /b

:log_warning
echo %WARNING% %~1
echo %WARNING% %~1 >> %LOG_FILE%
exit /b

:log_error
echo %ERROR% %~1
echo %ERROR% %~1 >> %LOG_FILE%
exit /b

:check_prerequisites
call :log_info "Checking prerequisites..."

REM Check Node.js
node --version >nul 2>&1
if errorlevel 1 (
    call :log_error "Node.js is not installed"
    exit /b 1
)

REM Check npm
npm --version >nul 2>&1
if errorlevel 1 (
    call :log_error "npm is not installed"
    exit /b 1
)

REM Check git
git --version >nul 2>&1
if errorlevel 1 (
    call :log_error "git is not installed"
    exit /b 1
)

call :log_success "Prerequisites check passed"
exit /b 0

:install_dependencies
call :log_info "Installing dependencies..."

if exist package-lock.json (
    npm ci
) else (
    npm install
)

if errorlevel 1 (
    call :log_error "Failed to install dependencies"
    exit /b 1
)

call :log_success "Dependencies installed"
exit /b 0

:run_tests
call :log_info "Running tests..."

REM Run linting
call :log_info "Running linting..."
npm run lint
if errorlevel 1 (
    call :log_error "Linting failed"
    exit /b 1
)

REM Run type checking
call :log_info "Running type checking..."
npm run type-check
if errorlevel 1 (
    call :log_error "Type checking failed"
    exit /b 1
)

REM Run unit tests
call :log_info "Running unit tests..."
npm run test:unit
if errorlevel 1 (
    call :log_error "Unit tests failed"
    exit /b 1
)

call :log_success "All tests passed"
exit /b 0

:clean_build_artifacts
call :log_info "Cleaning previous build artifacts..."

if exist %BUILDS_DIR% (
    rmdir /s /q %BUILDS_DIR%
)
mkdir %BUILDS_DIR%

call :log_success "Build artifacts cleaned"
exit /b 0

:build_application
call :log_info "Building application..."

npm run build
if errorlevel 1 (
    call :log_error "Application build failed"
    exit /b 1
)

call :log_success "Application built successfully"
exit /b 0

:build_windows
call :log_info "Building for Windows..."

npm run build:win
if errorlevel 1 (
    call :log_error "Windows build failed"
    exit /b 1
)

call :log_success "Windows build completed"
exit /b 0

:build_windows_nsis
call :log_info "Building Windows NSIS installer..."

npm run build:win:nsis
if errorlevel 1 (
    call :log_error "Windows NSIS build failed"
    exit /b 1
)

call :log_success "Windows NSIS build completed"
exit /b 0

:build_windows_portable
call :log_info "Building Windows portable..."

npm run build:win:portable
if errorlevel 1 (
    call :log_error "Windows portable build failed"
    exit /b 1
)

call :log_success "Windows portable build completed"
exit /b 0

:generate_checksums
call :log_info "Generating checksums..."

cd %BUILDS_DIR%

REM Generate SHA256 checksums using PowerShell
powershell -Command "Get-ChildItem -File | ForEach-Object { $hash = Get-FileHash $_.Name -Algorithm SHA256; \"$($hash.Hash.ToLower())  $($_.Name)\" } | Out-File -Encoding ASCII checksums.sha256"

if errorlevel 1 (
    call :log_warning "Failed to generate checksums"
) else (
    call :log_success "Checksums generated"
)

cd ..
exit /b 0

:show_usage
echo Usage: %~nx0 [OPTIONS]
echo.
echo Build the Project Inventory Voice App for Windows
echo.
echo OPTIONS:
echo   /h, /help           Show this help message
echo   /s, /skip-tests     Skip running tests
echo   /c, /clean          Clean all artifacts before building
echo   /nsis               Build NSIS installer only
echo   /portable           Build portable version only
echo   /all                Build all Windows variants (default)
echo.
echo EXAMPLES:
echo   %~nx0               Build all Windows variants
echo   %~nx0 /nsis         Build NSIS installer only
echo   %~nx0 /c /all       Clean and build all variants
exit /b 0

REM Main script
:main
set build_type=all
set skip_tests=false
set clean=false

REM Parse command line arguments
:parse_args
if "%~1"=="" goto start_build
if /i "%~1"=="/h" goto show_usage
if /i "%~1"=="/help" goto show_usage
if /i "%~1"=="/s" set skip_tests=true & shift & goto parse_args
if /i "%~1"=="/skip-tests" set skip_tests=true & shift & goto parse_args
if /i "%~1"=="/c" set clean=true & shift & goto parse_args
if /i "%~1"=="/clean" set clean=true & shift & goto parse_args
if /i "%~1"=="/nsis" set build_type=nsis & shift & goto parse_args
if /i "%~1"=="/portable" set build_type=portable & shift & goto parse_args
if /i "%~1"=="/all" set build_type=all & shift & goto parse_args
call :log_error "Unknown option: %~1"
goto show_usage

:start_build
REM Initialize log file
echo Build started at %date% %time% > %LOG_FILE%

call :log_info "Starting Windows build process for %PROJECT_NAME%"
call :log_info "Build type: %build_type%"
call :log_info "Skip tests: %skip_tests%"
call :log_info "Clean: %clean%"

REM Run build steps
call :check_prerequisites
if errorlevel 1 exit /b 1

if "%clean%"=="true" (
    call :log_info "Cleaning all artifacts..."
    npm run clean:all
)

call :install_dependencies
if errorlevel 1 exit /b 1

if "%skip_tests%"=="false" (
    call :run_tests
    if errorlevel 1 exit /b 1
)

call :clean_build_artifacts
if errorlevel 1 exit /b 1

call :build_application
if errorlevel 1 exit /b 1

REM Build based on type
if "%build_type%"=="nsis" (
    call :build_windows_nsis
) else if "%build_type%"=="portable" (
    call :build_windows_portable
) else (
    call :build_windows
)

if errorlevel 1 exit /b 1

call :generate_checksums

call :log_success "Build process completed successfully!"
call :log_info "Build artifacts are in: %BUILDS_DIR%"

REM Show build summary
echo.
echo ==================================================
echo Build Summary
echo ==================================================
echo Build type: %build_type%
echo Build artifacts:
dir /b %BUILDS_DIR%
echo ==================================================

exit /b 0

REM Call main function
call :main %*