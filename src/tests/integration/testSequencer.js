const Sequencer = require('@jest/test-sequencer').default;

class IntegrationTestSequencer extends Sequencer {
  /**
   * Custom test sequencer for integration tests
   * Runs tests in optimal order for performance and dependency management
   */
  sort(tests) {
    // Define test priority order
    const testPriorities = {
      'voice-pipeline.test.ts': 1,           // Core pipeline tests first
      'voice-pipeline-advanced.test.ts': 2,  // Advanced features second
    };

    return tests.sort((testA, testB) => {
      const priorityA = this.getTestPriority(testA.path, testPriorities);
      const priorityB = this.getTestPriority(testB.path, testPriorities);
      
      // Primary sort by priority
      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }
      
      // Secondary sort by test file size (smaller first for faster feedback)
      const sizeA = testA.size || 0;
      const sizeB = testB.size || 0;
      return sizeA - sizeB;
    });
  }

  getTestPriority(testPath, priorities) {
    for (const [pattern, priority] of Object.entries(priorities)) {
      if (testPath.includes(pattern)) {
        return priority;
      }
    }
    return 999; // Default priority for unmatched tests
  }
}

module.exports = IntegrationTestSequencer;