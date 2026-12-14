'use strict';

/**
 * Vitest assertion: obj has all methods listed in methods array.
 * Relies on vitest globals (expect), see vitest.config.js.
 * @param {Object} obj - target object
 * @param {array} methods - array of methods names
 */
function hasMethods(obj, methods) {
  methods.forEach((method) => {
    expect(method in obj).toBe(true);
    expect(typeof obj[method]).toBe('function');
  });
}

module.exports = {hasMethods};
