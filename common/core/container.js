/**
 * IoC/DI container.
 * - full registration:
 *      1. injection,
 *      2. instantiation,
 *      3. add result as a reference into container
 * - pure injection:
 *      1. collect all the dependencies/arguments for
 *          - the factory function
 *          - or the Class constructor
 *      2. instantiation: call the function or create an instance of the class
 * - add reference (direct or proxy), default is direct
 *
 * Proxy reference:
 *   - can declare and reference a dependency before its definition
 *   - can be exchanged in runtime.
 *
 * Usage:
 *   manually: container.ref_name
 */
const {isPromise, toSnake, toCamel} = require('./utils');

const reIsClass = RegExp('^class ');

// Symbol key of the set of registered dependency names.
// Being a symbol, registered dependencies cannot collide with this registry.
const DEPS = Symbol('containerDependencies');

// Names that must never resolve to a container interface member or an
// Object.prototype member instead of a registered dependency.
const reservedNames = new Set([
  'clone',
  'register', 'registerAs', 'registerDirectly', 'registerDirectlyAs',
  'registerProxy', 'registerProxyAs',
  'addDirectly', 'addProxy', 'addRef', 'remove',
  'inject',
  '_options', '_correctName', '_injectArgs', '_register', '_add', '_addSingle',
  '_getLogger', '_failOrWarning',
  '__proto__', 'constructor',
  'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf',
  'propertyIsEnumerable', '__defineGetter__', '__defineSetter__', '__lookupSetter__',
]);

module.exports = {
  createContainer,
};

/**
 * Create root container.
 * @return {Object} Context interface
 */
