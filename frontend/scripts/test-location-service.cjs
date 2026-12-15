
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const servicePath = path.join(
  __dirname,
  '..',
  'src',
  'services',
  'locationService.js'
);

let source = fs.readFileSync(servicePath, 'utf8');

source = source.replace(/^import .*;\s*$/gm, '');
source = source.replace(
  'export const getCurrentLocation',
  'const getCurrentLocation'
);

source += '\nglobalThis.__getCurrentLocation = getCurrentLocation;\n';

const now = Date.now();

const goodPosition = {
  coords: {
    latitude: 33.6844,
    longitude: 73.0479,
    accuracy: 72,
  },
  timestamp: now,
};

const cases = [
  // Browser GPS tests
  {
    name: 'Browser: Good GPS accuracy (72m)',
    platform: 'web',
    position: goodPosition,
    expected: 'precise',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Very poor accuracy (643859m)',
    platform: 'web',
    position: {
      coords: {
        latitude: 33.5872,
        longitude: 73.0300,
        accuracy: 643859,
      },
      timestamp: now,
    },
    expected: 'unreliable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Missing accuracy',
    platform: 'web',
    position: {
      coords: {
        latitude: 33.6844,
        longitude: 73.0479,
        accuracy: null,
      },
      timestamp: now,
    },
    expected: 'unavailable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Invalid coordinates',
    platform: 'web',
    position: {
      coords: {
        latitude: 200,
        longitude: 73.0479,
        accuracy: 20,
      },
      timestamp: now,
    },
    expected: 'unavailable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Outdated GPS',
    platform: 'web',
    position: {
      coords: {
        latitude: 33.6844,
        longitude: 73.0479,
        accuracy: 20,
      },
      timestamp: now - 120000,
    },
    expected: 'unavailable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Permission denied',
    platform: 'web',
    error: { code: 1 },
    expected: 'permission_denied',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Position unavailable',
    platform: 'web',
    error: { code: 2 },
    expected: 'unavailable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: GPS timeout error',
    platform: 'web',
    error: { code: 3 },
    expected: 'unavailable',
    expectWatchCleanup: true,
  },
  {
    name: 'Browser: Watch timeout',
    platform: 'web',
    noResponse: true,
    expected: 'unavailable',
    expectWatchCleanup: true,
    timeoutMs: 30,
  },

  // Native GPS tests
  {
    name: 'Native: Good GPS accuracy',
    platform: 'android',
    permission: 'granted',
    position: goodPosition,
    expected: 'precise',
  },
  {
    name: 'Native: Permission denied',
    platform: 'android',
    permission: 'denied',
    expected: 'permission_denied',
  },
  {
    name: 'Native: GPS timeout',
    platform: 'android',
    permission: 'granted',
    nativeNeverRespond: true,
    expected: 'unavailable',
    timeoutMs: 30,
  },
];

async function runTest(test) {
  let watchCleared = false;

  const mockNavigator = {
    geolocation: {
      watchPosition(success, error) {
        if (!test.noResponse) {
          queueMicrotask(() => {
            if (test.error) {
              error(test.error);
            } else {
              success(test.position);
            }
          });
        }

        return 1;
      },

      clearWatch(id) {
        if (id === 1) {
          watchCleared = true;
        }
      },
    },
  };

  const mockLocation = {
    Accuracy: {
      Highest: 3,
    },

    async requestForegroundPermissionsAsync() {
      return {
        status: test.permission || 'granted',
      };
    },

    async getCurrentPositionAsync() {
      if (test.nativeNeverRespond) {
        return new Promise(() => {});
      }

      return test.position;
    },
  };

  const context = {
    Platform: { OS: test.platform },
    Location: mockLocation,
    navigator: mockNavigator,
    Date,
    Number,
    Math,
    Promise,
    setTimeout,
    clearTimeout,
    console,
    queueMicrotask,
  };

  vm.runInNewContext(source, context);

  const result = await context.__getCurrentLocation({
    maxAccuracyMeters: 100,
    timeoutMs: test.timeoutMs || 500,
  });

  const statusPassed = result.status === test.expected;

  const cleanupPassed =
    test.expectWatchCleanup === undefined ||
    watchCleared === test.expectWatchCleanup;

  const passed = statusPassed && cleanupPassed;

  console.log(
    `${passed ? 'PASS' : 'FAIL'} | ${test.name} | Expected: ${test.expected} | Actual: ${result.status}`
  );

  if (!cleanupPassed) {
    console.log(
      `  Watch cleanup expected: ${test.expectWatchCleanup}, actual: ${watchCleared}`
    );
  }

  return passed;
}

(async () => {
  console.log('\n========== DPDRS GPS SERVICE TESTS ==========\n');

  let passed = 0;

  for (const test of cases) {
    try {
      if (await runTest(test)) {
        passed++;
      }
    } catch (error) {
      console.log(`FAIL | ${test.name} | ${error.message}`);
    }
  }

  console.log('\n========== TEST SUMMARY ==========');
  console.log(`Passed: ${passed}/${cases.length}`);
  console.log(`Failed: ${cases.length - passed}/${cases.length}`);

  if (passed !== cases.length) {
    process.exitCode = 1;
  }
})();
