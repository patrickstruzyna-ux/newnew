# Project Inventory Voice App

An intelligent desktop application that automatically inventories and analyzes project folders, then processes incoming voice messages using contextual analysis based on the generated project data. The app combines file system scanning, AI-powered content analysis, voice recognition, and context-aware message processing to provide intelligent project management capabilities.

## Features

- 🔍 **Automatic Project Discovery**: Recursively scans directories to identify and catalog projects
- 🎤 **Voice Control**: Process voice commands with project-specific context awareness
- 📊 **Project Analytics**: Analyze project structure, dependencies, and metrics
- 🗃️ **Database Storage**: SQLite-based storage for project metadata and voice interactions
- 🔄 **Real-time Monitoring**: Watch directories for changes and update inventory automatically
- 🎯 **Context Analysis**: Intelligent matching of voice commands to relevant projects
- 📈 **Visualization**: Charts and analytics for project insights
- ⚙️ **Configurable**: Customizable settings for scanning, voice recognition, and analysis

## Technology Stack

- **Desktop Framework**: Electron
- **Frontend**: React with TypeScript
- **Database**: SQLite3
- **Voice Processing**: Web Speech API with OpenAI fallback
- **File Monitoring**: Chokidar
- **Build System**: Webpack
- **Testing**: Jest with TypeScript support

## Installation

### Prerequisites

- Node.js 18.x or higher
- npm or yarn package manager
- Git (for version control)

### Quick Start

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd project-inventory-voice-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

4. **Build for production**
   ```bash
   npm run build
   npm run package
   ```

## Usage

### Initial Setup

1. **Configure Scan Directories**
   - Open Settings → Scanning
   - Add directories containing your projects
   - Configure exclusion patterns if needed

2. **Start Project Scan**
   - Click "Scan Projects" on the Dashboard
   - Wait for the scan to complete
   - Review discovered projects in the Projects tab

3. **Enable Voice Commands**
   - Configure voice settings in Settings → Voice
   - Click the microphone button to start listening
   - Speak commands to interact with your projects

### Voice Commands

The app supports natural language voice commands:

#### Project Navigation
- "Open project [project_name]"
- "Show me the [project_name] folder"
- "Find projects using React"
- "What's in my TypeScript projects?"

#### File Operations
- "Find files containing [keyword] in [project]"
- "Show recent changes in [project]"
- "List dependencies for [project]"
- "Open the main file in [project]"

#### Project Analysis
- "Analyze [project] structure"
- "What technologies does [project] use?"
- "Show project status for [project]"
- "Compare [project1] and [project2]"

#### Maintenance
- "Scan for new projects"
- "Update inventory"
- "Check for outdated dependencies"

### Dashboard Features

- **Project Statistics**: Total projects, files, and storage usage
- **Recent Activity**: Track project modifications and updates
- **Quick Actions**: Fast access to common operations
- **Voice Panel**: Real-time voice command processing

### Analytics

View comprehensive analytics including:
- Technology distribution across projects
- Project size analysis
- Activity patterns over time
- Project health metrics

## Configuration

### Application Settings

Create or modify the configuration file at `%USERDATA%/config.json`:

```json
{
  "scanDirectories": ["/path/to/projects", "/another/path"],
  "excludePatterns": ["node_modules", ".git", "*.log"],
  "voiceSettings": {
    "provider": "local",
    "language": "en-US",
    "pushToTalk": false,
    "noiseReduction": true,
    "confidenceThreshold": 0.7
  },
  "analysisDepth": "detailed",
  "updateInterval": "realtime",
  "maxProjectSize": "1GB",
  "theme": "auto"
}
```

### Voice Settings

- **Provider**: Choose between local Web Speech API, OpenAI, or Google
- **Language**: Set recognition language (BCP 47 format)
- **Push to Talk**: Enable/disable continuous listening
- **Noise Reduction**: Improve recognition accuracy
- **Confidence Threshold**: Minimum confidence for command execution

### Scanning Options

- **Scan Directories**: Directories to monitor for projects
- **Exclude Patterns**: Patterns to ignore during scanning
- **Analysis Depth**: Level of project analysis (basic/detailed/comprehensive)
- **Update Interval**: How often to refresh project data
- **Max Project Size**: Skip projects larger than specified size

## Development

### Project Structure

```
src/
├── main/                 # Electron main process
│   ├── database/        # Database management
│   ├── scanner/         # File system scanning
│   ├── voice/           # Voice processing
│   ├── context/         # Context analysis
│   └── config/          # Configuration management
├── renderer/            # React frontend
│   ├── components/      # React components
│   └── styles/         # CSS styles
├── types/              # TypeScript type definitions
└── test/               # Test files
```

### Development Commands

```bash
# Start development with hot reload
npm run dev

# Run main process in development
npm run dev:main

# Run renderer in development
npm run dev:renderer

# Build for production
npm run build

# Run tests
npm test

# Run tests in watch mode
npm test:watch

# Lint code
npm run lint

# Package application
npm run package
```

### Testing

The project uses Jest for testing:

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test -- --coverage

# Run specific test file
npm test -- FileScanner.test.ts

# Run tests in watch mode
npm run test:watch
```

### Adding New Voice Commands

1. **Define Intent**: Add new intent to `CommandIntent` enum in `types/index.ts`
2. **Update Detection**: Modify intent detection in `VoiceProcessor.ts`
3. **Add Handler**: Implement command handler in `ContextAnalyzer.ts`
4. **Update UI**: Add command examples to voice help panel

### Database Schema

The app uses SQLite with the following main tables:
- `projects`: Project metadata and information
- `files`: Individual file records
- `dependencies`: Project dependencies
- `voice_interactions`: Voice command history
- `project_metadata`: Flexible key-value project data

## Troubleshooting

### Common Issues

1. **Voice Recognition Not Working**
   - Check microphone permissions
   - Verify Web Speech API support in browser
   - Try different voice provider in settings

2. **Projects Not Found During Scan**
   - Verify scan directories are accessible
   - Check exclusion patterns
   - Ensure sufficient permissions

3. **Database Errors**
   - Clear database file and rescan
   - Check disk space availability
   - Verify write permissions

4. **Performance Issues**
   - Reduce analysis depth
   - Exclude large directories
   - Limit max project size

### Debug Mode

Enable debug mode by setting `NODE_ENV=development`:

```bash
NODE_ENV=development npm start
```

This will:
- Open developer tools automatically
- Show detailed logging
- Enable hot reload
- Display performance metrics

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes and add tests
4. Run tests: `npm test`
5. Commit changes: `git commit -am 'Add feature'`
6. Push to branch: `git push origin feature-name`
7. Submit a pull request

### Code Standards

- Use TypeScript for type safety
- Follow React best practices
- Write tests for new features
- Use ESLint configuration
- Document public APIs

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue on GitHub
- Check the troubleshooting guide
- Review the configuration documentation

## Roadmap

Planned features:
- [ ] Cloud synchronization
- [ ] Plugin system for custom analyzers
- [ ] Advanced voice training
- [ ] Team collaboration features
- [ ] Integration with project management tools
- [ ] Machine learning project recommendations
- [ ] Custom voice command macros
- [ ] Multi-language support