function createContainer(options) {
  const _options = {
    direct: true, // add ref directly, by default
    autoProxy: false, // add proxy on absent dependency
    strict: true, // throw error on absent dependency or failed instance creation
    naming: 'none', // none, snake, camel
  };

  if (options) {
    Object.assign(_options, options);
  }

  return {
    _options,
    [DEPS]: new Set(),

    /**
     * Create one more container based on current one.
     * It's for narrow functionality, authorized, scoped or customized container.
     * Basically, there is the root container with common dependencies.
     * There would be scoped child container with specific implementations.
     * There would be data child container with specific data but use parent container dependencies.
     *
     * @param {Object} [dependencies] - A set of custom dependencies for a new container
     * @return {Object} Cloned child container
     */
    clone(dependencies) {
      const container = Object.create(this);

      // Each container keeps its own dependency registry,
      // initialized with the names visible from its parent.
      container[DEPS] = new Set(this[DEPS]);

      if (dependencies) {
        for (const [key, value] of Object.entries(dependencies)) {
          if (key === '__proto__') {
            throw new Error('Illegal dependency name: __proto__');
          }

          container[key] = value;
          container[DEPS].add(key);
        }
      }

      return container;
    },

    register(factory, dependencies) {
      return this._register(factory, dependencies);
    },
    registerAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name);
    },
    registerDirectly(factory, dependencies) {
      return this._register(factory, dependencies, undefined, true);
    },
    registerDirectlyAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name, true);
    },
    registerProxy(factory, dependencies) {
      return this._register(factory, dependencies, undefined, false);
    },
    registerProxyAs(factory, dependenciesOrName, name) {
      return this._register(factory, dependenciesOrName, name, false);
    },

    /**
     * Add a reference directly.
     *
     * @param {string} name - The name of the dependency
     * @param {Object} ref - The service to be added to the container
     * @return {Object} Current container
     */
    addDirectly(name, ref) {
      return this.addRef(name, ref, true);
    },

    addProxy(name, ref) {
      return this.addRef(name, ref, false);
    },

    /**
     * Add the reference to be used as dependency.
     * There are 2 kinds of references for objects: direct and proxy (by default).
     * There is direct only for on-objects like functions, strings, numbers.
     * Direct means saving the reference directly,
     * and the proxy means saving the reference as a proxy object.
     * The proxy dependency may be updated after being linked/used by some other object.
     * Besides, you can override it in child container.
     *
     * @param {string} name - The name of the dependency
     * @param {Object} ref - The value/function/object to be added to the container
     * @param {boolean} _direct - if true, the reference is added directly w/o proxy
     * @return {Object} Current container
     */
    addRef(name, ref, _direct) {
      const direct = typeof _direct !== 'undefined' ? _direct : this._options.direct;
      const _name = this._correctName(name);

      // Refuse the `__proto__` name: assigning it would re-point
      // the container's prototype.
      if (name === '__proto__' || _name === '__proto__') {
        throw new Error('Illegal dependency name: __proto__');
      }

      if (!Object.prototype.hasOwnProperty.call(this, _name)) {
        if (typeof ref !== 'object' || ref === null || direct) {
          this[_name] = ref;
        } else {
          const holder = {
            __proxy: true,
            __impl: ref,
          };

          this[_name] = makeProxy(holder);
        }

        this[DEPS].add(_name);

        return this;
      }

      const existing = this[_name];

      if (!direct) {
        // Proxy requested over an existing value: (re)create a swappable proxy.
        const holder = {
          __proxy: true,
          __impl: ref,
        };

        this[_name] = makeProxy(holder);

        return this;
      }

      if (existing && existing.__proxy) {
        existing.__impl = ref;

        return this;
      }

      this[_name] = ref;

      return this;
    },

    /**
     * Remove a reference from the container.
     *
     * @param {string} name - The name of the dependency
     * @return {Object} Current container
     */
    remove(name) {
      const _name = this._correctName(name);

      delete this[_name];
      this[DEPS].delete(_name);

      return this;
    },

    _correctName(name) {
      switch (this._options.naming) {
        case 'snake':
          return toSnake(name);
        case 'camel':
          return toCamel(name);
        default: // none
          return name;
      }
    },

    /**
     * Inject arguments into factory function by their names.
     * Dependencies are getting from the container or from dependencies parameter.
     *
     * @param {function|Class} factory - Function or Class to instantiate the instance with all dependencies
     * @param {Object} [dependencies] - Object with custom dependencies to override dependencies from the container
     * @return {Object} Returned by factory function
     */
    inject(factory, dependencies) {
      if (!factory || typeof factory !== 'function') {
        return null;
      }

      let names = factory.__dependencies;

      const isClass = !!factory.toString().match(reIsClass);

      if (isClass) {
        names = names || getClassConstructorArgs(factory);

        if (!names) {
          return null;
        }

        const args = this._injectArgs(names, dependencies, factory.__name ?? factory.name);

        return new factory(...args);
      }

      names = names || getFuncArgs(factory);

      if (!names) {
        return null;
      }

      return factory.apply(this, this._injectArgs(names, dependencies, factory.__name ?? factory.name));
    },

    _injectArgs(names, dependencies, custom_name) {
      const self = this;

      return names.map((entry) => {
        let name = typeof entry === 'string' ? entry : entry.name;
        let optional = typeof entry === 'object' && !!entry.hasDefault;

        if (name[0] === '_') {
          name = name.slice(1);
          optional = true;
        }

        if (dependencies && typeof dependencies[name] !== 'undefined') {
          return dependencies[name];
        }

        if (name === 'container') {
          return self;
        }

        if (name === 'name') {
          return self[name] ?? custom_name;
        }

        // Dependencies are stored under the name-corrected key, so lookup
        // must apply the same correction as add.
        const lookup = self._correctName(name);

        if (self[DEPS].has(lookup)) {
          return self[lookup];
        }

        // Fall back to directly assigned values, but never to container
        // interface members or Object.prototype members.
        if (typeof self[lookup] !== 'undefined' && !reservedNames.has(lookup)) {
          return self[lookup];
        }

        if (optional || name === 'options') {
          return undefined;
        }

        if (self._options?.autoProxy || dependencies?.autoProxy) {
          self._getLogger().warn(`Auto-proxy dependency: ${name}`);
          self.addProxy(name, {});

          return self[name];
        }

        self._failOrWarning(`Can't inject dependency: ${name}`);

        return undefined;
      });
    },

    /**
     * Instantiates the instance with dependencies and add it to the container.
     *
     * @param {any} factory - Function to instantiate the instance with all dependencies
     * @param {Object} [dependenciesOrName] - Object with custom dependencies to override dependencies from the container
     * @param {string} [name] - Custom name to use instead of original one
     * @param {boolean} _direct - if true, the reference is added directly w/o proxy
     * @return {Object} Current container
     */
    _register(factory, dependenciesOrName, name, _direct) {
      const self = this;

      const direct = typeof _direct !== 'undefined' ? _direct : this._options.direct;

      if (typeof dependenciesOrName === 'string' && !name) {
        name = dependenciesOrName;
      }

      const dependencies = typeof dependenciesOrName === 'string' ? undefined : dependenciesOrName;

      if (!factory) {
        self._failOrWarning('Can\'t register: factory is not defined');

        return self;
      }

      if (typeof factory !== 'function') {
        if (name) {
          self._add(name, factory, direct);
        } else if (factory.__name) {
          self._add(factory.__name, factory, direct);
        } else if (factory.__components) {
          self._add(null, factory, direct);
        } else {
          self._failOrWarning('Can\'t register value without a name');
        }

        return self;
      }

      const ref = this.inject(factory, dependencies);

      const _name = name || factory.__name || factory.name;

      if (!ref) {
        self._failOrWarning(`Can't instantiate ${_name}`);

        return self;
      }

      if (!_name && !(ref && ref.__components)) {
        self._failOrWarning('Can\'t register factory without a name');

        return self;
      }

      if (isPromise(ref)) {
        // const _name = name || factory.__name || factory.name;

        return ref
            .then((instance) => {
              if (instance) {
                self._add(_name, instance, direct);
              } else {
                self._failOrWarning(`Can't instantiate ${_name}`);
              }

              return self;
            })
            .catch((err) => {
              self._failOrWarning(`Can't instantiate ${_name}: ${err.message}`);

              return self;
            });
      }

      this._add(_name, ref, direct);

      return self;
    },

    /**
     * Add single component or a set of interfaces from __components property
     * @param {string} name - the name of single component
     * @param {Object} ref - main component
     * @param {boolean} direct - if true, the reference is added directly w/o proxy
     * @private
     */
    _add(name, ref, direct) {
      if (ref && ref.__components) {
        for (const [
          key,
          value,
        ] of Object.entries(ref.__components)) {
          this._addSingle(key, value, direct);
        }

        return;
      }

      if (name) {
        this._addSingle(name, ref, direct);
      }
    },

    _addSingle(name, ref, direct) {
      this.addRef(name, ref, direct);
    },

    _getLogger() {
      const log = this.logger || this.log;

      return log?.error ? log : console;
    },

    _failOrWarning(message) {
      if (this._options.strict) {
        this._getLogger().error(message);

        throw new Error(message);
      } else {
        this._getLogger().warn(message);
      }
    },
  };
}

