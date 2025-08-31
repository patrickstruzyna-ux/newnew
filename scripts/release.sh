#!/bin/bash

# Project Inventory Voice App - Release Script
# This script automates the build and release process for all platforms

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_NAME="Project Inventory Voice App"
RELEASE_DIR="dist/releases"
BUILDS_DIR="dist/builds"
LOG_FILE="build.log"

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1" | tee -a "$LOG_FILE"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

check_prerequisites() {
    log_info "Checking prerequisites..."
    
    # Check Node.js version
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed"
        exit 1
    fi
    
    NODE_VERSION=$(node --version | cut -d'v' -f2)
    REQUIRED_NODE_VERSION="18.0.0"
    
    if ! npx semver -r ">=$REQUIRED_NODE_VERSION" "$NODE_VERSION" &> /dev/null; then
        log_error "Node.js version $NODE_VERSION is not supported. Required: >=$REQUIRED_NODE_VERSION"
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed"
        exit 1
    fi
    
    # Check git
    if ! command -v git &> /dev/null; then
        log_error "git is not installed"
        exit 1
    fi
    
    # Check if in git repository
    if ! git rev-parse --git-dir > /dev/null 2>&1; then
        log_error "Not in a git repository"
        exit 1
    fi
    
    log_success "Prerequisites check passed"
}

check_working_directory() {
    log_info "Checking working directory..."
    
    # Check for uncommitted changes
    if ! git diff-index --quiet HEAD --; then
        log_warning "There are uncommitted changes in the working directory"
        read -p "Do you want to continue? (y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            log_info "Aborted by user"
            exit 1
        fi
    fi
    
    log_success "Working directory check passed"
}

install_dependencies() {
    log_info "Installing dependencies..."
    
    if [ -f "package-lock.json" ]; then
        npm ci
    else
        npm install
    fi
    
    log_success "Dependencies installed"
}

run_tests() {
    log_info "Running tests..."
    
    # Run linting
    log_info "Running linting..."
    npm run lint
    
    # Run type checking
    log_info "Running type checking..."
    npm run type-check
    
    # Run unit tests
    log_info "Running unit tests..."
    npm run test:unit
    
    # Run integration tests
    log_info "Running integration tests..."
    npm run test:integration
    
    log_success "All tests passed"
}

clean_build_artifacts() {
    log_info "Cleaning previous build artifacts..."
    
    npm run clean:builds
    mkdir -p "$BUILDS_DIR"
    mkdir -p "$RELEASE_DIR"
    
    log_success "Build artifacts cleaned"
}

build_application() {
    log_info "Building application..."
    
    npm run build
    
    log_success "Application built successfully"
}

build_for_platform() {
    local platform=$1
    log_info "Building for $platform..."
    
    case $platform in
        "windows")
            npm run build:win
            ;;
        "macos")
            npm run build:mac
            ;;
        "linux")
            npm run build:linux
            ;;
        "all")
            npm run dist:all
            ;;
        *)
            log_error "Unknown platform: $platform"
            exit 1
            ;;
    esac
    
    log_success "Build for $platform completed"
}

generate_checksums() {
    log_info "Generating checksums..."
    
    cd "$BUILDS_DIR"
    
    # Generate SHA256 checksums
    if command -v sha256sum &> /dev/null; then
        sha256sum * > checksums.sha256
    elif command -v shasum &> /dev/null; then
        shasum -a 256 * > checksums.sha256
    else
        log_warning "No SHA256 utility found, skipping checksums"
        return
    fi
    
    cd - > /dev/null
    
    log_success "Checksums generated"
}

create_release_archive() {
    local version=$1
    log_info "Creating release archive for version $version..."
    
    # Create release directory
    local release_name="${PROJECT_NAME// /-}-$version"
    local release_path="$RELEASE_DIR/$release_name"
    
    mkdir -p "$release_path"
    
    # Copy build artifacts
    cp -r "$BUILDS_DIR"/* "$release_path/"
    
    # Copy documentation
    cp README.md "$release_path/" 2>/dev/null || true
    cp CHANGELOG.md "$release_path/" 2>/dev/null || true
    cp LICENSE "$release_path/" 2>/dev/null || true
    
    # Create archive
    cd "$RELEASE_DIR"
    
    if command -v tar &> /dev/null; then
        tar -czf "$release_name.tar.gz" "$release_name"
        log_success "Created $release_name.tar.gz"
    fi
    
    if command -v zip &> /dev/null; then
        zip -r "$release_name.zip" "$release_name"
        log_success "Created $release_name.zip"
    fi
    
    cd - > /dev/null
    
    log_success "Release archive created"
}

publish_to_github() {
    log_info "Publishing to GitHub..."
    
    # Check if gh CLI is available
    if ! command -v gh &> /dev/null; then
        log_warning "GitHub CLI (gh) not found, skipping GitHub release"
        return
    fi
    
    # Check if authenticated
    if ! gh auth status &> /dev/null; then
        log_warning "Not authenticated with GitHub, skipping GitHub release"
        return
    fi
    
    local version=$(npm run version --silent)
    local tag="v$version"
    
    # Create release notes
    local release_notes="Release $version\n\n"
    
    if [ -f "CHANGELOG.md" ]; then
        release_notes+=$(awk '/^## \[/{if(!found){found=1;next}} found && /^## \[/{exit} found' CHANGELOG.md)
    fi
    
    # Create GitHub release
    gh release create "$tag" \
        --title "Release $version" \
        --notes "$release_notes" \
        "$BUILDS_DIR"/*
    
    log_success "Published to GitHub"
}

show_usage() {
    echo "Usage: $0 [OPTIONS] [PLATFORM]"
    echo ""
    echo "Build and release the Project Inventory Voice App"
    echo ""
    echo "PLATFORMS:"
    echo "  windows    Build for Windows only"
    echo "  macos      Build for macOS only"
    echo "  linux      Build for Linux only"
    echo "  all        Build for all platforms (default)"
    echo ""
    echo "OPTIONS:"
    echo "  -h, --help           Show this help message"
    echo "  -s, --skip-tests     Skip running tests"
    echo "  -p, --publish        Publish to GitHub after building"
    echo "  -c, --clean          Clean all artifacts before building"
    echo "  -v, --verbose        Enable verbose logging"
    echo "  --skip-deps          Skip dependency installation"
    echo ""
    echo "EXAMPLES:"
    echo "  $0                   Build for all platforms"
    echo "  $0 windows           Build for Windows only"
    echo "  $0 -p --clean all    Clean, build all platforms, and publish"
}

# Main script
main() {
    local platform="all"
    local skip_tests=false
    local publish=false
    local clean=false
    local verbose=false
    local skip_deps=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            -h|--help)
                show_usage
                exit 0
                ;;
            -s|--skip-tests)
                skip_tests=true
                shift
                ;;
            -p|--publish)
                publish=true
                shift
                ;;
            -c|--clean)
                clean=true
                shift
                ;;
            -v|--verbose)
                verbose=true
                set -x
                shift
                ;;
            --skip-deps)
                skip_deps=true
                shift
                ;;
            windows|macos|linux|all)
                platform=$1
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                show_usage
                exit 1
                ;;
        esac
    done
    
    # Initialize log file
    echo "Build started at $(date)" > "$LOG_FILE"
    
    log_info "Starting build process for $PROJECT_NAME"
    log_info "Platform: $platform"
    log_info "Skip tests: $skip_tests"
    log_info "Publish: $publish"
    log_info "Clean: $clean"
    
    # Run build steps
    check_prerequisites
    check_working_directory
    
    if [ "$clean" = true ]; then
        npm run clean:all
    fi
    
    if [ "$skip_deps" = false ]; then
        install_dependencies
    fi
    
    if [ "$skip_tests" = false ]; then
        run_tests
    fi
    
    clean_build_artifacts
    build_application
    build_for_platform "$platform"
    generate_checksums
    
    # Get version for release archive
    local version=$(node -p "require('./package.json').version")
    create_release_archive "$version"
    
    if [ "$publish" = true ]; then
        publish_to_github
    fi
    
    log_success "Build process completed successfully!"
    log_info "Build artifacts are in: $BUILDS_DIR"
    log_info "Release archives are in: $RELEASE_DIR"
    
    # Show build summary
    echo ""
    echo "=================================================="
    echo "Build Summary"
    echo "=================================================="
    echo "Platform: $platform"
    echo "Version: $version"
    echo "Build artifacts:"
    ls -la "$BUILDS_DIR"
    echo ""
    echo "Release archives:"
    ls -la "$RELEASE_DIR"
    echo "=================================================="
}

# Run main function with all arguments
main "$@"