const reRemoveBlockComment = RegExp('\\/\\*[\\s\\S]*?\\*\\/', 'g'); // Remove comments of the form /* ... */
const reRemoveLineComment = RegExp('\\/\\/(.)*', 'g'); // Removing comments of the form //

/**
 * Extract the parameter list between the opening parenthesis at openIndex
 * and its matching closing parenthesis. Nested parentheses, array/object
 * literals and string literals inside default values do not break the match.
 * @param {string} str - source of the function or class
 * @param {number} openIndex - index of the opening '('
 * @return {string} parameter list
 */
function getParamList(str, openIndex) {
  let depth = 0;
  let quote = null;

  for (let i = openIndex; i < str.length; i++) {
    const ch = str[i];

    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) {
        return str.slice(openIndex + 1, i);
      }
    }
  }

  return str.slice(openIndex + 1);
}

/**
 * Find the index of the top-level '=' (default value separator),
 * ignoring '=' inside nested structures and string literals.
 * @param {string} str - a single parameter
 * @return {number} index of '=' or -1
 */
function findTopLevelEquals(str) {
  let depth = 0;
  let quote = null;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];

    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
    } else if (ch === '=' && depth === 0) {
      return i;
    }
  }

  return -1;
}

/**
 * Split a parameter list by top-level commas and extract each parameter's
 * name and whether it has a default value.
 * @param {string} list - parameter list
 * @return {Array} list of {name, hasDefault} entries
 */
function getArgs(list) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;

  for (let i = 0; i < list.length; i++) {
    const ch = list[i];

    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
    } else if (ch === ',' && depth === 0) {
      parts.push(list.slice(start, i));
      start = i + 1;
    }
  }

  parts.push(list.slice(start));

  return parts
      .map((param) => {
        const trimmed = param.trim();

        if (!trimmed) {
          return null;
        }

        const eq = findTopLevelEquals(trimmed);
        const name = (eq === -1 ? trimmed : trimmed.slice(0, eq)).trim();

        if (!name) {
          return null;
        }

        return {name, hasDefault: eq !== -1};
      })
      .filter((entry) => entry !== null);
}

/**
 * Get arguments of the function.
 * @param {function} func - target function
 * @return {Array} list of {name, hasDefault} entries
 */
function getFuncArgs(func) {
  const str = func.toString()
      .replace(reRemoveBlockComment, '') // Remove comments of the form /* ... */
      .replace(reRemoveLineComment, '') // Removing comments of the form //
      .trim();

  // Parameters start after the first '('
  const openIndex = str.indexOf('(');

  if (openIndex < 0) {
    return [];
  }

  return getArgs(getParamList(str, openIndex));
}

/**
 * Get constructor arguments of the class.
 * A class without an explicit constructor (and without an inherited one)
 * takes no arguments.
 * @param {function} clazz - target class
 * @return {Array} list of {name, hasDefault} entries
 */
function getClassConstructorArgs(clazz) {
  const str = clazz.toString();
  const match = str.match(/constructor\s*\(/);

  if (match) {
    const openIndex = match.index + match[0].length - 1;
    return getArgs(getParamList(str, openIndex));
  }

  const parentClass = Object.getPrototypeOf(clazz);

  if (!parentClass) {
    return [];
  }

  return getClassConstructorArgs(parentClass);
}

/**
 * Wrap a reference into a proxy object whose `this` is bound to the
 * underlying implementation, so method calls and mutations reach the
 * original object. The implementation can be exchanged at runtime by
 * re-assigning `__impl`.
 * @param {Object} holder - {__proxy, __impl}
 * @return {Object} proxy object
 */
function makeProxy(holder) {
  return new Proxy(holder, {
    get(target, prop) {
      if (prop === '__proxy' || prop === '__impl') {
        return target[prop];
      }

      const impl = target.__impl;

      if (impl == null) {
        return undefined;
      }

      const value = impl[prop];

      return typeof value === 'function' ? value.bind(impl) : value;
    },
    set(target, prop, value) {
      if (prop === '__proxy' || prop === '__impl') {
        target[prop] = value;
        return true;
      }

      const impl = target.__impl;

      if (impl != null) {
        impl[prop] = value;
      }

      return true;
    },
    has(target, prop) {
      if (prop === '__proxy' || prop === '__impl') {
        return true;
      }

      const impl = target.__impl;

      return impl != null && prop in impl;
    },
  });
}
